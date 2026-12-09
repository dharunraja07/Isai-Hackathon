import Artisan from '../models/Artisan.js';
import Attendance from '../models/Attendance.js';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import Product from '../models/Product.js';
import Production from '../models/Production.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import QualityCheck from '../models/QualityCheck.js';
import RawMaterial from '../models/RawMaterial.js';
import StockMovement from '../models/StockMovement.js';
import WorkAssignment from '../models/WorkAssignment.js';

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const CHAT_MAX_OUTPUT_TOKENS = 300;
const BRIEFING_MAX_OUTPUT_TOKENS = 120;
const MAX_HISTORY_TURNS = 4;
const MAX_HISTORY_CHARS = 240;

class TtlCache {
  constructor(ttlMs, maxEntries = 200) {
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
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  clear() {
    this.store.clear();
  }
}

const chatCache = new TtlCache(2 * 60 * 1000, 200);
const briefingCache = new TtlCache(5 * 60 * 1000, 100);
const inventoryForecastCache = new TtlCache(3 * 60 * 1000, 20);
const demandForecastCache = new TtlCache(5 * 60 * 1000, 20);

let geminiCooldownUntil = 0;

export function resetAiServiceStateForTests() {
  chatCache.clear();
  briefingCache.clear();
  inventoryForecastCache.clear();
  demandForecastCache.clear();
  geminiCooldownUntil = 0;
}

function getAiServiceUrl() {
  return (process.env.AI_SERVICE_URL || 'http://localhost:8000').replace(/\/+$/, '');
}

async function callPythonAiService(path, body) {
  const url = `${getAiServiceUrl()}${path}`;
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    const error = new Error(
      `AI service is unreachable at ${getAiServiceUrl()}. Ensure the Python FastAPI service is running (${err.message}).`
    );
    error.statusCode = 503;
    throw error;
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.detail || 'Python AI service returned an error.');
    error.statusCode = response.status;
    throw error;
  }
  return data;
}

export async function getInventoryForecastFromAi() {
  const cached = inventoryForecastCache.get('default');
  if (cached) {
    return { ...cached, cached: true };
  }

  const lookbackDays = 30;
  const since = new Date();
  since.setDate(since.getDate() - lookbackDays);

  const [materials, movements, pendingProductions] = await Promise.all([
    RawMaterial.find().lean(),
    StockMovement.find({ movementType: 'OUT', createdAt: { $gte: since } }).lean(),
    Production.find({
      materialsConsumed: false,
      status: { $in: ['Planned', 'Materials Pending', 'Ready'] },
    }).lean(),
  ]);

  const upcomingDemand = [];
  for (const plan of pendingProductions) {
    for (const reqItem of plan.materialRequirements || []) {
      upcomingDemand.push({
        material_id: String(reqItem.material),
        required_quantity: Number(reqItem.requiredQuantity || 0),
        expected_end_date: plan.expectedEndDate ? plan.expectedEndDate.toISOString() : null,
      });
    }
  }

  const forecastResult = await callPythonAiService('/forecast/inventory', {
    materials: materials.map((m) => ({
      id: String(m._id),
      name: m.name,
      category: m.category,
      unit: m.unit,
      available_stock: Number(m.availableStock || 0),
      minimum_stock: Number(m.minimumStock || 0),
      unit_cost: Number(m.unitCost || 0),
    })),
    consumption_history: movements.map((mov) => ({
      material_id: String(mov.material),
      quantity: Number(mov.quantity || 0),
      created_at: mov.createdAt.toISOString(),
    })),
    upcoming_demand: upcomingDemand,
    lookback_days: lookbackDays,
    target_buffer_days: 14,
  });

  inventoryForecastCache.set('default', forecastResult);
  return forecastResult;
}

export async function getDemandForecastFromAi(forecastMonths = 3) {
  const cacheKey = String(forecastMonths);
  const cached = demandForecastCache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const twoYearsAgo = new Date();
  twoYearsAgo.setMonth(twoYearsAgo.getMonth() - 24);

  const orders = await Order.find({
    status: { $ne: 'Cancelled' },
    orderDate: { $gte: twoYearsAgo },
  })
    .select('orderDate totalAmount items')
    .sort({ orderDate: 1 })
    .lean();

  const orderPoints = orders.map((ord) => ({
    order_date: (ord.orderDate || ord.createdAt || new Date()).toISOString(),
    total_amount: Number(ord.totalAmount || 0),
    total_quantity: (ord.items || []).reduce((sum, i) => sum + Number(i.quantity || 0), 0),
  }));

  const demandResult = await callPythonAiService('/forecast/demand', {
    orders: orderPoints,
    forecast_months: forecastMonths,
  });

  demandForecastCache.set(cacheKey, demandResult);
  return demandResult;
}

