const SARVAM_STT_ENDPOINT = 'https://api.sarvam.ai/speech-to-text';
const SARVAM_TTS_ENDPOINT = 'https://api.sarvam.ai/text-to-speech';
const TAMIL_SCRIPT_REGEX = /[\u0B80-\u0BFF]/;
const LATIN_WORD_REGEX = /[A-Za-z]{2,}/;

class VoiceTtlCache {
  constructor(ttlMs = 5 * 60 * 1000, maxEntries = 100) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.store = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key, value) {
    if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  clear() {
    this.store.clear();
  }
}

const ttsCache = new VoiceTtlCache(5 * 60 * 1000, 100);
let sarvamCooldownUntil = 0;

export function resetVoiceServiceStateForTests() {
  ttsCache.clear();
  sarvamCooldownUntil = 0;
}

/**
 * Classifies text / Sarvam language code into 'ta', 'en', or 'mixed'.
 */
export function detectTextLanguage(text = '', hintedCode = '') {
  const value = String(text || '');
  const hasTamil = TAMIL_SCRIPT_REGEX.test(value);
  const hasLatinWords = LATIN_WORD_REGEX.test(value);
  const hint = String(hintedCode || '').toLowerCase();

  if (hasTamil && hasLatinWords) return 'mixed';
  if (hasTamil) return 'ta';
  if (hint === 'mixed') return 'mixed';
  if (hint.startsWith('ta')) return hasLatinWords ? 'mixed' : 'ta';
  if (hint.startsWith('en')) return 'en';
  return 'en';
}

function getSarvamApiKey() {
  return process.env.SARVAM_API_KEY?.trim() || '';
}

function parseRetryAfterSeconds(response) {
  const raw = response?.headers?.get?.('retry-after');
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.min(180, Math.max(10, parsed));
  }
  return 30;
}

function resolveAudioExtension(mimeType = '') {
  const lower = String(mimeType).toLowerCase();
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'mp4';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  return 'webm';
}

function sanitizeTextForSpeech(text = '') {
  return String(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>]/g, '')
    .replace(/₹\s*/g, 'rupees ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

function assertSarvamReady() {
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    const err = new Error('SARVAM_API_KEY is not configured in backend environment variables.');
    err.statusCode = 503;
    throw err;
  }

  if (Date.now() < sarvamCooldownUntil) {
    const waitSec = Math.max(1, Math.ceil((sarvamCooldownUntil - Date.now()) / 1000));
    const err = new Error(`Voice service is temporarily busy. Please try again in ${waitSec}s.`);
    err.statusCode = 429;
    err.retryAfterSeconds = waitSec;
    throw err;
  }

  return apiKey;
}

export async function transcribeWithSarvam({
  buffer,
  mimeType = 'audio/webm',
  languageCode = 'unknown',
}) {
  if (!buffer || buffer.length === 0) {
    const err = new Error('No audio data was received. Please record your voice and try again.');
    err.statusCode = 400;
    throw err;
  }

  const apiKey = assertSarvamReady();
  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const ext = resolveAudioExtension(cleanMime);

  const formData = new FormData();
  const audioBlob = new Blob([buffer], { type: cleanMime });
  formData.append('file', audioBlob, `voice-input.${ext}`);
  formData.append('model', process.env.SARVAM_STT_MODEL || 'saaras:v3');
  formData.append('mode', 'transcribe');
  formData.append('language_code', languageCode || 'unknown');

  let response;
  try {
    response = await fetch(SARVAM_STT_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: formData,
      signal: AbortSignal.timeout(15000),
    });
  } catch (networkErr) {
    const err = new Error(`Sarvam Speech-to-Text service is unreachable (${networkErr.message}).`);
    err.statusCode = 503;
    throw err;
  }

  if (response.status === 429) {
    const waitSec = parseRetryAfterSeconds(response);
    sarvamCooldownUntil = Date.now() + waitSec * 1000;
    const err = new Error(`Voice recognition rate limit reached. Please wait ${waitSec}s and try again.`);
    err.statusCode = 429;
    err.retryAfterSeconds = waitSec;
    throw err;
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(
      payload?.error?.message || payload?.message || 'Speech recognition failed. Please try again.'
    );
    err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw err;
  }

  const transcript = typeof payload?.transcript === 'string' ? payload.transcript.trim() : '';
  if (!transcript) {
    const err = new Error('Could not recognize clear speech. Please speak closer to the mic and try again.');
    err.statusCode = 422;
    throw err;
  }

  const rawCode = payload?.language_code || 'en-IN';
  const detectedLanguage = detectTextLanguage(transcript, rawCode);

  return {
    transcript,
    languageCode: rawCode,
    detectedLanguage,
  };
}

export async function synthesizeWithSarvam({ text, language = 'en' }) {
  const cleaned = sanitizeTextForSpeech(text);
  if (!cleaned) {
    const err = new Error('Response text is required for speech synthesis.');
    err.statusCode = 400;
    throw err;
  }

  const detected = detectTextLanguage(cleaned, language === 'ta' ? 'ta-IN' : language);
  const targetLanguageCode = detected === 'ta' || detected === 'mixed' ? 'ta-IN' : 'en-IN';
  const cacheKey = `${targetLanguageCode}:${cleaned}`;

  const cached = ttsCache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const apiKey = assertSarvamReady();

  let response;
  try {
    response = await fetch(SARVAM_TTS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify({
        inputs: [cleaned],
        target_language_code: targetLanguageCode,
        speaker: process.env.SARVAM_TTS_SPEAKER || 'ritu',
        model: process.env.SARVAM_TTS_MODEL || 'bulbul:v3',
        speech_sample_rate: 22050,
        pace: 1.0,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (networkErr) {
    const err = new Error(`Sarvam Text-to-Speech service is unreachable (${networkErr.message}).`);
    err.statusCode = 503;
    throw err;
  }

  if (response.status === 429) {
    const waitSec = parseRetryAfterSeconds(response);
    sarvamCooldownUntil = Date.now() + waitSec * 1000;
    const err = new Error(`Text-to-speech rate limit reached. Please wait ${waitSec}s and try again.`);
    err.statusCode = 429;
    err.retryAfterSeconds = waitSec;
    throw err;
  }

  const payload = await response.json().catch(() => null);
  const audioBase64 = payload?.audios?.[0];

  if (!response.ok || !audioBase64) {
    const err = new Error(
      payload?.error?.message || payload?.message || 'Unable to generate voice audio right now.'
    );
    err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw err;
  }

  const result = {
    audioBase64,
    mimeType: 'audio/wav',
    languageCode: targetLanguageCode,
    cached: false,
  };
  ttsCache.set(cacheKey, result);
  return result;
}
