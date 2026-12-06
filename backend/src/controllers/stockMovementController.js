import StockMovement from '../models/StockMovement.js';
import {
  buildPaginationMeta,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';

export async function getStockMovements(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 15);
    const filter = {};

    if (req.query.material && isValidObjectId(req.query.material)) {
      filter.material = req.query.material;
    }

    if (req.query.movementType) {
      filter.movementType = req.query.movementType;
    }

    const [movements, total] = await Promise.all([
      StockMovement.find(filter)
        .populate('material', 'name category unit')
        .populate('createdBy', 'name role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      StockMovement.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Stock movements retrieved successfully',
      data: {
        movements,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}
