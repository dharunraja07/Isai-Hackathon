import {
  Check,
  Loader2,
  MessageCircle,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatAiErrorMessage } from '../../utils/aiError';
import TranslationTree from '../common/TranslationTree';

const ADMIN_PROMPTS = [
  'Which materials are running low?',
  'How many orders are delayed?',
  'How much payment is pending?',
];

const ARTISAN_PROMPTS = [
  'What work assignments do I have?',
  'How much payment is pending for me?',
];

const LANGUAGE_LABELS = {
  ta: 'தமிழ் (Tamil)',
  en: 'English',
  mixed: 'தமிழ் + English',
};

const MAX_RECORDING_SECONDS = 28;

function getGreeting(isArtisan) {
  return isArtisan
    ? 'Namaste! Ask me by voice or text (Tamil / English) about your assigned craft batches, attendance, or pending wages.'
    : 'Namaste! Ask Kottravai AI by voice or text (Tamil / English) about material stock, delayed orders, production, payments, or artisans.';
}

function getSupportedAudioMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
}

function base64ToAudioUrl(base64, mimeType = 'audio/wav') {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

function getMicrophoneErrorMessage(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission was denied. Please allow microphone access in your browser settings.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was found on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is currently in use by another application.';
  }
  return 'Could not start voice recording. Please check your microphone and try again.';
}

