import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import app from '../src/app.js';
import Artisan from '../src/models/Artisan.js';
import Order from '../src/models/Order.js';
import Payment from '../src/models/Payment.js';
import Product from '../src/models/Product.js';
import Production from '../src/models/Production.js';
import RawMaterial from '../src/models/RawMaterial.js';
import User from '../src/models/User.js';
import { resetAiServiceStateForTests } from '../src/services/aiService.js';
import {
  detectTextLanguage,
  resetVoiceServiceStateForTests,
} from '../src/services/voiceService.js';
import { generateToken } from '../src/utils/generateToken.js';

function makeLeanQuery(result) {
  return {
    populate() {
      return this;
    },
    select() {
      return this;
    },
    sort() {
      return this;
    },
    limit() {
      return this;
    },
    lean: async () => result,
  };
}

describe('Bilingual Tamil + English Voice Chatbot (Sarvam STT/TTS + Gemini + Confirmation)', () => {
  const originalFetch = globalThis.fetch;
  const originalUserFindById = User.findById;
  const originalOrderFind = Order.find;
  const originalOrderFindOne = Order.findOne;
  const originalOrderFindById = Order.findById;
  const originalOrderFindByIdAndUpdate = Order.findByIdAndUpdate;
  const originalOrderCount = Order.countDocuments;
  const originalOrderAgg = Order.aggregate;
  const originalMaterialFind = RawMaterial.find;
  const originalProductionFind = Production.find;
  const originalPaymentFind = Payment.find;
  const originalProductCount = Product.countDocuments;
  const originalProductFind = Product.find;
  const originalArtisanFind = Artisan.find;

  const originalJwtSecret = process.env.JWT_SECRET;
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalSarvamKey = process.env.SARVAM_API_KEY;

  const managerUser = {
    _id: '507f1f77bcf86cd799439051',
    name: 'Meenakshi Manager',
    email: 'manager@artisanerp.com',
    role: 'Manager',
    isActive: true,
    approvalStatus: 'Approved',
  };

  beforeEach(() => {
    process.env.JWT_SECRET = 'test_jwt_secret_for_voice_chatbot';
    process.env.GEMINI_API_KEY = 'test_gemini_key';
    process.env.SARVAM_API_KEY = 'test_sarvam_key';
    resetAiServiceStateForTests();
    resetVoiceServiceStateForTests();

    User.findById = async (id) => (String(id) === managerUser._id ? managerUser : null);
    RawMaterial.find = () =>
      makeLeanQuery([{ name: 'Coconut Shells', unit: 'piece', availableStock: 10, minimumStock: 50 }]);
    Order.find = () => makeLeanQuery([]);
    Order.countDocuments = async () => 5;
    Order.aggregate = async () => [{ monthlySalesAmount: 25000, monthlyOrderCount: 5 }];
    Production.find = () => makeLeanQuery([]);
    Payment.find = () => makeLeanQuery([]);
    Product.countDocuments = async () => 20;
    Product.find = () => makeLeanQuery([]);
    Artisan.find = () =>
      makeLeanQuery([
        { artisanCode: 'ART-KTV-001', name: 'Regina S', location: 'Mathalampaarai', skills: [], paymentType: 'Piece-rate', isActive: true },
        { artisanCode: 'ART-KTV-002', name: 'Jeeva E', location: 'Mathalampaarai', skills: [], paymentType: 'Piece-rate', isActive: true },
      ]);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    User.findById = originalUserFindById;
    Order.find = originalOrderFind;
    Order.findOne = originalOrderFindOne;
    Order.findById = originalOrderFindById;
    Order.findByIdAndUpdate = originalOrderFindByIdAndUpdate;
    Order.countDocuments = originalOrderCount;
    Order.aggregate = originalOrderAgg;
    RawMaterial.find = originalMaterialFind;
    Production.find = originalProductionFind;
    Payment.find = originalPaymentFind;
    Product.countDocuments = originalProductCount;
    Product.find = originalProductFind;
    Artisan.find = originalArtisanFind;
    process.env.JWT_SECRET = originalJwtSecret;
    process.env.GEMINI_API_KEY = originalGeminiKey;
    process.env.SARVAM_API_KEY = originalSarvamKey;
    resetAiServiceStateForTests();
    resetVoiceServiceStateForTests();
  });

  it('detects Tamil, English, and mixed Tamil-English text accurately', () => {
    assert.equal(detectTextLanguage('இருப்பு குறைவாக உள்ள பொருட்கள் எவை?'), 'ta');
    assert.equal(detectTextLanguage('Which materials are running low?'), 'en');
    assert.equal(detectTextLanguage('எந்த stock குறைவாக உள்ளது?'), 'mixed');
  });

  it('rejects unauthenticated STT and TTS requests with HTTP 401', async () => {
    const sttRes = await request(app).post('/api/ai/speech-to-text');
    assert.equal(sttRes.status, 401);

    const ttsRes = await request(app).post('/api/ai/text-to-speech').send({ text: 'Hello' });
    assert.equal(ttsRes.status, 401);
  });

  it('transcribes Tamil, English, and mixed audio via Sarvam STT with auto language detection', async () => {
    const token = generateToken(managerUser);
    const mockTranscripts = [
      { transcript: 'கைவினைஞர்களின் பெயர்களை பட்டியலிடுங்கள்', language_code: 'ta-IN', expected: 'ta' },
      { transcript: 'How many orders are delayed?', language_code: 'en-IN', expected: 'en' },
      { transcript: 'எந்த order தாமதமாக உள்ளது?', language_code: 'ta-IN', expected: 'mixed' },
    ];

    let idx = 0;
    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'https://api.sarvam.ai/speech-to-text');
      assert.equal(init.headers['api-subscription-key'], 'test_sarvam_key');
      const item = mockTranscripts[idx++];
      return new Response(
        JSON.stringify({ transcript: item.transcript, language_code: item.language_code }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    for (const item of mockTranscripts) {
      const res = await request(app)
        .post('/api/ai/speech-to-text')
        .set('Authorization', `Bearer ${token}`)
        .attach('audio', Buffer.from('fake-webm-audio-data'), {
          filename: 'voice.webm',
          contentType: 'audio/webm',
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.transcript, item.transcript);
      assert.equal(res.body.data.detectedLanguage, item.expected);
    }
  });

  it('instructs Gemini to respond in Tamil, English, or mixed Tamil-English matching input', async () => {
    const token = generateToken(managerUser);
    const capturedPrompts = [];

    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      const text = body.contents[0].parts[0].text;
      capturedPrompts.push(text);
      const isMixed = text.includes('bilingual Tamil-English');
      const isTamil = text.includes('natural Tamil (தமிழ் Unicode)');
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: isMixed
                      ? 'Coconut Shells stock குறைவாக உள்ளது (10/50).'
                      : isTamil
                        ? 'தேங்காய் ஓடுகள் இருப்பு குறைவாக உள்ளது (10/50).'
                        : 'Coconut Shells are low in stock (10/50).',
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const taRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'இருப்பு குறைவாக உள்ள பொருட்கள் எவை?', language: 'ta' });
    assert.equal(taRes.status, 200);
    assert.equal(taRes.body.data.responseLanguage, 'ta');
    assert.match(taRes.body.data.answer, /[\u0B80-\u0BFF]/);

    const mixedRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'எந்த stock குறைவாக உள்ளது?', language: 'mixed' });
    assert.equal(mixedRes.status, 200);
    assert.equal(mixedRes.body.data.responseLanguage, 'mixed');
    assert.match(capturedPrompts[1], /bilingual Tamil-English/i);

    const enRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Which materials are low?', language: 'en' });
    assert.equal(enRes.status, 200);
    assert.equal(enRes.body.data.responseLanguage, 'en');
  });

  it('synthesizes Tamil and English TTS via Sarvam Bulbul and caches repeated audio', async () => {
    const token = generateToken(managerUser);
    const ttsCalls = [];

    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'https://api.sarvam.ai/text-to-speech');
      assert.equal(init.headers['api-subscription-key'], 'test_sarvam_key');
      const body = JSON.parse(init.body);
      ttsCalls.push(body);
      return new Response(
        JSON.stringify({ audios: ['UklGRiQAAABXQVZFZm10IBAAAAABAAEA'] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const taRes = await request(app)
      .post('/api/ai/text-to-speech')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'தேங்காய் ஓடுகள் இருப்பு குறைவாக உள்ளது.', language: 'ta' });

    assert.equal(taRes.status, 200);
    assert.equal(taRes.body.data.languageCode, 'ta-IN');
    assert.equal(taRes.body.data.cached, false);
    assert.equal(ttsCalls[0].target_language_code, 'ta-IN');

    // Repeated TTS call should hit cache without hitting Sarvam API again.
    const cachedRes = await request(app)
      .post('/api/ai/text-to-speech')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'தேங்காய் ஓடுகள் இருப்பு குறைவாக உள்ளது.', language: 'ta' });
    assert.equal(cachedRes.status, 200);
    assert.equal(cachedRes.body.data.cached, true);
    assert.equal(ttsCalls.length, 1);

    const enRes = await request(app)
      .post('/api/ai/text-to-speech')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Coconut Shells are low in stock.', language: 'en' });
    assert.equal(enRes.status, 200);
    assert.equal(enRes.body.data.languageCode, 'en-IN');
    assert.equal(ttsCalls[1].target_language_code, 'en-IN');
  });

  it('requires user confirmation before executing ERP write operations from chatbot', async () => {
    const token = generateToken(managerUser);
    let updated = false;

    Order.findOne = () =>
      makeLeanQuery({ _id: '507f1f77bcf86cd799439088', orderNumber: 'ORD-2026-1201', status: 'Pending' });
    Order.findById = async () => ({
      _id: '507f1f77bcf86cd799439088',
      orderNumber: 'ORD-2026-1201',
      status: 'Pending',
    });
    Order.findByIdAndUpdate = async (_id, updates) => {
      updated = true;
      return {
        orderNumber: 'ORD-2026-1201',
        status: updates.status || 'Pending',
        paymentStatus: updates.paymentStatus || 'Unpaid',
      };
    };

    const chatRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Update order ORD-2026-1201 status to Confirmed', language: 'en' });

    assert.equal(chatRes.status, 200);
    assert.equal(updated, false, 'Must NOT execute write before explicit user confirmation');
    assert.ok(chatRes.body.data.pendingAction?.actionId);

    const confirmRes = await request(app)
      .post('/api/ai/confirm-action')
      .set('Authorization', `Bearer ${token}`)
      .send({ actionId: chatRes.body.data.pendingAction.actionId });

    assert.equal(confirmRes.status, 200);
    assert.equal(updated, true);
    assert.equal(confirmRes.body.data.order.status, 'Confirmed');
  });

  it('enforces per-user rate limiting on voice endpoints and handles Sarvam 429 cleanly', async () => {
    const isolatedUser = {
      _id: '507f1f77bcf86cd799439059',
      name: 'Voice Limit User',
      email: 'voicelimit@artisanerp.com',
      role: 'Admin',
      isActive: true,
      approvalStatus: 'Approved',
    };
    User.findById = async (id) => (String(id) === isolatedUser._id ? isolatedUser : null);
    const token = generateToken(isolatedUser);

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { message: 'Too many requests' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '20' },
      });

    const sarvam429Res = await request(app)
      .post('/api/ai/text-to-speech')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Test message', language: 'en' });
    assert.equal(sarvam429Res.status, 429);
    assert.match(sarvam429Res.body.message, /20s/);

    // Subsequent calls up to 10/min still hit local voice rate limiter at #11 without calling Sarvam during cooldown.
    let finalStatus = 0;
    for (let i = 2; i <= 11; i += 1) {
      const r = await request(app)
        .post('/api/ai/text-to-speech')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Test message ${i}`, language: 'en' });
      finalStatus = r.status;
    }
    assert.equal(finalStatus, 429);
  });
});
