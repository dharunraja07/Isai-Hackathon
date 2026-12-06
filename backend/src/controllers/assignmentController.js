import Artisan from '../models/Artisan.js';
import Production from '../models/Production.js';
import WorkAssignment from '../models/WorkAssignment.js';
import {
  buildPaginationMeta,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { validateAssignmentInput } from '../validators/productionValidator.js';

export async function getAssignments(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === 'Artisan') {
      const artisanProfile = await Artisan.findOne({ user: req.user._id });
      if (!artisanProfile) {
        return res.status(200).json({
          success: true,
          message: 'No artisan profile linked to your account yet.',
          data: {
            assignments: [],
            pagination: buildPaginationMeta(0, page, limit),
          },
        });
      }
      filter.artisan = artisanProfile._id;
    } else if (req.query.artisan && isValidObjectId(req.query.artisan)) {
      filter.artisan = req.query.artisan;
    }

    if (req.query.production && isValidObjectId(req.query.production)) {
      filter.production = req.query.production;
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const [assignments, total] = await Promise.all([
      WorkAssignment.find(filter)
        .populate({
          path: 'production',
          select: 'planNumber plannedQuantity completedQuantity status expectedEndDate product order',
          populate: [
            { path: 'product', select: 'name unit image sku' },
            { path: 'order', select: 'orderNumber' },
          ],
        })
        .populate('artisan', 'name phone skills paymentType photo artisanCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      WorkAssignment.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Work assignments retrieved successfully',
      data: {
        assignments,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createAssignment(req, res, next) {
  try {
    const validation = validateAssignmentInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { production, artisan, assignedQuantity, ratePerUnit, notes } = validation.data;

    const [productionDoc, artisanDoc] = await Promise.all([
      Production.findById(production),
      Artisan.findById(artisan),
    ]);

    if (!productionDoc) {
      return res.status(404).json({
        success: false,
        message: 'Production plan not found.',
        data: null,
      });
    }

    if (['Cancelled', 'Completed', 'Quality Check'].includes(productionDoc.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot assign artisans to a production plan in '${productionDoc.status}' status.`,
        data: null,
      });
    }

    if (!artisanDoc || !artisanDoc.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Active artisan not found.',
        data: null,
      });
    }

    const existingAssignments = await WorkAssignment.find({
      production: productionDoc._id,
    }).select('assignedQuantity');

    const totalAssigned = existingAssignments.reduce((sum, a) => sum + a.assignedQuantity, 0);
    const remainingCapacity = productionDoc.plannedQuantity - totalAssigned;

    if (assignedQuantity > remainingCapacity) {
      return res.status(400).json({
        success: false,
        message: `Cannot assign ${assignedQuantity} units. Only ${Math.max(
          0,
          remainingCapacity
        )} of ${productionDoc.plannedQuantity} planned units remain unassigned.`,
        data: null,
      });
    }

    const assignment = await WorkAssignment.create({
      production: productionDoc._id,
      artisan: artisanDoc._id,
      assignedQuantity,
      completedQuantity: 0,
      ratePerUnit,
      status: 'Assigned',
      notes,
      assignedBy: req.user._id,
    });

    await assignment.populate([
      {
        path: 'production',
        select: 'planNumber plannedQuantity completedQuantity status product',
        populate: { path: 'product', select: 'name unit' },
      },
      { path: 'artisan', select: 'name phone skills paymentType' },
    ]);

    return res.status(201).json({
      success: true,
      message: 'Work assigned to artisan successfully',
      data: { assignment },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateAssignmentProgress(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid assignment ID.',
        data: null,
      });
    }

    const completedQuantity = Number(req.body?.completedQuantity);
    if (!Number.isFinite(completedQuantity) || completedQuantity < 0) {
      return res.status(400).json({
        success: false,
        message: 'Completed quantity must be a valid non-negative number.',
        data: null,
      });
    }

    const assignment = await WorkAssignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Work assignment not found.',
        data: null,
      });
    }

    if (req.user.role === 'Artisan') {
      const artisanProfile = await Artisan.findOne({ user: req.user._id });
      if (!artisanProfile || String(artisanProfile._id) !== String(assignment.artisan)) {
        return res.status(403).json({
          success: false,
          message: 'You can only update progress for your own work assignments.',
          data: null,
        });
      }
    }

    const roundedCompleted = Math.floor(completedQuantity);
    if (roundedCompleted > assignment.assignedQuantity) {
      return res.status(400).json({
        success: false,
        message: `Completed quantity (${roundedCompleted}) cannot exceed assigned quantity (${assignment.assignedQuantity}).`,
        data: null,
      });
    }

    const parentProduction = await Production.findById(assignment.production);
    if (!parentProduction) {
      return res.status(404).json({
        success: false,
        message: 'Associated production plan not found.',
        data: null,
      });
    }

    if (['Cancelled', 'Completed'].includes(parentProduction.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot log unit progress when production plan is '${parentProduction.status}'.`,
        data: null,
      });
    }

    const otherAssignments = await WorkAssignment.find({
      production: assignment.production,
      _id: { $ne: assignment._id },
    }).select('completedQuantity');
    const otherCompleted = otherAssignments.reduce((sum, a) => sum + a.completedQuantity, 0);
    const totalCompleted = otherCompleted + roundedCompleted;

    if (totalCompleted > parentProduction.plannedQuantity) {
      return res.status(400).json({
        success: false,
        message: `Total completed quantity (${totalCompleted}) cannot exceed planned quantity (${parentProduction.plannedQuantity}).`,
        data: null,
      });
    }

    assignment.completedQuantity = roundedCompleted;
    if (roundedCompleted === 0) {
      assignment.status = 'Assigned';
    } else if (roundedCompleted >= assignment.assignedQuantity) {
      assignment.status = 'Completed';
    } else {
      assignment.status = 'In Progress';
    }

    await assignment.save();

    parentProduction.completedQuantity = totalCompleted;
    await parentProduction.save();
    const productionDoc = parentProduction;

    await assignment.populate([
      {
        path: 'production',
        select: 'planNumber plannedQuantity completedQuantity status product',
        populate: { path: 'product', select: 'name unit' },
      },
      { path: 'artisan', select: 'name phone skills paymentType' },
    ]);

    return res.status(200).json({
      success: true,
      message: 'Assignment progress updated successfully',
      data: {
        assignment,
        productionCompletedQuantity: productionDoc?.completedQuantity ?? 0,
      },
    });
  } catch (error) {
    next(error);
  }
}
