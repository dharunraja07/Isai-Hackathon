import Artisan from '../models/Artisan.js';
import Attendance from '../models/Attendance.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import Production from '../models/Production.js';
import RawMaterial from '../models/RawMaterial.js';
import StockMovement from '../models/StockMovement.js';
import WorkAssignment from '../models/WorkAssignment.js';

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
      signal: AbortSignal.timeout(10000),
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

  return callPythonAiService('/forecast/inventory', {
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
}

export async function getDemandForecastFromAi(forecastMonths = 3) {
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

  return callPythonAiService('/forecast/demand', {
    orders: orderPoints,
    forecast_months: forecastMonths,
  });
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

  if (/low|stock|material|shortage|reorder|inventory|cotton|thread/.test(q)) {
    intents.push('low_stock');
  }
  if (/delay|late|overdue|order|deliver/.test(q)) {
    intents.push('delayed_orders');
  }
  if (/production|plan|incomplete|progress|pending work|manufactur/.test(q)) {
    intents.push('incomplete_production');
  }
  if (/payment|wage|pay|due|pending.*pay|salary|earn/.test(q)) {
    intents.push('pending_payments');
  }
  if (/artisan|worker|top|highest|best|perform|attendance/.test(q)) {
    intents.push('top_artisans');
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

  return lines.join('\n');
}

export async function askGeminiErpAssistant({ question, user, language = 'en' }) {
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
    };
  }

  const responseLanguage =
    language === 'ta' ? 'Tamil (தமிழ்)' : 'English';
  const systemPrompt =
    'You are ArtisanERP Assistant for a village-level artisan cluster. ' +
    'Answer ONLY using the verified JSON data provided below. ' +
    'Do not invent figures, do not claim database write capability, and clearly state if a figure is 0 or empty. ' +
    `Respond entirely in ${responseLanguage}. ` +
    'Use INR (₹) for currency and keep the response concise and actionable.';

  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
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
                  text: `${systemPrompt}\n\nVerified ERP Data:\n${JSON.stringify(
                    authorizedData,
                    null,
                    2
                  )}\n\nUser Question: ${question}`,
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(12000),
      }
    );

    const payload = await response.json();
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
      };
    }

    return {
      answer: text,
      intents,
      source: 'gemini-2.5-flash',
      note: null,
      data: authorizedData,
    };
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
    };
  }
}
