import Artisan from '../models/Artisan.js';
import Attendance from '../models/Attendance.js';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import Production from '../models/Production.js';
import QualityCheck from '../models/QualityCheck.js';
import RawMaterial from '../models/RawMaterial.js';
import WorkAssignment from '../models/WorkAssignment.js';

export async function getDashboardOverview(req, res, next) {
  try {
    if (req.user.role === 'Artisan') {
      const profile = await Artisan.findOne({ user: req.user._id }).lean();
      if (!profile) {
        return res.status(200).json({
          success: true,
          message: 'Artisan overview retrieved',
          data: {
            role: 'Artisan',
            personal: {
              assignedTasks: 0,
              completedUnits: 0,
              assignedUnits: 0,
              workingDays: 0,
              pendingPaymentsAmount: 0,
              paidPaymentsAmount: 0,
            },
          },
        });
      }

      const [assignments, attendance, payments] = await Promise.all([
        WorkAssignment.find({ artisan: profile._id }).lean(),
        Attendance.find({ artisan: profile._id }).select('status').lean(),
        Payment.find({ artisan: profile._id }).select('amount paymentStatus').lean(),
      ]);

      const assignedUnits = assignments.reduce((s, a) => s + a.assignedQuantity, 0);
      const completedUnits = assignments.reduce((s, a) => s + a.completedQuantity, 0);
      const workingDays = attendance.reduce((d, rec) => {
        if (rec.status === 'Present') return d + 1;
        if (rec.status === 'Half-day') return d + 0.5;
        return d;
      }, 0);
      const pendingPaymentsAmount = payments
        .filter((p) => p.paymentStatus === 'Pending')
        .reduce((s, p) => s + p.amount, 0);
      const paidPaymentsAmount = payments
        .filter((p) => p.paymentStatus === 'Paid')
        .reduce((s, p) => s + p.amount, 0);

      return res.status(200).json({
        success: true,
        message: 'Artisan overview retrieved',
        data: {
          role: 'Artisan',
          artisanName: profile.name,
          personal: {
            assignedTasks: assignments.length,
            assignedUnits,
            completedUnits,
            workingDays,
            pendingPaymentsAmount: Number(pendingPaymentsAmount.toFixed(2)),
            paidPaymentsAmount: Number(paidPaymentsAmount.toFixed(2)),
          },
        },
      });
    }

    const [
      totalOrders,
      pendingOrders,
      completedOrders,
      totalCustomers,
      totalArtisans,
      activeProductionPlans,
      materialAgg,
      paymentAgg,
      revenueAgg,
      prodAgg,
      recentOrders,
      lowStockAlerts,
      recentArtisanActivity,
    ] = await Promise.all([
      Order.countDocuments({ status: { $ne: 'Cancelled' } }),
      Order.countDocuments({
        status: {
          $in: ['Pending', 'Confirmed', 'Processing', 'Material Procurement', 'In Production', 'Quality Check'],
        },
      }),
      Order.countDocuments({ status: { $in: ['Completed', 'Delivered', 'Shipped'] } }),
      Customer.countDocuments(),
      Artisan.countDocuments({ isActive: true }),
      Production.countDocuments({ status: { $nin: ['Completed', 'Cancelled'] } }),
      RawMaterial.aggregate([
        {
          $group: {
            _id: null,
            totalInventoryValue: { $sum: { $multiply: ['$availableStock', '$unitCost'] } },
            totalStockUnits: { $sum: '$availableStock' },
            lowStockMaterials: {
              $sum: { $cond: [{ $lte: ['$availableStock', '$minimumStock'] }, 1, 0] },
            },
          },
        },
      ]),
      Payment.aggregate([
        {
          $group: {
            _id: '$paymentStatus',
            totalAmount: { $sum: '$amount' },
          },
        },
      ]),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        { $group: { _id: null, totalRevenue: { $sum: '$totalAmount' } } },
      ]),
      Production.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        {
          $group: {
            _id: null,
            planned: { $sum: '$plannedQuantity' },
            completed: { $sum: '$completedQuantity' },
          },
        },
      ]),
      Order.find()
        .populate('customer', 'name customerType')
        .populate('items.product', 'name image sku')
        .sort({ orderDate: -1, createdAt: -1 })
        .limit(5)
        .lean(),
      RawMaterial.find({ $expr: { $lte: ['$availableStock', '$minimumStock'] } })
        .sort({ availableStock: 1 })
        .limit(5)
        .select('name category unit availableStock minimumStock unitCost')
        .lean(),
      WorkAssignment.find()
        .populate('artisan', 'name photo artisanCode')
        .populate({
          path: 'production',
          select: 'planNumber product',
          populate: { path: 'product', select: 'name image' },
        })
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
    ]);

    let totalPayments = 0;
    let pendingArtisanPayments = 0;
    for (const row of paymentAgg) {
      if (row._id === 'Paid') totalPayments = row.totalAmount;
      if (row._id === 'Pending') pendingArtisanPayments = row.totalAmount;
    }

    const totalPlanned = prodAgg[0]?.planned || 0;
    const totalCompletedProd = prodAgg[0]?.completed || 0;
    const productionProgressPct =
      totalPlanned > 0 ? Math.min(100, Math.round((totalCompletedProd / totalPlanned) * 100)) : 0;

    return res.status(200).json({
      success: true,
      message: 'Dashboard overview retrieved successfully',
      data: {
        role: req.user.role,
        overview: {
          totalOrders,
          pendingOrders,
          completedOrders,
          totalRevenue: Number((revenueAgg[0]?.totalRevenue || 0).toFixed(2)),
          totalCustomers,
          totalArtisans,
          activeProductionPlans,
          productionProgressPct,
          rawMaterialStock: Number((materialAgg[0]?.totalStockUnits || 0).toFixed(2)),
          totalInventoryValue: Number((materialAgg[0]?.totalInventoryValue || 0).toFixed(2)),
          lowStockMaterials: materialAgg[0]?.lowStockMaterials || 0,
          totalPayments: Number(totalPayments.toFixed(2)),
          pendingArtisanPayments: Number(pendingArtisanPayments.toFixed(2)),
        },
        recentOrders,
        lowStockAlerts,
        recentArtisanActivity,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getSalesAnalytics(req, res, next) {
  try {
    const [monthlySales, statusBreakdown] = await Promise.all([
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        {
          $group: {
            _id: {
              year: { $year: '$orderDate' },
              month: { $month: '$orderDate' },
            },
            totalSales: { $sum: '$totalAmount' },
            orderCount: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': -1, '_id.month': -1 } },
        { $limit: 12 },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
      Order.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            amount: { $sum: '$totalAmount' },
          },
        },
        { $sort: { count: -1 } },
      ]),
    ]);

    const formattedMonthly = monthlySales.map((row) => ({
      month: `${row._id.year}-${String(row._id.month).padStart(2, '0')}`,
      totalSales: Number(row.totalSales.toFixed(2)),
      orderCount: row.orderCount,
    }));

    const formattedStatus = statusBreakdown.map((row) => ({
      status: row._id,
      count: row.count,
      amount: Number(row.amount.toFixed(2)),
    }));

    return res.status(200).json({
      success: true,
      message: 'Sales analytics retrieved successfully',
      data: {
        monthlySales: formattedMonthly,
        orderStatusBreakdown: formattedStatus,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProductionAnalytics(req, res, next) {
  try {
    const [productions, artisanProductivity, inventoryStock, qualitySummary] = await Promise.all([
      Production.find()
        .populate('product', 'name')
        .sort({ createdAt: -1 })
        .limit(8)
        .select('planNumber plannedQuantity completedQuantity status product')
        .lean(),
      WorkAssignment.aggregate([
        {
          $group: {
            _id: '$artisan',
            assignedQuantity: { $sum: '$assignedQuantity' },
            completedQuantity: { $sum: '$completedQuantity' },
          },
        },
        { $sort: { completedQuantity: -1 } },
        { $limit: 8 },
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
            assignedQuantity: 1,
            completedQuantity: 1,
          },
        },
      ]),
      RawMaterial.find()
        .sort({ availableStock: 1 })
        .limit(8)
        .select('name availableStock minimumStock unit')
        .lean(),
      QualityCheck.aggregate([
        {
          $group: {
            _id: null,
            accepted: { $sum: '$acceptedQuantity' },
            rejected: { $sum: '$rejectedQuantity' },
            inspected: {
              $sum: {
                $cond: [{ $ne: ['$inspectionType', 'Rework'] }, '$inspectedQuantity', 0],
              },
            },
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Production analytics retrieved successfully',
      data: {
        productionProgress: productions.map((p) => ({
          planNumber: p.planNumber,
          productName: p.product?.name || '',
          plannedQuantity: p.plannedQuantity,
          completedQuantity: p.completedQuantity,
          status: p.status,
        })),
        artisanProductivity: artisanProductivity.map((a) => ({
          name: a.name || 'Artisan',
          assignedQuantity: a.assignedQuantity,
          completedQuantity: a.completedQuantity,
        })),
        inventoryStock: inventoryStock.map((m) => ({
          name: m.name,
          availableStock: m.availableStock,
          minimumStock: m.minimumStock,
          unit: m.unit,
        })),
        qualitySummary: qualitySummary[0] || {
          accepted: 0,
          rejected: 0,
          inspected: 0,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}