export async function getArtisanRecommendationsFromAi(productionId) {
  const production = await Production.findById(productionId)
    .populate('product', 'name category description unit')
    .lean();

  if (!production) {
    const error = new Error('Production plan not found.');
    error.statusCode = 404;
    throw error;
  }

  const [artisans, allAssignments, recentAttendance] = await Promise.all([
    Artisan.find({ isActive: true }).lean(),
    WorkAssignment.find().select('artisan assignedQuantity completedQuantity status production').lean(),
    Attendance.find().sort({ date: -1 }).limit(200).lean(),
  ]);

  const currentPlanAssigned = allAssignments
    .filter((a) => String(a.production) === String(production._id))
    .reduce((sum, a) => sum + a.assignedQuantity, 0);
  const unassignedQuantity = Math.max(0, production.plannedQuantity - currentPlanAssigned);

  if (unassignedQuantity === 0) {
    return {
      production: {
        id: production._id,
        planNumber: production.planNumber,
        productName: production.product?.name || '',
        plannedQuantity: production.plannedQuantity,
        unassignedQuantity: 0,
      },
      requires_manager_approval: true,
      remaining_quantity: 0,
      recommendations: [],
    };
  }

  const remainingQuantity = unassignedQuantity;

  const pendingByArtisan = new Map();
  const completedByArtisan = new Map();
  for (const asg of allAssignments) {
    const key = String(asg.artisan);
    const pending = Math.max(0, (asg.assignedQuantity || 0) - (asg.completedQuantity || 0));
    if (asg.status !== 'Completed') {
      pendingByArtisan.set(key, (pendingByArtisan.get(key) || 0) + pending);
    }
    completedByArtisan.set(key, (completedByArtisan.get(key) || 0) + (asg.completedQuantity || 0));
  }

  const latestAttendanceByArtisan = new Map();
  for (const rec of recentAttendance) {
    const key = String(rec.artisan);
    if (!latestAttendanceByArtisan.has(key)) {
      latestAttendanceByArtisan.set(key, rec.status);
    }
  }

  const aiResult = await callPythonAiService('/recommendations/artisans', {
    product_name: production.product?.name || '',
    product_category: production.product?.category || '',
    product_description: production.product?.description || '',
    remaining_quantity: remainingQuantity,
    artisans: artisans.map((a) => {
      const id = String(a._id);
      return {
        id,
        name: a.name,
        skills: a.skills || [],
        payment_type: a.paymentType,
        is_active: a.isActive,
        current_pending_units: pendingByArtisan.get(id) || 0,
        historical_completed_units: completedByArtisan.get(id) || 0,
        recent_attendance_status: latestAttendanceByArtisan.get(id) || null,
      };
    }),
  });

  return {
    production: {
      id: production._id,
      planNumber: production.planNumber,
      productName: production.product?.name || '',
      plannedQuantity: production.plannedQuantity,
      unassignedQuantity: Math.max(0, production.plannedQuantity - currentPlanAssigned),
    },
    ...aiResult,
  };
}

function detectIntents(question = '') {
  const q = question.toLowerCase();
  const intents = [];

  if (/low|stock|material|shortage|reorder|inventory|cotton|thread|coconut|bamboo|wax|resin/.test(q)) {
    intents.push('low_stock');
  }
  if (/delay|late|overdue|order|deliver/.test(q)) {
    intents.push('delayed_orders');
  }
  if (/production|plan|incomplete|progress|pending work|manufactur|batch/.test(q)) {
    intents.push('incomplete_production');
  }
  if (/payment|wage|pay|due|pending.*pay|salary|earn/.test(q)) {
    intents.push('pending_payments');
  }
  if (/artisan|worker|top|highest|best|perform/.test(q)) {
    intents.push('top_artisans');
  }
  if (/attendance|present|absent|leave|half-day/.test(q)) {
    intents.push('attendance_summary');
  }
  if (/quality|defect|reject|rework|inspect|pass/.test(q)) {
    intents.push('quality_summary');
  }
  if (/purchase|po\b|supplier|procure|vendor/.test(q)) {
    intents.push('procurement_summary');
  }
  if (/product|catalog|sku|finished|price/.test(q)) {
    intents.push('product_catalog');
  }
  if (/customer|buyer|client/.test(q)) {
    intents.push('customer_summary');
  }
  if (/sale|revenue|month|income|earning/.test(q)) {
    intents.push('monthly_sales');
  }

  if (intents.length === 0) {
    intents.push('general_overview');
  }
  return intents;
}

