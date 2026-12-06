import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Production from '../models/Production.js';
import QualityCheck, { REWORK_STATUSES } from '../models/QualityCheck.js';
import {
  buildPaginationMeta,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { runWithTransaction } from '../utils/transactionHelper.js';
import { validateQualityInput } from '../validators/workforceValidator.js';

export async function getQualityChecks(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.production && isValidObjectId(req.query.production)) {
      filter.production = req.query.production;
    }

    if (req.query.reworkStatus) {
      filter.reworkStatus = req.query.reworkStatus;
    }

    const [checks, total, stats] = await Promise.all([
      QualityCheck.find(filter)
        .populate({
          path: 'production',
          select: 'planNumber plannedQuantity completedQuantity status product order',
          populate: [
            { path: 'product', select: 'name unit image sku' },
            { path: 'order', select: 'orderNumber' },
          ],
        })
        .populate('inspectedBy', 'name role')
        .sort({ inspectionDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      QualityCheck.countDocuments(filter),
      QualityCheck.aggregate([
        {
          $group: {
            _id: null,
            totalInspected: { $sum: '$inspectedQuantity' },
            totalAccepted: { $sum: '$acceptedQuantity' },
            totalRejected: { $sum: '$rejectedQuantity' },
            pendingRework: {
              $sum: {
                $cond: [
                  { $in: ['$reworkStatus', ['Pending Rework', 'In Rework']] },
                  '$reworkQuantity',
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);

    const summary = stats[0] || {
      totalInspected: 0,
      totalAccepted: 0,
      totalRejected: 0,
      pendingRework: 0,
    };
    const overallDefectPercentage =
      summary.totalInspected > 0
        ? Number(((summary.totalRejected / summary.totalInspected) * 100).toFixed(2))
        : 0;

    return res.status(200).json({
      success: true,
      message: 'Quality inspections retrieved successfully',
      data: {
        qualityChecks: checks,
        summary: {
          ...summary,
          overallDefectPercentage,
        },
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createQualityCheck(req, res, next) {
  try {
    const validation = validateQualityInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const {
      production,
      inspectedQuantity,
      acceptedQuantity,
      rejectedQuantity,
      reworkQuantity,
      defects,
      images,
      remarks,
      inspectionDate,
    } = validation.data;

    const qualityCheck = await runWithTransaction(async (session) => {
      const productionDoc = await Production.findById(production).session(session);
      if (!productionDoc) {
        const error = new Error('Production plan not found.');
        error.statusCode = 404;
        throw error;
      }

      const defectPercentage = Number(((rejectedQuantity / inspectedQuantity) * 100).toFixed(2));
      const reworkStatus = rejectedQuantity > 0 && reworkQuantity > 0 ? 'Pending Rework' : 'None';

      const [created] = await QualityCheck.create(
        [
          {
            production: productionDoc._id,
            inspectedQuantity,
            acceptedQuantity,
            rejectedQuantity,
            reworkQuantity,
            reworkStatus,
            defectPercentage,
            defects,
            images,
            remarks,
            inspectedBy: req.user._id,
            inspectionDate,
          },
        ],
        session ? { session } : {}
      );

      if (acceptedQuantity > 0) {
        await Product.findByIdAndUpdate(
          productionDoc.product,
          { $inc: { finishedStock: acceptedQuantity } },
          { session }
        );
      }

      const allChecks = await QualityCheck.find({ production: productionDoc._id })
        .select('acceptedQuantity')
        .session(session);
      const totalAcceptedForPlan = allChecks.reduce((sum, c) => sum + c.acceptedQuantity, 0);

      if (
        totalAcceptedForPlan >= productionDoc.plannedQuantity &&
        productionDoc.status !== 'Completed'
      ) {
        productionDoc.status = 'Completed';
        productionDoc.history.push({
          status: 'Completed',
          note: `Quality inspection passed (${totalAcceptedForPlan} accepted units).`,
          updatedBy: req.user._id,
          updatedAt: new Date(),
        });
        await productionDoc.save(session ? { session } : {});

        const orderPlans = await Production.find({ order: productionDoc.order })
          .select('status')
          .session(session);
        const allOrderPlansDone =
          orderPlans.length > 0 && orderPlans.every((p) => p.status === 'Completed');

        if (allOrderPlansDone) {
          await Order.findOneAndUpdate(
            {
              _id: productionDoc.order,
              status: { $nin: ['Delivered', 'Cancelled'] },
            },
            { $set: { status: 'Completed' } },
            { session }
          );
        }
      }

      return created;
    });

    await qualityCheck.populate([
      {
        path: 'production',
        select: 'planNumber plannedQuantity status product order',
        populate: [
          { path: 'product', select: 'name unit finishedStock' },
          { path: 'order', select: 'orderNumber status' },
        ],
      },
      { path: 'inspectedBy', select: 'name role' },
    ]);

    return res.status(201).json({
      success: true,
      message: 'Quality inspection recorded successfully',
      data: { qualityCheck },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateReworkStatus(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quality check ID.',
        data: null,
      });
    }

    const { reworkStatus, remarks } = req.body || {};
    if (!REWORK_STATUSES.includes(reworkStatus)) {
      return res.status(400).json({
        success: false,
        message: `Rework status must be one of: ${REWORK_STATUSES.join(', ')}.`,
        data: null,
      });
    }

    const update = { reworkStatus };
    if (typeof remarks === 'string' && remarks.trim()) {
      update.remarks = remarks.trim();
    }

    const qualityCheck = await QualityCheck.findByIdAndUpdate(req.params.id, update, {
      new: true,
      runValidators: true,
    });

    if (!qualityCheck) {
      return res.status(404).json({
        success: false,
        message: 'Quality inspection record not found.',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Rework status updated successfully',
      data: { qualityCheck },
    });
  } catch (error) {
    next(error);
  }
}