export default function GlobalChatbot() {
  const { i18n, t } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);

  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [voiceLanguage, setVoiceLanguage] = useState('');

  const [playingMessageId, setPlayingMessageId] = useState(null);
  const [isAudioPaused, setIsAudioPaused] = useState(false);
  const [confirmingActionId, setConfirmingActionId] = useState('');

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const requestIdRef = useRef(0);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const audioRef = useRef(null);
  const createdAudioUrlsRef = useRef([]);

  const userId = user?._id || user?.id;
  const isArtisan = user?.role === 'Artisan';

  const stopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    setPlayingMessageId(null);
    setIsAudioPaused(false);
  }, []);

  const cleanupMediaStream = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const cleanupAudioUrls = useCallback(() => {
    createdAudioUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    createdAudioUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
      cleanupMediaStream();
      cleanupAudioUrls();
    };
  }, [stopPlayback, cleanupMediaStream, cleanupAudioUrls]);

  useEffect(() => {
    if (!userId) return;
    requestIdRef.current += 1;
    stopPlayback();
    cleanupMediaStream();
    cleanupAudioUrls();
    setMessages([
      {
        id: `greeting-${userId}`,
        role: 'assistant',
        text: t(getGreeting(isArtisan), { defaultValue: getGreeting(isArtisan) }),
        responseLanguage: i18n.resolvedLanguage?.startsWith('ta') ? 'ta' : 'en',
      },
    ]);
    setQuestion('');
    setVoiceLanguage('');
    setVoiceError('');
    setAsking(false);
    setRecording(false);
    setTranscribing(false);
  }, [
    userId,
    isArtisan,
    i18n.resolvedLanguage,
    t,
    stopPlayback,
    cleanupMediaStream,
    cleanupAudioUrls,
  ]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && (messages.length > 1 || asking || transcribing)) {
      messagesEndRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [isOpen, messages, asking, transcribing]);

  const updateMessageById = useCallback((messageId, updater) => {
    setMessages((current) =>
      current.map((msg) => (msg.id === messageId ? { ...msg, ...updater(msg) } : msg))
    );
  }, []);

  const playAudioUrl = useCallback(
    (messageId, audioUrl, { restart = false } = {}) => {
      if (!audioUrl) return;

      if (audioRef.current && playingMessageId === messageId && !restart) {
        if (audioRef.current.paused) {
          audioRef.current.play().catch(() => {});
          setIsAudioPaused(false);
        } else {
          audioRef.current.pause();
          setIsAudioPaused(true);
        }
        return;
      }

      stopPlayback();
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      setPlayingMessageId(messageId);
      setIsAudioPaused(false);

      audio.onended = () => {
        setPlayingMessageId(null);
        setIsAudioPaused(false);
      };
      audio.onerror = () => {
        setPlayingMessageId(null);
        setIsAudioPaused(false);
        updateMessageById(messageId, () => ({
          audioError: 'Audio playback failed in this browser.',
        }));
      };
      audio.play().catch(() => {
        // Browser autoplay policy may require direct user click on Play.
        setIsAudioPaused(true);
      });
    },
    [playingMessageId, stopPlayback, updateMessageById]
  );

  const generateAndPlaySpeech = useCallback(
    async (messageId, text, language, { autoPlay = true } = {}) => {
      updateMessageById(messageId, () => ({ audioLoading: true, audioError: '' }));
      try {
        const res = await api.post('/ai/text-to-speech', {
          text,
          language: language || 'en',
        });
        const { audioBase64, mimeType } = res.data?.data || {};
        if (!audioBase64) {
          throw new Error('No audio returned');
        }
        const audioUrl = base64ToAudioUrl(audioBase64, mimeType || 'audio/wav');
        createdAudioUrlsRef.current.push(audioUrl);
        updateMessageById(messageId, () => ({
          audioUrl,
          audioLoading: false,
          audioError: '',
        }));
        if (autoPlay) {
          playAudioUrl(messageId, audioUrl, { restart: true });
        }
      } catch (err) {
        updateMessageById(messageId, () => ({
          audioLoading: false,
          audioError: formatAiErrorMessage(
            err,
            'Voice playback unavailable right now. Text response is shown above.'
          ),
        }));
      }
    },
    [playAudioUrl, updateMessageById]
  );

  if (!isAuthenticated || !user) return null;

  async function transcribeAudioBlob(blob, mimeType) {
    setTranscribing(true);
    setVoiceError('');
    try {
      const formData = new FormData();
      const ext = mimeType.includes('ogg')
        ? 'ogg'
        : mimeType.includes('mp4')
          ? 'mp4'
          : 'webm';
      formData.append('audio', blob, `voice.${ext}`);
      formData.append('languageCode', 'unknown');

      const response = await api.post('/ai/speech-to-text', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const { transcript, detectedLanguage } = response.data?.data || {};
      if (!transcript) {
        setVoiceError('No speech detected. Please speak clearly and try again.');
        return;
      }

      setQuestion(transcript);
      setVoiceLanguage(detectedLanguage || 'en');
      inputRef.current?.focus();
    } catch (err) {
      setVoiceError(
        formatAiErrorMessage(err, 'Speech recognition failed. Please try again or type your question.')
      );
    } finally {
      setTranscribing(false);
    }
  }

  function stopVoiceRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  }

  async function startVoiceRecording() {
    if (recording) {
      stopVoiceRecording();
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError('Voice recording is not supported in this browser. Please type your question.');
      return;
    }

    stopPlayback();
    setVoiceError('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredMime = getSupportedAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        cleanupMediaStream();
        setRecording(false);
        setRecordingSeconds(0);

        if (!chunks.length) {
          setVoiceError('No audio was captured. Please try again.');
          return;
        }
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 200) {
          setVoiceError('Recording was too short. Please hold or speak a bit longer.');
          return;
        }
        transcribeAudioBlob(blob, mimeType);
      };

      recorder.onerror = () => {
        cleanupMediaStream();
        setRecording(false);
        setRecordingSeconds(0);
        setVoiceError('Voice recording encountered an error. Please try again.');
      };

      recorder.start();
      setRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            stopVoiceRecording();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      cleanupMediaStream();
      setRecording(false);
      setVoiceError(getMicrophoneErrorMessage(err));
    }
  }

  async function sendQuestion(textToAsk) {
    const trimmed = textToAsk.trim();
    if (!trimmed || asking || recording || transcribing) return;

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const initiatedByVoice = Boolean(voiceLanguage);
    const requestedLang =
      voiceLanguage || (i18n.resolvedLanguage?.startsWith('ta') ? 'ta' : 'auto');

    setMessages((current) => [
      ...current,
      { id: `user-${requestId}`, role: 'user', text: trimmed },
    ]);
    setQuestion('');
    setVoiceLanguage('');
    setVoiceError('');
    setAsking(true);

    const recentHistory = messages
      .filter((msg, idx) => idx > 0 && !msg.isError)
      .slice(-4)
      .map((msg) => ({ role: msg.role, text: msg.text }));

    try {
      const response = await api.post('/ai/chat', {
        question: trimmed,
        language: requestedLang,
        history: recentHistory,
      });
      if (requestIdRef.current !== requestId) return;
      const data = response.data?.data;
      const assistantId = `assistant-${requestId}`;
      const answerText = data?.answer || 'No response received.';
      const responseLang = data?.responseLanguage || (requestedLang === 'auto' ? 'en' : requestedLang);

      setMessages((current) => [
        ...current,
        {
          id: assistantId,
          role: 'assistant',
          text: answerText,
          note: data?.note,
          responseLanguage: responseLang,
          pendingAction: data?.pendingAction || null,
          actionHandled: false,
        },
      ]);

      if (initiatedByVoice && answerText) {
        generateAndPlaySpeech(assistantId, answerText, responseLang, { autoPlay: true });
      }
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      setMessages((current) => [
        ...current,
        {
          id: `err-${requestId}`,
          role: 'assistant',
          text: formatAiErrorMessage(error, 'Unable to process your question right now.'),
          isError: true,
        },
      ]);
    } finally {
      if (requestIdRef.current === requestId) setAsking(false);
    }
  }

  async function handleConfirmAction(messageId, pendingAction) {
    if (!pendingAction?.actionId || confirmingActionId) return;
    setConfirmingActionId(pendingAction.actionId);
    try {
      const res = await api.post('/ai/confirm-action', {
        actionId: pendingAction.actionId,
      });
      updateMessageById(messageId, () => ({ actionHandled: 'confirmed' }));
      setMessages((current) => [
        ...current,
        {
          id: `confirm-${Date.now()}`,
          role: 'assistant',
          text: res.data?.message || 'Action completed successfully.',
          responseLanguage: 'en',
        },
      ]);
    } catch (err) {
      setMessages((current) => [
        ...current,
        {
          id: `confirm-err-${Date.now()}`,
          role: 'assistant',
          text: formatAiErrorMessage(err, 'Unable to complete the requested action.'),
          isError: true,
        },
      ]);
    } finally {
      setConfirmingActionId('');
    }
  }

  function handleCancelAction(messageId) {
    updateMessageById(messageId, () => ({ actionHandled: 'cancelled' }));
    setMessages((current) => [
      ...current,
      {
        id: `cancel-${Date.now()}`,
        role: 'assistant',
        text: 'Action cancelled. No changes were made.',
        responseLanguage: 'en',
      },
    ]);
  }

  const promptChips = isArtisan ? ARTISAN_PROMPTS : ADMIN_PROMPTS;

  return (
    <TranslationTree>
      <>
        {isOpen && (
          <section
            aria-labelledby="kottravai-chat-title"
            aria-modal="false"
            className="fixed right-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex h-[min(580px,calc(100dvh-6rem))] w-[min(400px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-[#E3D8C8] bg-[#FFFCF5] text-[#292524] shadow-[0_20px_60px_rgba(41,37,36,0.16)] sm:right-6 sm:bottom-6 sm:h-[min(580px,calc(100dvh-3rem))]"
            onKeyDown={(event) => {
              if (event.key === 'Escape') setIsOpen(false);
            }}
            role="dialog"
          >
            <header className="flex shrink-0 items-center justify-between border-b border-[#E3D8C8] px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E3D8C8] bg-[#F0E9DC] text-[#8B4513]">
                  <Sparkles aria-hidden="true" className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold" id="kottravai-chat-title">
                    Ask Kottravai AI
                  </h2>
                  <p className="text-[11px] text-[#78716C]">Tamil &amp; English Voice ERP Assistant</p>
                </div>
              </div>
              <button
                aria-label="Close chatbot"
                className="ml-3 rounded-lg p-2 text-[#78716C] transition hover:bg-[#F0E9DC] hover:text-[#292524] active:scale-[0.98]"
                onClick={() => {
                  stopPlayback();
                  if (recording) stopVoiceRecording();
                  setIsOpen(false);
                }}
                type="button"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </header>

            <div
              aria-live="polite"
              className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
              role="log"
            >
              {messages.map((message, index) => {
                const isThisPlaying = playingMessageId === message.id && !isAudioPaused;
                const isThisPaused = playingMessageId === message.id && isAudioPaused;

                return (
                  <div
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    key={message.id || `${index}-${message.role}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                        message.role === 'user'
                          ? 'rounded-br-md bg-[#8B4513] text-white'
                          : `rounded-bl-md border border-[#E3D8C8] bg-[#F0E9DC] text-[#292524] ${
                              message.isError ? 'text-[#B91C1C]' : ''
                            }`
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{message.text}</p>
                      {message.note && (
                        <p className="mt-1.5 text-[11px] text-[#78716C]">{message.note}</p>
                      )}

                      {message.pendingAction && !message.actionHandled && (
                        <div className="mt-2.5 rounded-xl border border-[#D4A373] bg-[#FFFCF5] p-2.5 text-xs space-y-2">
                          <p className="font-medium text-[#292524]">
                            {message.pendingAction.summary}
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={confirmingActionId === message.pendingAction.actionId}
                              onClick={() => handleConfirmAction(message.id, message.pendingAction)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#8B4513] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#73380E] disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="h-3 w-3" />
                              Confirm
                            </button>
                            <button
                              type="button"
                              disabled={confirmingActionId === message.pendingAction.actionId}
                              onClick={() => handleCancelAction(message.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E3D8C8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#78716C] hover:text-[#292524] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {message.role === 'assistant' && !message.isError && index > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#E3D8C8]/80 pt-2">
                          {message.audioLoading ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#78716C]">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Generating voice...
                            </span>
                          ) : message.audioUrl ? (
                            <>
                              <button
                                type="button"
                                onClick={() => playAudioUrl(message.id, message.audioUrl)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E3D8C8] bg-[#FFFCF5] px-2 py-1 text-[11px] font-medium text-[#292524] hover:border-[#8B4513] cursor-pointer"
                                aria-label={isThisPlaying ? 'Pause audio' : 'Play audio'}
                              >
                                {isThisPlaying ? (
                                  <>
                                    <Pause className="h-3 w-3 text-[#8B4513]" />
                                    Pause
                                  </>
                                ) : (
                                  <>
                                    <Play className="h-3 w-3 text-[#8B4513]" />
                                    {isThisPaused ? 'Resume' : 'Play'}
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  playAudioUrl(message.id, message.audioUrl, { restart: true })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E3D8C8] bg-[#FFFCF5] px-2 py-1 text-[11px] font-medium text-[#78716C] hover:text-[#292524] cursor-pointer"
                                aria-label="Replay audio"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Replay
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                generateAndPlaySpeech(
                                  message.id,
                                  message.text,
                                  message.responseLanguage || 'en',
                                  { autoPlay: true }
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E3D8C8] bg-[#FFFCF5] px-2 py-1 text-[11px] font-medium text-[#8B4513] hover:bg-white cursor-pointer"
                              aria-label="Listen to response"
                            >
                              <Volume2 className="h-3 w-3" />
                              Listen
                            </button>
                          )}
                          {message.audioError && (
                            <span className="w-full text-[11px] text-[#B91C1C]">
                              {message.audioError}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {messages.length === 1 && !asking && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-medium text-[#78716C]">Try asking</p>
                  {promptChips.map((prompt) => (
                    <button
                      className="block w-full rounded-xl border border-[#E3D8C8] bg-white px-3 py-2 text-left text-xs text-[#292524] transition hover:border-[#8B4513] hover:bg-[#F0E9DC] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={asking || recording || transcribing}
                      key={prompt}
                      onClick={() => sendQuestion(prompt)}
                      type="button"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {asking && (
                <p className="text-xs text-[#78716C]" role="status">
                  Thinking...
                </p>
              )}
              <div ref={messagesEndRef} />
            </div>

            {(recording || transcribing || voiceError || voiceLanguage) && (
              <div className="border-t border-[#E3D8C8] bg-[#F0E9DC]/65 px-3 py-2 text-xs">
                {recording && (
                  <div className="flex items-center justify-between text-[#8B4513]" role="status">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span className="h-2 w-2 rounded-full bg-[#DC2626] animate-pulse" />
                      Listening ({recordingSeconds}s)... Tap stop when finished
                    </span>
                    <button
                      type="button"
                      onClick={stopVoiceRecording}
                      className="font-semibold underline cursor-pointer"
                    >
                      Stop
                    </button>
                  </div>
                )}
                {transcribing && (
                  <div className="flex items-center gap-2 text-[#78716C]" role="status">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8B4513]" />
                    Recognizing Tamil / English speech...
                  </div>
                )}
                {voiceError && <p className="text-[#DC2626]">{voiceError}</p>}
                {!recording && !transcribing && !voiceError && voiceLanguage && (
                  <div className="flex items-center justify-between text-[#52796F]">
                    <span>
                      Detected speech: <strong>{LANGUAGE_LABELS[voiceLanguage] || voiceLanguage}</strong> — review &amp; send
                    </span>
                    <button
                      type="button"
                      onClick={() => setVoiceLanguage('')}
                      className="text-[11px] underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            )}

            <form
              className="flex shrink-0 items-center gap-2 border-t border-[#E3D8C8] bg-[#FFFCF5] p-3"
              onSubmit={(event) => {
                event.preventDefault();
                sendQuestion(question);
              }}
            >
              <input
                aria-label="Ask Kottravai AI a question"
                autoComplete="off"
                className="min-w-0 flex-1 rounded-xl border border-[#E3D8C8] bg-white px-3.5 py-3 text-sm text-[#292524] outline-none placeholder:text-[#78716C] focus:border-[#8B4513] focus:ring-2 focus:ring-[#8B4513]/20"
                disabled={recording || transcribing}
                onChange={(event) => {
                  const val = event.target.value;
                  setQuestion(val);
                  if (!val.trim()) setVoiceLanguage('');
                }}
                placeholder="Ask in Tamil or English..."
                ref={inputRef}
                type="text"
                value={question}
              />
              <button
                aria-label={recording ? 'Stop voice recording' : 'Start voice input'}
                title={recording ? 'Stop recording' : 'Speak in Tamil or English'}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${
                  recording
                    ? 'border-[#DC2626] bg-[#DC2626] text-white animate-pulse'
                    : 'border-[#E3D8C8] bg-[#F0E9DC] text-[#8B4513] hover:border-[#8B4513]'
                }`}
                disabled={asking || transcribing}
                onClick={startVoiceRecording}
                type="button"
              >
                {recording ? (
                  <Square aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Mic aria-hidden="true" className="h-4 w-4" />
                )}
              </button>
              <button
                aria-label="Send question"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#8B4513] text-white transition hover:bg-[#A35A23] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                disabled={!question.trim() || asking || recording || transcribing}
                type="submit"
              >
                <Send aria-hidden="true" className="h-4 w-4" />
              </button>
            </form>
          </section>
        )}

        {!isOpen && (
          <button
            aria-expanded={false}
            aria-label="Open Kottravai AI chatbot"
            className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-[#8B4513] text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#73380E] active:translate-y-0 active:scale-[0.97] sm:right-6 sm:bottom-6 cursor-pointer"
            onClick={() => setIsOpen(true)}
            type="button"
          >
            <MessageCircle aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      </>
    </TranslationTree>
  );
}