async function gatherAuthorizedErpContext(intents, user) {
  if (user.role === 'Artisan') {
    const profile = await Artisan.findOne({ user: user._id }).lean();
    if (!profile) {
      return {
        scope: 'Artisan (personal only)',
        note: 'No artisan profile is linked to this user account yet.',
      };
    }

    const [assignments, payments, attendance] = await Promise.all([
      WorkAssignment.find({ artisan: profile._id })
        .populate({ path: 'production', select: 'planNumber status product', populate: { path: 'product', select: 'name unit' } })
        .lean(),
      Payment.find({ artisan: profile._id }).sort({ createdAt: -1 }).limit(10).lean(),
      Attendance.find({ artisan: profile._id }).sort({ date: -1 }).limit(15).lean(),
    ]);

    return {
      scope: 'Artisan (personal records only)',
      artisan: { name: profile.name, paymentType: profile.paymentType },
      workAssignments: assignments.map((a) => ({
        planNumber: a.production?.planNumber,
        product: a.production?.product?.name,
        assignedQuantity: a.assignedQuantity,
        completedQuantity: a.completedQuantity,
        status: a.status,
      })),
      pendingPaymentAmount: payments
        .filter((p) => p.paymentStatus === 'Pending')
        .reduce((s, p) => s + p.amount, 0),
      paidPaymentAmount: payments
        .filter((p) => p.paymentStatus === 'Paid')
        .reduce((s, p) => s + p.amount, 0),
      recentAttendanceCount: attendance.length,
    };
  }

  const context = { scope: `${user.role} cluster operational data` };
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  if (intents.includes('low_stock') || intents.includes('general_overview')) {
    const lowStock = await RawMaterial.find({
      $expr: { $lte: ['$availableStock', '$minimumStock'] },
    })
      .select('name unit availableStock minimumStock')
      .lean();
    context.lowStockMaterials = lowStock;
  }

  if (intents.includes('delayed_orders') || intents.includes('general_overview')) {
    const delayed = await Order.find({
      expectedDeliveryDate: { $lt: now },
      status: { $nin: ['Completed', 'Delivered', 'Cancelled'] },
    })
      .populate('customer', 'name')
      .select('orderNumber expectedDeliveryDate status totalAmount customer')
      .lean();
    context.delayedOrders = delayed.map((o) => ({
      orderNumber: o.orderNumber,
      customer: o.customer?.name,
      expectedDeliveryDate: o.expectedDeliveryDate?.toISOString().slice(0, 10),
      status: o.status,
      totalAmount: o.totalAmount,
    }));
  }

  if (intents.includes('incomplete_production') || intents.includes('general_overview')) {
    const incomplete = await Production.find({ status: { $nin: ['Completed', 'Cancelled'] } })
      .populate('product', 'name unit')
      .populate('order', 'orderNumber')
      .select('planNumber plannedQuantity completedQuantity status expectedEndDate product order')
      .lean();
    context.incompleteProductions = incomplete.map((p) => ({
      planNumber: p.planNumber,
      product: p.product?.name,
      orderNumber: p.order?.orderNumber,
      completedQuantity: p.completedQuantity,
      plannedQuantity: p.plannedQuantity,
      status: p.status,
      expectedEndDate: p.expectedEndDate?.toISOString().slice(0, 10),
    }));
  }

  if (intents.includes('pending_payments') || intents.includes('general_overview')) {
    const pendingPays = await Payment.find({ paymentStatus: 'Pending' })
      .populate('artisan', 'name')
      .select('paymentNumber amount artisan paymentType')
      .lean();
    context.pendingPayments = {
      count: pendingPays.length,
      totalPendingAmount: Number(pendingPays.reduce((s, p) => s + p.amount, 0).toFixed(2)),
      items: pendingPays.map((p) => ({
        paymentNumber: p.paymentNumber,
        artisan: p.artisan?.name,
        amount: p.amount,
      })),
    };
  }

  if (intents.includes('top_artisans')) {
    const topArtisans = await WorkAssignment.aggregate([
      {
        $group: {
          _id: '$artisan',
          totalCompleted: { $sum: '$completedQuantity' },
          totalAssigned: { $sum: '$assignedQuantity' },
        },
      },
      { $sort: { totalCompleted: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'artisans',
          localField: '_id',
          foreignField: '_id',
          as: 'artisanInfo',
        },
      },
      {
        $project: {
          name: { $arrayElemAt: ['$artisanInfo.name', 0] },
          totalCompleted: 1,
          totalAssigned: 1,
        },
      },
    ]);
    context.topArtisans = topArtisans;
  }

  if (intents.includes('monthly_sales') || intents.includes('general_overview')) {
    const [monthlyAgg, totalOrdersCount] = await Promise.all([
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' }, orderDate: { $gte: monthStart } } },
        {
          $group: {
            _id: null,
            monthlySalesAmount: { $sum: '$totalAmount' },
            monthlyOrderCount: { $sum: 1 },
          },
        },
      ]),
      Order.countDocuments({ status: { $ne: 'Cancelled' } }),
    ]);
    context.salesSummary = {
      monthlySalesAmount: monthlyAgg[0]?.monthlySalesAmount || 0,
      monthlyOrderCount: monthlyAgg[0]?.monthlyOrderCount || 0,
      totalActiveOrders: totalOrdersCount,
    };
  }

  if (intents.includes('quality_summary')) {
    const qcAgg = await QualityCheck.aggregate([
      {
        $group: {
          _id: null,
          totalInspected: {
            $sum: { $cond: [{ $ne: ['$inspectionType', 'Rework'] }, '$inspectedQuantity', 0] },
          },
          totalAccepted: { $sum: '$acceptedQuantity' },
          totalRejected: { $sum: '$rejectedQuantity' },
          pendingRework: {
            $sum: {
              $cond: [
                { $in: ['$reworkStatus', ['Pending Rework', 'In Rework']] },
                { $max: [0, { $subtract: ['$reworkQuantity', { $ifNull: ['$reworkInspectedQuantity', 0] }] }] },
                0,
              ],
            },
          },
        },
      },
    ]);
    context.qualitySummary = qcAgg[0] || {
      totalInspected: 0,
      totalAccepted: 0,
      totalRejected: 0,
      pendingRework: 0,
    };
  }

  if (intents.includes('procurement_summary')) {
    const openPos = await PurchaseOrder.find({ status: { $in: ['Pending', 'Ordered', 'Partially Received'] } })
      .populate('supplier', 'name')
      .select('poNumber status totalAmount supplier')
      .lean();
    context.procurementSummary = {
      openCount: openPos.length,
      items: openPos.slice(0, 5).map((po) => ({
        poNumber: po.poNumber,
        supplier: po.supplier?.name,
        status: po.status,
        totalAmount: po.totalAmount,
      })),
    };
  }

  if (intents.includes('product_catalog') || intents.includes('monthly_sales') || intents.includes('general_overview')) {
    const [activeProducts, lowFinished, topOrderedProducts] = await Promise.all([
      Product.countDocuments({ isActive: true }),
      Product.find({ isActive: true }).sort({ finishedStock: 1 }).limit(3).select('name finishedStock unit').lean(),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.productName',
            totalOrderedQuantity: { $sum: '$items.quantity' },
            totalRevenue: { $sum: '$items.subtotal' },
            orderCount: { $sum: 1 },
          },
        },
        { $sort: { totalOrderedQuantity: -1, totalRevenue: -1 } },
        { $limit: 10 },
        {
          $project: {
            _id: 0,
            productName: '$_id',
            totalOrderedQuantity: 1,
            totalRevenue: { $round: ['$totalRevenue', 2] },
            orderCount: 1,
          },
        },
      ]),
    ]);
    context.productSummary = { activeProducts, lowestFinishedStock: lowFinished, topOrderedProducts };
  }

  if (intents.includes('customer_summary')) {
    const totalCustomers = await Customer.countDocuments();
    context.customerSummary = { totalCustomers };
  }

  if (intents.includes('attendance_summary')) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayDate = new Date(`${todayIso}T00:00:00.000Z`);
    const todayLogs = await Attendance.find({ date: todayDate }).select('status').lean();
    context.attendanceSummary = {
      date: todayIso,
      loggedCount: todayLogs.length,
      presentCount: todayLogs.filter((r) => r.status === 'Present').length,
      halfDayCount: todayLogs.filter((r) => r.status === 'Half-day').length,
    };
  }

  return context;
}

