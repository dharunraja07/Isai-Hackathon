import Artisan from '../models/Artisan.js';
import Attendance from '../models/Attendance.js';
import {
  buildPaginationMeta,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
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

    const [attendance, total, allMatching] = await Promise.all([
      Attendance.find(filter)
        .populate('artisan', 'name phone paymentType dailyWage')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Attendance.countDocuments(filter),
      Attendance.find(filter).select('status'),
    ]);

    let presentDays = 0;
    let halfDays = 0;
    let absentDays = 0;
    let leaveDays = 0;

    for (const rec of allMatching) {
      if (rec.status === 'Present') presentDays += 1;
      else if (rec.status === 'Half-day') halfDays += 1;
      else if (rec.status === 'Absent') absentDays += 1;
      else if (rec.status === 'Leave') leaveDays += 1;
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

    const validatedRecords = [];
    for (let i = 0; i < rawRecords.length; i += 1) {
      const check = validateAttendanceRecord(rawRecords[i]);
      if (!check.isValid) {
        return res.status(400).json({
          success: false,
          message: `Record ${i + 1}: ${check.errors.join(' ')}`,
          data: null,
        });
      }
      validatedRecords.push({ ...check.data, markedBy: req.user._id });
    }

    const savedRecords = [];
    for (const rec of validatedRecords) {
      const artisanExists = await Artisan.exists({ _id: rec.artisan });
      if (!artisanExists) {
        return res.status(404).json({
          success: false,
          message: `Artisan not found: ${rec.artisan}`,
          data: null,
        });
      }

      if (overwrite) {
        const upserted = await Attendance.findOneAndUpdate(
          { artisan: rec.artisan, date: rec.date },
          { $set: rec },
          { new: true, upsert: true, runValidators: true }
        ).populate('artisan', 'name phone paymentType');
        savedRecords.push(upserted);
      } else {
        try {
          const created = await Attendance.create(rec);
          await created.populate('artisan', 'name phone paymentType');
          savedRecords.push(created);
        } catch (err) {
          if (err.code === 11000) {
            return res.status(409).json({
              success: false,
              message: `Attendance already marked for this artisan on ${rec.date
                .toISOString()
                .slice(0, 10)}.`,
              data: null,
            });
          }
          throw err;
        }
      }
    }

    return res.status(201).json({
      success: true,
      message:
        savedRecords.length === 1
          ? 'Attendance marked successfully'
          : `${savedRecords.length} attendance records saved`,
      data: {
        attendance: savedRecords.length === 1 ? savedRecords[0] : savedRecords,
      },
    });
  } catch (error) {
    next(error);
  }
}
