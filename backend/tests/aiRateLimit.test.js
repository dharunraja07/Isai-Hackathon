import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import express from 'express';
import request from 'supertest';
import app from '../src/app.js';
import { MongoRateLimitStore, createAiRateLimiters } from '../src/middleware/aiRateLimiter.js';
import Artisan from '../src/models/Artisan.js';
import Attendance from '../src/models/Attendance.js';
import Order from '../src/models/Order.js';
import Payment from '../src/models/Payment.js';
import Product from '../src/models/Product.js';
import Production from '../src/models/Production.js';
import QualityCheck from '../src/models/QualityCheck.js';
import RawMaterial from '../src/models/RawMaterial.js';
import User from '../src/models/User.js';
import WorkAssignment from '../src/models/WorkAssignment.js';
import { askGeminiErpAssistant, resetAiServiceStateForTests } from '../src/services/aiService.js';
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

describe('AI Rate Limiting, Auth, Caching & Gemini 429 Handling', () => {
  const originalFetch = globalThis.fetch;
  const originalUserFindById = User.findById;
  const originalOrderFind = Order.find;
  const originalOrderCount = Order.countDocuments;
  const originalOrderAgg = Order.aggregate;
  const originalMaterialFind = RawMaterial.find;
  const originalProductionFind = Production.find;
  const originalPaymentFind = Payment.find;
  const originalPaymentAgg = Payment.aggregate;
  const originalProductCount = Product.countDocuments;
  const originalProductFind = Product.find;
  const originalArtisanFind = Artisan.find;
  const originalArtisanFindOne = Artisan.findOne;
  const originalWorkAssignmentFind = WorkAssignment.find;
  const originalAttendanceFind = Attendance.find;
  const originalQcAgg = QualityCheck.aggregate;
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  const userA = {
    _id: '507f1f77bcf86cd799439011',
    name: 'Admin Tester',
    email: 'admin@artisanerp.com',
    role: 'Admin',
    isActive: true,
    approvalStatus: 'Approved',
  };

  const userB = {
    _id: '507f1f77bcf86cd799439012',
    name: 'Manager Tester',
    email: 'manager@artisanerp.com',
    role: 'Manager',
    isActive: true,
    approvalStatus: 'Approved',
  };

  const artisanUser = {
    _id: '507f1f77bcf86cd799439013',
    name: 'Artisan Tester',
    email: 'artisan@artisanerp.com',
    role: 'Artisan',
    isActive: true,
    approvalStatus: 'Approved',
  };

  beforeEach(() => {
    process.env.JWT_SECRET = 'test_jwt_secret_for_ai_rate_limit';
    process.env.GEMINI_API_KEY = 'test_gemini_key_only_for_mocked_tests';
    resetAiServiceStateForTests();

    User.findById = async (id) => {
      if (String(id) === userA._id) return userA;
      if (String(id) === userB._id) return userB;
      if (String(id) === artisanUser._id) return artisanUser;
      return null;
    };

    RawMaterial.find = () =>
      makeLeanQuery([{ name: 'Bamboo Poles', unit: 'metre', availableStock: 5, minimumStock: 20 }]);
    Order.find = () => makeLeanQuery([]);
    Order.countDocuments = async () => 3;
    Order.aggregate = async () => [{ monthlySalesAmount: 15000, monthlyOrderCount: 3 }];
    Production.find = () => makeLeanQuery([]);
    Payment.find = () => makeLeanQuery([]);
    Payment.aggregate = async () => [];
    Product.countDocuments = async () => 20;
    Product.find = () => makeLeanQuery([]);
    Artisan.find = () =>
      makeLeanQuery([
        { artisanCode: 'ART-KTV-001', name: 'Regina S', location: 'Mathalampaarai', skills: [], paymentType: 'Piece-rate', isActive: true },
        { artisanCode: 'ART-KTV-002', name: 'Jeeva E', location: 'Mathalampaarai', skills: [], paymentType: 'Piece-rate', isActive: true },
        { artisanCode: 'ART-KTV-003', name: 'Subbalakshmi E', location: 'Mathalampaarai', skills: [], paymentType: 'Piece-rate', isActive: true },
        { artisanCode: 'ART-KTV-004', name: 'Shunmugapriya V', location: 'Mathalampaarai', skills: [], paymentType: 'Daily wage', isActive: true },
        { artisanCode: 'ART-KTV-005', name: 'Aswin', location: 'Coimbatore', skills: [], paymentType: 'Piece-rate', isActive: true },
      ]);
    Artisan.findOne = () => makeLeanQuery({ _id: '507f1f77bcf86cd799439099', name: 'Artisan Tester', paymentType: 'Piece-rate' });
    WorkAssignment.find = () => makeLeanQuery([]);
    Attendance.find = () => makeLeanQuery([]);
    QualityCheck.aggregate = async () => [];
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    User.findById = originalUserFindById;
    Order.find = originalOrderFind;
    Order.countDocuments = originalOrderCount;
    Order.aggregate = originalOrderAgg;
    RawMaterial.find = originalMaterialFind;
    Production.find = originalProductionFind;
    Payment.find = originalPaymentFind;
    Payment.aggregate = originalPaymentAgg;
    Product.countDocuments = originalProductCount;
    Product.find = originalProductFind;
    Artisan.find = originalArtisanFind;
    Artisan.findOne = originalArtisanFindOne;
    WorkAssignment.find = originalWorkAssignmentFind;
    Attendance.find = originalAttendanceFind;
    QualityCheck.aggregate = originalQcAgg;
    process.env.JWT_SECRET = originalJwtSecret;
    process.env.GEMINI_API_KEY = originalGeminiKey;
    resetAiServiceStateForTests();
  });

  it('rejects unauthenticated AI requests with HTTP 401', async () => {
    const res = await request(app).post('/api/ai/chat').send({ question: 'Low stock?' });
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('enforces 5 requests/minute per authenticated user without blocking other users', async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Bamboo Poles are low in stock.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    const tokenA = generateToken(userA);
    const tokenB = generateToken(userB);

    for (let i = 1; i <= 5; i += 1) {
      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ question: `Stock check question ${i}` });
      assert.equal(res.status, 200, `Request ${i} for userA should succeed`);
    }

    const blockedRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ question: 'Stock check question 6' });

    assert.equal(blockedRes.status, 429);
    assert.equal(blockedRes.body.success, false);
    assert.match(blockedRes.body.message, /5 requests per minute per user/i);
    assert.ok(blockedRes.headers['retry-after']);
    assert.ok(blockedRes.body.data.retryAfterSeconds >= 1);

    // A second authenticated user from the same IP still has their own quota.
    const userBRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ question: 'Stock check from user B' });

    assert.equal(userBRes.status, 200);
    assert.equal(userBRes.body.success, true);
  });

  it('enforces 30 requests/hour per authenticated user and shares limits across instances', async () => {
    const sharedHourBacking = new Map();
    const createSharedHourStore = () => {
      const store = new MongoRateLimitStore('test-hour');
      store.memoryBuckets = sharedHourBacking;
      return store;
    };

    const buildInstance = (prefix) => {
      const instance = express();
      const { aiMinuteLimiter, aiHourLimiter } = createAiRateLimiters({
        minuteMax: 50,
        hourMax: 30,
        minuteStore: new MongoRateLimitStore(prefix),
        hourStore: createSharedHourStore(),
      });
      instance.use((req, _res, next) => {
        req.user = { _id: 'user-hourly-test' };
        next();
      });
      instance.get('/ai-test', aiMinuteLimiter, aiHourLimiter, (_req, res) => {
        res.status(200).json({ success: true });
      });
      return instance;
    };

    const instance1 = buildInstance('test-min-a');
    const instance2 = buildInstance('test-min-b');

    for (let i = 1; i <= 30; i += 1) {
      const target = i % 2 === 0 ? instance1 : instance2;
      const res = await request(target).get('/ai-test');
      assert.equal(res.status, 200, `Hourly request ${i} should succeed`);
    }

    const blocked = await request(instance2).get('/ai-test');
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.success, false);
    assert.match(blocked.body.message, /30 requests per hour per user/i);
    assert.equal(blocked.body.data.window, 'hour');
  });

  it('handles Gemini API 429 gracefully without retrying and enters cooldown', async () => {
    let fetchCalls = 0;
    globalThis.fetch = async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({ error: { message: 'Quota exceeded' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '45' },
      });
    };

    const first = await askGeminiErpAssistant({
      question: 'Which materials are running low?',
      user: userA,
      language: 'en',
    });

    assert.equal(fetchCalls, 1, 'Must not retry when Gemini returns 429');
    assert.equal(first.source, 'erp-data-fallback');
    assert.equal(first.upstreamRateLimited, true);
    assert.equal(first.retryAfterSeconds, 45);
    assert.match(first.answer, /Low-stock materials/i);

    const second = await askGeminiErpAssistant({
      question: 'How many orders are delayed?',
      user: userA,
      language: 'en',
    });

    assert.equal(fetchCalls, 1, 'Cooldown must prevent unnecessary Gemini retries');
    assert.equal(second.source, 'erp-data-fallback');
    assert.equal(second.upstreamRateLimited, true);
  });

  it('reduces token consumption and caches repeated AI queries', async () => {
    let fetchCalls = 0;
    let capturedBody = null;
    globalThis.fetch = async (_url, init) => {
      fetchCalls += 1;
      capturedBody = JSON.parse(init.body);
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Bamboo Poles (5/20 metre) is low.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const longHistory = Array.from({ length: 8 }, (_, idx) => ({
      role: idx % 2 === 0 ? 'user' : 'assistant',
      text: `Message ${idx} ` + 'x'.repeat(300),
    }));

    const first = await askGeminiErpAssistant({
      question: '  Which materials   are low? ',
      user: userB,
      language: 'en',
      history: longHistory,
    });

    assert.equal(fetchCalls, 1);
    assert.equal(first.cached, false);
    assert.equal(capturedBody.generationConfig.maxOutputTokens, 300);
    const promptText = capturedBody.contents[0].parts[0].text;
    assert.ok(!promptText.includes('\n  "scope"'), 'ERP data JSON should be compact without pretty indentation');
    const historyLines = promptText.split('Recent Context:\n')[1].split('\nQuestion:')[0].split('\n');
    assert.equal(historyLines.length, 4, 'Conversation history should be capped at 4 recent messages');
    assert.ok(historyLines[0].length <= 260);

    const second = await askGeminiErpAssistant({
      question: 'which materials are low?',
      user: userB,
      language: 'en',
      history: longHistory,
    });

    assert.equal(fetchCalls, 1, 'Repeated normalized query should be served from cache');
    assert.equal(second.cached, true);
    assert.equal(second.answer, first.answer);
  });

  it('includes all registered artisans in verified ERP context and fallback even with misspelling', async () => {
    let capturedBody = null;
    globalThis.fetch = async (_url, init) => {
      capturedBody = JSON.parse(init.body);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: 'Regina S, Jeeva E, Subbalakshmi E, Shunmugapriya V, Aswin',
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    WorkAssignment.aggregate = async () => [
      { _id: '1', name: 'Jeeva E', totalCompleted: 10, totalAssigned: 10 },
    ];

    const res = await askGeminiErpAssistant({
      question: 'list out the total artisians names',
      user: userA,
      language: 'en',
    });

    assert.ok(res.intents.includes('artisan_directory'));
    assert.equal(res.data.artisansSummary.totalArtisans, 5);
    assert.equal(res.data.artisansSummary.artisans.length, 5);
    const promptText = capturedBody.contents[0].parts[0].text;
    for (const expectedName of ['Regina S', 'Jeeva E', 'Subbalakshmi E', 'Shunmugapriya V', 'Aswin']) {
      assert.ok(promptText.includes(expectedName), `Prompt must include ${expectedName}`);
    }

    // Verify deterministic fallback also lists all 5 artisans when Gemini is unconfigured.
    delete process.env.GEMINI_API_KEY;
    resetAiServiceStateForTests();
    const fallback = await askGeminiErpAssistant({
      question: 'list out the total artisians names',
      user: userA,
      language: 'en',
    });
    for (const expectedName of ['Regina S', 'Jeeva E', 'Subbalakshmi E', 'Shunmugapriya V', 'Aswin']) {
      assert.ok(fallback.answer.includes(expectedName), `Fallback must include ${expectedName}`);
    }
  });
});