function formatDeterministicFallback(context, language = 'en') {
  const lines = [];
  const tamil = language === 'ta';

  if (context.scope?.startsWith('Artisan')) {
    lines.push(
      tamil
        ? `${context.artisan?.name || 'கைவினைஞர்'} அவர்களுக்கான தனிப்பட்ட சுருக்கம்:`
        : `Personal summary for ${context.artisan?.name || 'Artisan'}:`
    );
    lines.push(
      tamil
        ? `- ஒதுக்கப்பட்ட பணிகள்: ${(context.workAssignments || []).length}`
        : `- Assigned jobs: ${(context.workAssignments || []).length}`
    );
    lines.push(
      tamil
        ? `- நிலுவை ஊதியம்: ₹${context.pendingPaymentAmount || 0}`
        : `- Pending wages: ₹${context.pendingPaymentAmount || 0}`
    );
    lines.push(
      tamil
        ? `- செலுத்திய ஊதியம்: ₹${context.paidPaymentAmount || 0}`
        : `- Paid wages: ₹${context.paidPaymentAmount || 0}`
    );
    return lines.join('\n');
  }

  if (context.lowStockMaterials) {
    lines.push(
      context.lowStockMaterials.length === 0
        ? tamil
          ? 'குறைந்த இருப்புள்ள மூலப்பொருட்கள்: தற்போது எதுவும் இல்லை.'
          : 'Low-stock materials: None right now.'
        : `${tamil ? 'குறைந்த இருப்புள்ள மூலப்பொருட்கள்' : 'Low-stock materials'} (${context.lowStockMaterials.length}): ${context.lowStockMaterials
            .map((m) => `${m.name} (${m.availableStock}/${m.minimumStock} ${m.unit})`)
            .join(', ')}.`
    );
  }
  if (context.delayedOrders) {
    lines.push(
      context.delayedOrders.length === 0
        ? tamil
          ? 'தாமதமான ஆர்டர்கள்: எதுவும் இல்லை.'
          : 'Delayed orders: None.'
        : `${tamil ? 'தாமதமான ஆர்டர்கள்' : 'Delayed orders'} (${context.delayedOrders.length}): ${context.delayedOrders
            .map((o) => `${o.orderNumber} (${o.customer}, due ${o.expectedDeliveryDate})`)
            .join(', ')}.`
    );
  }
  if (context.incompleteProductions) {
    lines.push(
      context.incompleteProductions.length === 0
        ? tamil
          ? 'முடிக்கப்படாத உற்பத்தித் திட்டங்கள்: எதுவும் இல்லை.'
          : 'Incomplete production plans: None.'
        : `${tamil ? 'முடிக்கப்படாத உற்பத்தித் திட்டங்கள்' : 'Incomplete production plans'} (${context.incompleteProductions.length}): ${context.incompleteProductions
            .map((p) => `${p.planNumber} — ${p.product} (${p.completedQuantity}/${p.plannedQuantity}, ${p.status})`)
            .join('; ')}.`
    );
  }
  if (context.pendingPayments) {
    lines.push(
      `${tamil ? 'நிலுவையிலுள்ள கைவினைஞர் கொடுப்பனவுகள்' : 'Pending artisan payments'}: ${context.pendingPayments.count} ${tamil ? 'பதிவுகள்; மொத்தம்' : 'record(s) totaling'} ₹${context.pendingPayments.totalPendingAmount}.`
    );
  }
  if (context.topArtisans) {
    lines.push(
      context.topArtisans.length === 0
        ? tamil
          ? 'சிறந்த கைவினைஞர்கள்: முடிக்கப்பட்ட உற்பத்தி இன்னும் பதிவாகவில்லை.'
          : 'Top artisans: No completed production recorded yet.'
        : `${tamil ? 'முடிக்கப்பட்ட அலகுகளின் அடிப்படையில் சிறந்த கைவினைஞர்கள்' : 'Top artisans by completed units'}: ${context.topArtisans
            .map((a) => `${a.name} (${a.totalCompleted} units)`)
            .join(', ')}.`
    );
  }
  if (context.salesSummary) {
    lines.push(
      `${tamil ? 'இந்த மாத விற்பனை' : 'Current month sales'}: ₹${context.salesSummary.monthlySalesAmount} ${tamil ? 'மொத்த ஆர்டர்கள்' : 'across'} ${context.salesSummary.monthlyOrderCount} ${tamil ? 'ஆர்டர்கள்' : 'order(s)'}.`
    );
  }
  if (context.qualitySummary) {
    const q = context.qualitySummary;
    lines.push(
      tamil
        ? `தரப் பரிசோதனை: ${q.totalInspected} பரிசோதிக்கப்பட்டது, ${q.totalAccepted} ஏற்கப்பட்டது, ${q.totalRejected} நிராகரிக்கப்பட்டது (${q.pendingRework} மறுவேலை நிலுவையில்).`
        : `Quality checks: ${q.totalInspected} inspected, ${q.totalAccepted} accepted, ${q.totalRejected} rejected (${q.pendingRework} pending rework).`
    );
  }
  if (context.procurementSummary) {
    lines.push(
      tamil
        ? `திறந்த கொள்முதல் ஆர்டர்கள்: ${context.procurementSummary.openCount}.`
        : `Open purchase orders: ${context.procurementSummary.openCount}${
            context.procurementSummary.items.length
              ? ` (${context.procurementSummary.items.map((p) => `${p.poNumber} - ${p.status}`).join(', ')})`
              : ''
          }.`
    );
  }
  if (context.productSummary) {
    lines.push(
      tamil
        ? `செயலில் உள்ள தயாரிப்புகள்: ${context.productSummary.activeProducts}.`
        : `Active products in catalog: ${context.productSummary.activeProducts}.`
    );
  }
  if (context.customerSummary) {
    lines.push(
      tamil
        ? `மொத்த வாடிக்கையாளர்கள்: ${context.customerSummary.totalCustomers}.`
        : `Total registered customers: ${context.customerSummary.totalCustomers}.`
    );
  }
  if (context.attendanceSummary) {
    const a = context.attendanceSummary;
    lines.push(
      tamil
        ? `இன்றைய வருகை (${a.date}): ${a.presentCount} வருகை, ${a.halfDayCount} அரை நாள் (மொத்தம் ${a.loggedCount} பதிவுகள்).`
        : `Today's attendance (${a.date}): ${a.presentCount} Present, ${a.halfDayCount} Half-day (${a.loggedCount} logged).`
    );
  }

  return lines.join('\n');
}

