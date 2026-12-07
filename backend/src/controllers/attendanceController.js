import mongoose from 'mongoose';
import Artisan from '../models/Artisan.js';
import Attendance from '../models/Attendance.js';
import {
  buildPaginationMeta,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { runWithTransaction } from '../utils/transactionHelper.js';
import { normalizeUtcDate, validateAttendanceRecord } from '../validators/workforceValidator.js';

export async function getAttendance(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 20);
    const filter = {};

    if (req.user.role === 'Artisan') {
      const profile = await Artisan.findOne({ user: req.user._id });
      if (!profile) {
        return res.status(200).json({
          success: true,
          message: 'No artisan profile linked to your account yet.',
          data: {
            attendance: [],
            summary: { presentDays: 0, halfDays: 0, absentDays: 0, leaveDays: 0, workingDays: 0 },
            pagination: buildPaginationMeta(0, page, limit),
          },
        });
      }
      filter.artisan = profile._id;
    } else if (req.query.artisan && isValidObjectId(req.query.artisan)) {
      filter.artisan = req.query.artisan;
    }

    if (req.query.date) {
      const normalized = normalizeUtcDate(req.query.date);
      if (normalized) filter.date = normalized;
    } else if (req.query.startDate || req.query.endDate) {
      filter.date = {};
      if (req.query.startDate) {
        const start = normalizeUtcDate(req.query.startDate);
        if (start) filter.date.$gte = start;
      }
      if (req.query.endDate) {
        const end = normalizeUtcDate(req.query.endDate);
        if (end) filter.date.$lte = end;
      }
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const aggFilter = { ...filter };
    if (typeof aggFilter.artisan === 'string') {
      aggFilter.artisan = new mongoose.Types.ObjectId(aggFilter.artisan);
    }

    const [attendance, total, statusCounts] = await Promise.all([
      Attendance.find(filter)
        .populate('artisan', 'name phone paymentType dailyWage photo artisanCode')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Attendance.countDocuments(filter),
      Attendance.aggregate([
        { $match: aggFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    let presentDays = 0;
    let halfDays = 0;
    let absentDays = 0;
    let leaveDays = 0;

    for (const row of statusCounts) {
      if (row._id === 'Present') presentDays = row.count;
      else if (row._id === 'Half-day') halfDays = row.count;
      else if (row._id === 'Absent') absentDays = row.count;
      else if (row._id === 'Leave') leaveDays = row.count;
    }

    const workingDays = presentDays + halfDays * 0.5;

    return res.status(200).json({
      success: true,
      message: 'Attendance records retrieved successfully',
      data: {
        attendance,
        summary: { presentDays, halfDays, absentDays, leaveDays, workingDays },
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function markAttendance(req, res, next) {
  try {
    const overwrite = Boolean(req.body?.overwrite);
    const rawRecords = Array.isArray(req.body?.records) ? req.body.records : [req.body];

    if (rawRecords.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Provide at least one attendance record.',
        data: null,
      });
    }

    // Phase 1: Validate every incoming record structure and status before any DB writes
    const validatedRecords = [];
    const seenKeys = new Map();

    for (let i = 0; i < rawRecords.length; i += 1) {
      const check = validateAttendanceRecord(rawRecords[i]);
      if (!check.isValid) {
        return res.status(400).json({
          success: false,
          message: `Record ${i + 1}: ${check.errors.join(' ')}`,
          data: null,
        });
      }

      const isoDay = check.data.date.toISOString().slice(0, 10);
      const batchKey = `${check.data.artisan}|${isoDay}`;
      if (seenKeys.has(batchKey)) {
        return res.status(400).json({
          success: false,
          message: `Record ${i + 1}: Duplicate artisan and date (${isoDay}) in the same batch (already appears at Record ${seenKeys.get(batchKey)}).`,
          data: null,
        });
      }
      seenKeys.set(batchKey, i + 1);

      validatedRecords.push({
        index: i + 1,
        isoDay,
        ...check.data,
        markedBy: req.user._id,
      });
    }

    // Phase 2: Verify all referenced Artisan IDs exist in one batch check
    const uniqueArtisanIds = Array.from(new Set(validatedRecords.map((r) => r.artisan)));
    const existingArtisans = await Artisan.find({ _id: { $in: uniqueArtisanIds } }).select('_id');
    const existingArtisanSet = new Set(existingArtisans.map((a) => String(a._id)));

    for (const rec of validatedRecords) {
      if (!existingArtisanSet.has(String(rec.artisan))) {
        return res.status(404).json({
          success: false,
          message: `Record ${rec.index}: Artisan not found (${rec.artisan}). Batch aborted with zero records saved.`,
          data: null,
        });
      }
    }

    // Phase 3: Check existing DB attendance conflicts upfront
    const pairFilters = validatedRecords.map((r) => ({ artisan: r.artisan, date: r.date }));
    const existingDocs = await Attendance.find({ $or: pairFilters }).lean();
    const existingByPair = new Map(
      existingDocs.map((doc) => [`${doc.artisan}|${doc.date.toISOString().slice(0, 10)}`, doc])
    );

    if (!overwrite) {
      for (const rec of validatedRecords) {
        const key = `${rec.artisan}|${rec.isoDay}`;
        if (existingByPair.has(key)) {
          return res.status(409).json({
            success: false,
            message: `Record ${rec.index}: Attendance already marked for artisan ${rec.artisan} on ${rec.isoDay}. Batch aborted with zero records saved.`,
            data: null,
          });
        }
      }
    }

    // Phase 4: Atomic commit (uses MongoDB transaction on replica sets, plus compensating rollback on standalone)
    const savedIds = await runWithTransaction(async (session) => {
      const insertedIds = [];
      const overwrittenBackups = [];

      try {
        const resultIds = [];
        for (const rec of validatedRecords) {
          const payload = {
            artisan: rec.artisan,
            date: rec.date,
            status: rec.status,
            checkIn: rec.checkIn,
            checkOut: rec.checkOut,
            markedBy: rec.markedBy,
          };

          if (overwrite) {
            const key = `${rec.artisan}|${rec.isoDay}`;
            const previousDoc = existingByPair.get(key);
            if (previousDoc) {
              overwrittenBackups.push(previousDoc);
              const updated = await Attendance.findByIdAndUpdate(
                previousDoc._id,
                { $set: payload },
                { new: true, runValidators: true, session }
              );
              resultIds.push(updated._id);
            } else {
              const [created] = await Attendance.create([payload], session ? { session } : {});
              insertedIds.push(created._id);
              resultIds.push(created._id);
            }
          } else {
            const [created] = await Attendance.create([payload], session ? { session } : {});
            insertedIds.push(created._id);
            resultIds.push(created._id);
          }
        }
        return resultIds;
      } catch (err) {
        if (!session) {
          // Compensating rollback for standalone MongoDB
          if (insertedIds.length > 0) {
            await Attendance.deleteMany({ _id: { $in: insertedIds } });
          }
          for (const prev of overwrittenBackups) {
            await Attendance.findByIdAndUpdate(prev._id, {
              $set: {
                artisan: prev.artisan,
                date: prev.date,
                status: prev.status,
                checkIn: prev.checkIn,
                checkOut: prev.checkOut,
                markedBy: prev.markedBy,
              },
            });
          }
        }
        if (err.code === 11000) {
          const conflictErr = new Error(
            'Duplicate attendance conflict detected during batch commit. All changes were rolled back.'
          );
          conflictErr.statusCode = 409;
          throw conflictErr;
        }
        throw err;
      }
    });

    const savedRecords = await Attendance.find({ _id: { $in: savedIds } }).populate(
      'artisan',
      'name phone paymentType photo artisanCode'
    );

    return res.status(201).json({
      success: true,
      message: `Saved ${savedRecords.length} attendance record(s).`,
      data: {
        attendance: savedRecords,
        savedCount: savedRecords.length,
      },
    });
  } catch (error) {
    next(error);
  }
}
