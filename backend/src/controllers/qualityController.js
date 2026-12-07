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
            totalInspected: {
              $sum: {
                $cond: [{ $ne: ['$inspectionType', 'Rework'] }, '$inspectedQuantity', 0],
              },
            },
            totalAccepted: { $sum: '$acceptedQuantity' },
            totalRejected: { $sum: '$rejectedQuantity' },
            pendingRework: {
              $sum: {
                $cond: [
                  { $in: ['$reworkStatus', ['Pending Rework', 'In Rework']] },
                  {
                    $max: [
                      0,
                      { $subtract: ['$reworkQuantity', { $ifNull: ['$reworkInspectedQuantity', 0] }] },
                    ],
                  },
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
    const totalEvaluated = summary.totalAccepted + summary.totalRejected;
    const overallDefectPercentage =
      totalEvaluated > 0
        ? Number(((summary.totalRejected / totalEvaluated) * 100).toFixed(2))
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
      inspectionType,
      parentQualityCheck,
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

      if (productionDoc.status !== 'Quality Check') {
        const error = new Error(
          `Quality inspection can only be recorded when the production plan is in 'Quality Check' stage (current status: '${productionDoc.status}').`
        );
        error.statusCode = 400;
        throw error;
      }

      // Guard against accidental duplicate submissions within 10 seconds
      const tenSecondsAgo = new Date(Date.now() - 10000);
      const recentDuplicate = await QualityCheck.findOne({
        production: productionDoc._id,
        inspectionType,
        inspectedQuantity,
        acceptedQuantity,
        rejectedQuantity,
        inspectedBy: req.user._id,
        createdAt: { $gte: tenSecondsAgo },
      }).session(session);

      if (recentDuplicate) {
        const error = new Error(
          'Duplicate quality inspection submission detected. Please wait or review existing inspections.'
        );
        error.statusCode = 409;
        throw error;
      }

      let parentCheckDoc = null;
      if (inspectionType === 'Initial') {
        const priorInitialChecks = await QualityCheck.find({
          production: productionDoc._id,
          inspectionType: { $ne: 'Rework' },
        })
          .select('inspectedQuantity')
          .session(session);

        const alreadyInspected = priorInitialChecks.reduce((s, c) => s + c.inspectedQuantity, 0);
        const remainingUninspected = Math.max(
          0,
          productionDoc.completedQuantity - alreadyInspected
        );

        if (inspectedQuantity > remainingUninspected) {
          const error = new Error(
            `Cannot inspect ${inspectedQuantity} unit(s). Only ${remainingUninspected} of ${productionDoc.completedQuantity} completed units remain uninspected for ${productionDoc.planNumber}.`
          );
          error.statusCode = 400;
          throw error;
        }
      } else {
        // Rework inspection validates against a specific parent check's open rework balance
        parentCheckDoc = await QualityCheck.findById(parentQualityCheck).session(session);
        if (!parentCheckDoc || String(parentCheckDoc.production) !== String(productionDoc._id)) {
          const error = new Error('Referenced rework inspection record not found for this production plan.');
          error.statusCode = 404;
          throw error;
        }
        if (parentCheckDoc.reworkQuantity <= 0 || parentCheckDoc.reworkStatus === 'Rework Completed') {
          const error = new Error('This quality record has no pending rework units to inspect.');
          error.statusCode = 400;
          throw error;
        }
        const remainingRework = Math.max(
          0,
          parentCheckDoc.reworkQuantity - (parentCheckDoc.reworkInspectedQuantity || 0)
        );
        if (inspectedQuantity > remainingRework) {
          const error = new Error(
            `Cannot inspect ${inspectedQuantity} reworked unit(s). Only ${remainingRework} unit(s) remain pending rework inspection.`
          );
          error.statusCode = 400;
          throw error;
        }
      }

      const defectPercentage = Number(((rejectedQuantity / inspectedQuantity) * 100).toFixed(2));
      const reworkStatus = rejectedQuantity > 0 && reworkQuantity > 0 ? 'Pending Rework' : 'None';

      const [created] = await QualityCheck.create(
        [
          {
            production: productionDoc._id,
            inspectionType,
            parentQualityCheck: parentCheckDoc ? parentCheckDoc._id : null,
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

      if (parentCheckDoc) {
        parentCheckDoc.reworkInspectedQuantity =
          (parentCheckDoc.reworkInspectedQuantity || 0) + inspectedQuantity;
        parentCheckDoc.reworkStatus =
          parentCheckDoc.reworkInspectedQuantity >= parentCheckDoc.reworkQuantity
            ? 'Rework Completed'
            : 'In Rework';
        await parentCheckDoc.save(session ? { session } : {});
      }

      if (acceptedQuantity > 0) {
        await Product.findByIdAndUpdate(
          productionDoc.product,
          { $inc: { finishedStock: acceptedQuantity } },
          { session }
        );
      }

      const allChecks = await QualityCheck.find({ production: productionDoc._id })
        .select('inspectionType inspectedQuantity acceptedQuantity reworkQuantity reworkInspectedQuantity reworkStatus')
        .session(session);
      const totalInitialInspected = allChecks
        .filter((c) => c.inspectionType !== 'Rework')
        .reduce((sum, c) => sum + c.inspectedQuantity, 0);
      const totalAcceptedForPlan = allChecks.reduce((sum, c) => sum + c.acceptedQuantity, 0);
      const openReworkRemaining = allChecks.reduce((sum, c) => {
        if (['Pending Rework', 'In Rework'].includes(c.reworkStatus)) {
          return sum + Math.max(0, c.reworkQuantity - (c.reworkInspectedQuantity || 0));
        }
        return sum;
      }, 0);

      if (
        totalInitialInspected >= productionDoc.plannedQuantity &&
        openReworkRemaining === 0 &&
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

        const orderPlans = await Production.find({
          order: productionDoc.order,
          status: { $ne: 'Cancelled' },
        })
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
        select: 'planNumber plannedQuantity completedQuantity status product order',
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

    const existingCheck = await QualityCheck.findById(req.params.id);
    if (!existingCheck) {
      return res.status(404).json({
        success: false,
        message: 'Quality inspection record not found.',
        data: null,
      });
    }

    if (
      reworkStatus === 'Rework Completed' &&
      (existingCheck.reworkInspectedQuantity || 0) < existingCheck.reworkQuantity
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Reworked products must pass a Rework Quality Inspection before marking Rework Completed.',
        data: null,
      });
    }

    existingCheck.reworkStatus = reworkStatus;
    if (typeof remarks === 'string' && remarks.trim()) {
      existingCheck.remarks = remarks.trim();
    }
    await existingCheck.save();

    return res.status(200).json({
      success: true,
      message: 'Rework status updated successfully',
      data: { qualityCheck: existingCheck },
    });
  } catch (error) {
    next(error);
  }
}