function compactHistory(history = []) {
  if (!Array.isArray(history) || history.length === 0) return [];
  return history
    .slice(-MAX_HISTORY_TURNS)
    .filter((entry) => entry && typeof entry.text === 'string' && entry.text.trim())
    .map((entry) => ({
      role: entry.role === 'assistant' ? 'assistant' : 'user',
      text: entry.text.trim().slice(0, MAX_HISTORY_CHARS),
    }));
}

function parseRetryAfterSeconds(response) {
  const raw = response?.headers?.get?.('retry-after');
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.min(300, Math.max(15, parsed));
  }
  return 60;
}

export async function askGeminiErpAssistant({ question, user, language = 'en', history = [] }) {
  const normalizedQuestion = question.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 500);
  const trimmedHistory = compactHistory(history);
  const historyKey = trimmedHistory.map((h) => `${h.role}:${h.text}`).join('|');
  const userScope = user.role === 'Artisan' ? String(user._id) : 'cluster';
  const cacheKey = `${user.role}:${userScope}:${language}:${normalizedQuestion}:${historyKey}`;

  const cached = chatCache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const intents = detectIntents(question);
  const authorizedData = await gatherAuthorizedErpContext(intents, user);

  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiApiKey) {
    return {
      answer: formatDeterministicFallback(authorizedData, language),
      intents,
      source: 'erp-data-fallback',
      note:
        language === 'ta'
          ? 'GEMINI_API_KEY அமைக்கப்படவில்லை. சரிபார்க்கப்பட்ட ERP சுருக்கம் காட்டப்படுகிறது.'
          : 'GEMINI_API_KEY is not set in backend/.env. Showing direct verified ERP summary.',
      data: authorizedData,
      cached: false,
    };
  }

  if (Date.now() < geminiCooldownUntil) {
    return {
      answer: formatDeterministicFallback(authorizedData, language),
      intents,
      source: 'erp-data-fallback',
      upstreamRateLimited: true,
      note:
        language === 'ta'
          ? 'Gemini AI வரம்பு தற்காலிகமாக எட்டப்பட்டது. நேரடி ERP சுருக்கம் காட்டப்படுகிறது.'
          : 'Gemini AI quota is temporarily busy. Showing direct verified ERP summary without retrying.',
      data: authorizedData,
      cached: false,
    };
  }

  const responseLanguage = language === 'ta' ? 'Tamil (தமிழ்)' : 'English';
  const systemPrompt =
    'You are ArtisanERP Assistant. Answer ONLY using the verified JSON below. ' +
    `Never invent numbers. Respond concisely in ${responseLanguage} using INR (₹).`;

  const historyBlock =
    trimmedHistory.length > 0
      ? `\nRecent Context:\n${trimmedHistory.map((m) => `${m.role}: ${m.text}`).join('\n')}`
      : '';

  try {
    const response = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiApiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${systemPrompt}\nERP Data:${JSON.stringify(authorizedData)}${historyBlock}\nQuestion: ${question.trim().slice(0, 500)}`,
              },
            ],
          },
        ],
        generationConfig: {
          maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS,
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (response.status === 429) {
      const cooldownSec = parseRetryAfterSeconds(response);
      geminiCooldownUntil = Date.now() + cooldownSec * 1000;
      console.warn(`[AI] Gemini API returned 429; cooling down for ${cooldownSec}s.`);
      return {
        answer: formatDeterministicFallback(authorizedData, language),
        intents,
        source: 'erp-data-fallback',
        upstreamRateLimited: true,
        retryAfterSeconds: cooldownSec,
        note:
          language === 'ta'
            ? `Gemini AI வரம்பு எட்டப்பட்டது. ${cooldownSec} வினாடிகளுக்கு நேரடி ERP சுருக்கம் காட்டப்படுகிறது.`
            : `Gemini API rate limit reached. Showing verified ERP summary (cooling down for ${cooldownSec}s).`,
        data: authorizedData,
        cached: false,
      };
    }

    const payload = await response.json().catch(() => null);
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    if (!response.ok || !text) {
      return {
        answer: formatDeterministicFallback(authorizedData, language),
        intents,
        source: 'erp-data-fallback',
        note:
          language === 'ta'
            ? 'Gemini API-ஐ அணுக முடியவில்லை. சரிபார்க்கப்பட்ட ERP சுருக்கம் காட்டப்படுகிறது.'
            : payload?.error?.message ||
              'Gemini API could not be reached. Showing verified ERP summary instead.',
        data: authorizedData,
        cached: false,
      };
    }

    const result = {
      answer: text,
      intents,
      source: GEMINI_MODEL,
      note: null,
      data: authorizedData,
      cached: false,
    };
    chatCache.set(cacheKey, result);
    return result;
  } catch (err) {
    return {
      answer: formatDeterministicFallback(authorizedData, language),
      intents,
      source: 'erp-data-fallback',
      note:
        language === 'ta'
          ? 'Gemini API கோரிக்கை தோல்வியடைந்தது. சரிபார்க்கப்பட்ட ERP சுருக்கம் காட்டப்படுகிறது.'
          : `Gemini API request failed (${err.message}). Showing verified ERP summary instead.`,
      data: authorizedData,
      cached: false,
    };
  }
}

export async function getDailyBriefingFromAi({ user, forceRefresh = false }) {
  const cacheKey = `${user.role}:${user.role === 'Artisan' ? String(user._id) : 'cluster'}`;
  if (!forceRefresh) {
    const cached = briefingCache.get(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }
  }

  const generatedAt = new Date().toISOString();

  if (user.role === 'Artisan') {
    const profile = await Artisan.findOne({ user: user._id }).lean();
    if (!profile) {
      return {
        role: 'Artisan',
        greeting: `Good morning, ${user.name}`,
        summary: 'Your artisan profile is not linked yet. Please contact your cluster manager.',
        items: [],
        source: 'erp-data',
        generatedAt,
      };
    }

    const [assignments, pendingPays] = await Promise.all([
      WorkAssignment.find({ artisan: profile._id, status: { $ne: 'Completed' } })
        .populate({
          path: 'production',
          select: 'planNumber status product',
          populate: { path: 'product', select: 'name' },
        })
        .lean(),
      Payment.find({ artisan: profile._id, paymentStatus: 'Pending' }).select('amount').lean(),
    ]);

    const pendingUnits = assignments.reduce(
      (sum, a) => sum + Math.max(0, (a.assignedQuantity || 0) - (a.completedQuantity || 0)),
      0
    );
    const pendingWages = Number(pendingPays.reduce((s, p) => s + (p.amount || 0), 0).toFixed(2));
    const items = [];

    if (assignments.length > 0) {
      const first = assignments[0];
      items.push({
        id: 'artisan-work',
        severity: 'info',
        title: `${assignments.length} active craft batch(es) (${pendingUnits} units left)`,
        detail: `Next up: ${first.production?.product?.name || first.production?.planNumber || 'Assigned batch'} (${first.completedQuantity}/${first.assignedQuantity} completed).`,
        actionLabel: 'Update My Work',
        actionTo: '/production',
      });
    } else {
      items.push({
        id: 'artisan-idle',
        severity: 'success',
        title: 'All assigned batches completed',
        detail: 'You have no pending craft units right now.',
        actionLabel: 'View Work History',
        actionTo: '/production',
      });
    }

    if (pendingWages > 0) {
      items.push({
        id: 'artisan-wages',
        severity: 'warning',
        title: `₹${pendingWages.toLocaleString('en-IN')} pending wage payout`,
        detail: `${pendingPays.length} payment record(s) awaiting settlement.`,
        actionLabel: 'View Payments',
        actionTo: '/payments',
      });
    }

    const artisanBriefing = {
      role: 'Artisan',
      greeting: `Good morning, ${profile.name}`,
      summary:
        assignments.length > 0
          ? `You have ${pendingUnits} unit(s) remaining across ${assignments.length} active batch(es).`
          : 'You are all caught up on your assigned craft work today.',
      items,
      source: 'erp-data',
      generatedAt,
      cached: false,
    };
    briefingCache.set(cacheKey, artisanBriefing);
    return artisanBriefing;
  }

  const now = new Date();
  const threeDaysFromNow = new Date(now);
  threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);

  const [delayedOrders, dueSoonOrders, lowStockMaterials, attentionPlans, pendingPayments] =
    await Promise.all([
      Order.find({
        expectedDeliveryDate: { $lt: now },
        status: { $nin: ['Completed', 'Delivered', 'Cancelled', 'Shipped'] },
      })
        .populate('customer', 'name')
        .select('orderNumber expectedDeliveryDate customer')
        .limit(5)
        .lean(),
      Order.find({
        expectedDeliveryDate: { $gte: now, $lte: threeDaysFromNow },
        status: { $nin: ['Completed', 'Delivered', 'Cancelled', 'Shipped'] },
      })
        .select('orderNumber expectedDeliveryDate')
        .limit(5)
        .lean(),
      RawMaterial.find({ $expr: { $lte: ['$availableStock', '$minimumStock'] } })
        .sort({ availableStock: 1 })
        .select('name availableStock minimumStock unit')
        .limit(5)
        .lean(),
      Production.find({ status: { $in: ['Materials Pending', 'Quality Check'] } })
        .populate('product', 'name')
        .select('planNumber status product')
        .limit(6)
        .lean(),
      Payment.aggregate([
        { $match: { paymentStatus: 'Pending' } },
        { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$amount' } } },
      ]),
    ]);

  const items = [];

  if (delayedOrders.length > 0) {
    items.push({
      id: 'delayed-orders',
      severity: 'critical',
      title: `${delayedOrders.length} overdue order(s) need attention`,
      detail: `Includes ${delayedOrders
        .slice(0, 2)
        .map((o) => `${o.orderNumber} (${o.customer?.name || 'Customer'})`)
        .join(', ')}.`,
      actionLabel: 'Review Orders',
      actionTo: '/orders',
    });
  } else if (dueSoonOrders.length > 0) {
    items.push({
      id: 'due-soon-orders',
      severity: 'warning',
      title: `${dueSoonOrders.length} order(s) due within 3 days`,
      detail: `Upcoming: ${dueSoonOrders.map((o) => o.orderNumber).join(', ')}.`,
      actionLabel: 'Track Orders',
      actionTo: '/orders',
    });
  }

  if (lowStockMaterials.length > 0) {
    items.push({
      id: 'low-stock',
      severity: 'critical',
      title: `${lowStockMaterials.length} raw material(s) at or below minimum stock`,
      detail: lowStockMaterials
        .slice(0, 3)
        .map((m) => `${m.name} (${m.availableStock}/${m.minimumStock} ${m.unit})`)
        .join(', '),
      actionLabel: 'Create PO',
      actionTo: '/procurement',
    });
  }

  const qcPlans = attentionPlans.filter((p) => p.status === 'Quality Check');
  const matPendingPlans = attentionPlans.filter((p) => p.status === 'Materials Pending');

  if (qcPlans.length > 0) {
    items.push({
      id: 'qc-plans',
      severity: 'info',
      title: `${qcPlans.length} batch(es) waiting for Quality Inspection`,
      detail: qcPlans.map((p) => p.planNumber).join(', '),
      actionLabel: 'Inspect Quality',
      actionTo: '/quality',
    });
  } else if (matPendingPlans.length > 0) {
    items.push({
      id: 'mat-pending-plans',
      severity: 'warning',
      title: `${matPendingPlans.length} production plan(s) waiting on materials`,
      detail: matPendingPlans.map((p) => p.planNumber).join(', '),
      actionLabel: 'View Production',
      actionTo: '/production',
    });
  }

  const pendingPayCount = pendingPayments[0]?.count || 0;
  const pendingPayTotal = Number((pendingPayments[0]?.total || 0).toFixed(2));
  if (pendingPayCount > 0) {
    items.push({
      id: 'pending-payments',
      severity: 'warning',
      title: `₹${pendingPayTotal.toLocaleString('en-IN')} in pending artisan wages`,
      detail: `${pendingPayCount} wage record(s) ready for Admin settlement.`,
      actionLabel: 'Settle Wages',
      actionTo: '/payments',
    });
  }

  if (items.length === 0) {
    items.push({
      id: 'all-clear',
      severity: 'success',
      title: 'All cluster operations are on track',
      detail: 'No overdue orders, material shortages, or pending quality bottlenecks today.',
      actionLabel: 'View Production',
      actionTo: '/production',
    });
  }

  let summary = items.map((i) => i.title).slice(0, 2).join(' • ');
  let source = 'erp-data';

  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiApiKey && Date.now() >= geminiCooldownUntil) {
    try {
      const response = await fetch(GEMINI_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': geminiApiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text:
                    'Summarize these Kottravai ERP alerts in 1-2 short sentences using only these facts:' +
                    JSON.stringify(items.map((i) => ({ title: i.title, detail: i.detail }))),
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: BRIEFING_MAX_OUTPUT_TOKENS,
            temperature: 0.2,
          },
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (response.status === 429) {
        const cooldownSec = parseRetryAfterSeconds(response);
        geminiCooldownUntil = Date.now() + cooldownSec * 1000;
        console.warn(`[AI] Gemini briefing returned 429; cooling down for ${cooldownSec}s.`);
      } else {
        const payload = await response.json().catch(() => null);
        const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (response.ok && text) {
          summary = text;
          source = GEMINI_MODEL;
        }
      }
    } catch {
      // Keep deterministic summary without retrying
    }
  }

  const briefingResult = {
    role: user.role,
    greeting: `Good morning, ${user.name}`,
    summary,
    items: items.slice(0, 4),
    source,
    generatedAt,
    cached: false,
  };
  briefingCache.set(cacheKey, briefingResult);
  return briefingResult;
}
