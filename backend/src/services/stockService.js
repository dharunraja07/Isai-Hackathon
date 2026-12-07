import RawMaterial from '../models/RawMaterial.js';
import StockMovement from '../models/StockMovement.js';

function roundQuantity(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

export async function recordStockIn({
  materialId,
  quantity,
  reason,
  referenceId = '',
  referenceType = '',
  userId = null,
  session = null,
}) {
  const qty = roundQuantity(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    const error = new Error('Stock IN quantity must be greater than 0.');
    error.statusCode = 400;
    throw error;
  }

  const updated = await RawMaterial.findByIdAndUpdate(
    materialId,
    { $inc: { availableStock: qty } },
    { new: true, runValidators: true, session }
  );

  if (!updated) {
    const error = new Error('Raw material not found.');
    error.statusCode = 404;
    throw error;
  }

  const newStock = roundQuantity(updated.availableStock);
  const previousStock = roundQuantity(Math.max(0, newStock - qty));

  if (newStock !== updated.availableStock) {
    updated.availableStock = newStock;
    await updated.save(session ? { session } : {});
  }

  const [movement] = await StockMovement.create(
    [
      {
        material: updated._id,
        movementType: 'IN',
        quantity: qty,
        previousStock,
        newStock,
        referenceId,
        referenceType,
        reason,
        createdBy: userId,
      },
    ],
    session ? { session } : {}
  );

  return { material: updated, movement };
}

export async function recordStockOut({
  materialId,
  quantity,
  reason,
  referenceId = '',
  referenceType = '',
  userId = null,
  session = null,
}) {
  const qty = roundQuantity(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    const error = new Error('Stock OUT quantity must be greater than 0.');
    error.statusCode = 400;
    throw error;
  }

  const updated = await RawMaterial.findOneAndUpdate(
    { _id: materialId, availableStock: { $gte: qty } },
    { $inc: { availableStock: -qty } },
    { new: true, runValidators: true, session }
  );

  if (!updated) {
    const existing = await RawMaterial.findById(materialId).session(session);
    if (!existing) {
      const error = new Error('Raw material not found.');
      error.statusCode = 404;
      throw error;
    }
    const error = new Error(
      `Insufficient stock for "${existing.name}". Available: ${existing.availableStock} ${existing.unit}, required: ${qty} ${existing.unit}.`
    );
    error.statusCode = 400;
    throw error;
  }

  const newStock = roundQuantity(updated.availableStock);
  const previousStock = roundQuantity(newStock + qty);

  if (newStock !== updated.availableStock) {
    updated.availableStock = newStock;
    await updated.save(session ? { session } : {});
  }

  const [movement] = await StockMovement.create(
    [
      {
        material: updated._id,
        movementType: 'OUT',
        quantity: qty,
        previousStock,
        newStock,
        referenceId,
        referenceType,
        reason,
        createdBy: userId,
      },
    ],
    session ? { session } : {}
  );

  return { material: updated, movement };
}

export async function recordStockAdjustment({
  materialId,
  newStockLevel,
  reason,
  referenceId = '',
  referenceType = 'ManualAdjustment',
  userId = null,
  session = null,
}) {
  const targetStock = roundQuantity(newStockLevel);
  if (!Number.isFinite(targetStock) || targetStock < 0) {
    const error = new Error('Adjusted stock level cannot be negative.');
    error.statusCode = 400;
    throw error;
  }

  const current = await RawMaterial.findById(materialId).session(session);
  if (!current) {
    const error = new Error('Raw material not found.');
    error.statusCode = 404;
    throw error;
  }

  const previousStock = roundQuantity(current.availableStock);
  const delta = roundQuantity(Math.abs(targetStock - previousStock));

  const updated = await RawMaterial.findByIdAndUpdate(
    materialId,
    { $set: { availableStock: targetStock } },
    { new: true, runValidators: true, session }
  );

  const [movement] = await StockMovement.create(
    [
      {
        material: updated._id,
        movementType: 'ADJUSTMENT',
        quantity: delta,
        previousStock,
        newStock: targetStock,
        referenceId,
        referenceType,
        reason,
        createdBy: userId,
      },
    ],
    session ? { session } : {}
  );

  return { material: updated, movement };
}
