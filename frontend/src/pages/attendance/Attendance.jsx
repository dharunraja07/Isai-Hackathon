import { AlertCircle, Calendar, CalendarCheck, List, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatDate, toInputDate } from '../../utils/formatters';
import {
  KOTTRAVAI_ARTISAN_FALLBACK,
  getArtisanPhoto,
  handleImageError,
} from '../../utils/productImages';

const STATUS_BADGE = {
  Present: 'bg-[#52796F]/15 text-[#52796F]',
  'Half-day': 'bg-[#D97706]/15 text-[#D97706]',
  Absent: 'bg-[#DC2626]/15 text-[#DC2626]',
  Leave: 'bg-[#F0E9DC] text-[#78716C]',
};

function calcWorkingHours(checkIn, checkOut, status) {
  if (status === 'Absent' || status === 'Leave') return '0.0h';
  if (!checkIn || !checkOut) return status === 'Half-day' ? '4.0h' : '8.0h';
  const [h1, m1] = String(checkIn).split(':').map(Number);
  const [h2, m2] = String(checkOut).split(':').map(Number);
  if (Number.isNaN(h1) || Number.isNaN(h2)) return '8.0h';
  const mins = Math.max(0, h2 * 60 + (m2 || 0) - (h1 * 60 + (m1 || 0)));
  return `${(mins / 60).toFixed(1)}h`;
}

export default function Attendance() {
  const { user } = useAuth();
  const isArtisan = user?.role === 'Artisan';

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({
    presentDays: 0,
    halfDays: 0,
    absentDays: 0,
    leaveDays: 0,
    workingDays: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [dateFilter, setDateFilter] = useState('');
  const [artisanFilter, setArtisanFilter] = useState('');
  const [viewMode, setViewMode] = useState('log');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [artisans, setArtisans] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [markOpen, setMarkOpen] = useState(false);
  const [markDate, setMarkDate] = useState(() => toInputDate(new Date()));
  const [bulkRows, setBulkRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [markError, setMarkError] = useState('');

  useEffect(() => {
    let ignore = false;
    api
      .get('/attendance', {
        params: {
          page,
          limit: 30,
          date: dateFilter || undefined,
          artisan: artisanFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setRecords(res.data?.data?.attendance || []);
        setSummary(
          res.data?.data?.summary || {
            presentDays: 0,
            halfDays: 0,
            absentDays: 0,
            leaveDays: 0,
            workingDays: 0,
          }
        );
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load attendance.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, dateFilter, artisanFilter, reloadKey]);

  useEffect(() => {
    if (isArtisan) return;
    let ignore = false;
    api
      .get('/artisans', { params: { limit: 100, isActive: 'true' } })
      .then((res) => {
        if (!ignore) setArtisans(res.data?.data?.artisans || []);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [isArtisan]);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  function openMarkModal() {
    setMarkDate(toInputDate(new Date()));
    setMarkError('');
    setBulkRows(
      artisans.map((a) => ({
        artisan: a._id,
        name: a.name,
        status: 'Present',
        checkIn: '09:00',
        checkOut: '17:30',
      }))
    );
    setMarkOpen(true);
  }

  async function handleSaveAttendance(e) {
    e.preventDefault();
    setMarkError('');
    setSaving(true);
    try {
      await api.post('/attendance', {
        overwrite: true,
        records: bulkRows.map((row) => ({
          artisan: row.artisan,
          date: markDate,
          status: row.status,
          checkIn: row.checkIn,
          checkOut: row.checkOut,
        })),
      });
      setFeedback({ type: 'success', text: `Attendance saved for ${markDate}.` });
      setMarkOpen(false);
      triggerReload();
    } catch (err) {
      setMarkError(err.response?.data?.message || 'Failed to save attendance.');
    } finally {
      setSaving(false);
    }
  }

  // Group records by date for the Calendar / Monthly Report view
  const groupedDates = [];
  const byDateMap = new Map();
  for (const rec of records) {
    const dayKey = toInputDate(rec.date);
    if (!byDateMap.has(dayKey)) {
      const bucket = { date: dayKey, entries: [] };
      byDateMap.set(dayKey, bucket);
      groupedDates.push(bucket);
    }
    byDateMap.get(dayKey).entries.push(rec);
  }

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  return (
    <MainLayout title={isArtisan ? 'My Attendance' : 'Attendance'}>
      <div className="space-y-5">
        {feedback.text && (
          <div
            className={`px-4 py-3 rounded-2xl border text-sm flex items-center justify-between ${
              feedback.type === 'error'
                ? 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626]'
                : 'bg-[#52796F]/10 border-[#52796F]/30 text-[#52796F]'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback({ type: '', text: '' })}
              className="text-xs font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Attendance KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <p className="text-xs font-medium text-[#78716C]">Eligible Working Days</p>
            <p className="mt-2 text-2xl font-bold text-[#8B4513]">{summary.workingDays}</p>
          </div>
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <p className="text-xs font-medium text-[#78716C]">Present Days</p>
            <p className="mt-2 text-2xl font-bold text-[#52796F]">{summary.presentDays}</p>
          </div>
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <p className="text-xs font-medium text-[#78716C]">Half Days</p>
            <p className="mt-2 text-2xl font-bold text-[#D97706]">{summary.halfDays}</p>
          </div>
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <p className="text-xs font-medium text-[#78716C]">Absent / Leave</p>
            <p className="mt-2 text-2xl font-bold text-[#292524]">
              {summary.absentDays + summary.leaveDays}
            </p>
          </div>
        </div>

        {/* Filters + View Switch + Mark Attendance */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setLoading(true);
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
            />
            {!isArtisan && (
              <select
                value={artisanFilter}
                onChange={(e) => {
                  setLoading(true);
                  setArtisanFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
              >
                <option value="">All Artisans</option>
                {artisans.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E3D8C8] bg-[#F0E9DC] p-1">
              <button
                type="button"
                onClick={() => setViewMode('log')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                  viewMode === 'log'
                    ? 'bg-[#FFFCF5] text-[#8B4513] shadow-sm'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Daily Log
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                  viewMode === 'calendar'
                    ? 'bg-[#FFFCF5] text-[#8B4513] shadow-sm'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Calendar Matrix
              </button>
            </div>

            {!isArtisan && (
              <Button onClick={openMarkModal} className="w-full sm:w-auto">
                <Plus className="w-4 h-4" />
                Mark Daily Attendance
              </Button>
            )}
          </div>
        </div>

        {/* Attendance Data */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading attendance records..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : records.length === 0 ? (
            <div className="p-12 text-center">
              <CalendarCheck className="w-10 h-10 text-[#D4A373] mx-auto" />
              <p className="mt-3 text-sm font-semibold text-[#292524]">No attendance records found</p>
            </div>
          ) : viewMode === 'calendar' ? (
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groupedDates.map((bucket) => (
                <div
                  key={bucket.date}
                  className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-[#E3D8C8] pb-2">
                    <span className="text-xs font-bold text-[#8B4513]">
                      {formatDate(bucket.date)}
                    </span>
                    <span className="text-[11px] text-[#78716C]">
                      {bucket.entries.length} artisan(s)
                    </span>
                  </div>
                  <div className="space-y-2">
                    {bucket.entries.map((rec) => (
                      <div
                        key={rec._id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={getArtisanPhoto(rec.artisan)}
                            alt={rec.artisan?.name}
                            onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                            className="w-6 h-6 rounded-full object-cover border border-[#D4A373] shrink-0"
                          />
                          <span className="font-medium text-[#292524] truncate">
                            {rec.artisan?.name || 'Artisan'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-[#78716C]">
                            {calcWorkingHours(rec.checkIn, rec.checkOut, rec.status)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              STATUS_BADGE[rec.status] || 'bg-[#F0E9DC] text-[#78716C]'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E3D8C8]">
                {records.map((rec) => (
                  <div key={rec._id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={getArtisanPhoto(rec.artisan)}
                          alt={rec.artisan?.name}
                          onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                          className="w-9 h-9 rounded-full object-cover border border-[#D4A373] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#292524] truncate">
                            {rec.artisan?.name || 'Artisan'}
                          </p>
                          <p className="text-xs text-[#78716C]">{formatDate(rec.date)}</p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                          STATUS_BADGE[rec.status] || 'bg-[#F0E9DC] text-[#78716C]'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs bg-[#F0E9DC]/70 border border-[#E3D8C8] rounded-xl px-3 py-2">
                      <span className="text-[#78716C]">
                        Shift: {rec.checkIn || '—'} – {rec.checkOut || '—'}
                      </span>
                      <span className="font-bold text-[#292524]">
                        {calcWorkingHours(rec.checkIn, rec.checkOut, rec.status)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Artisan</th>
                      <th className="px-4 py-3">Shift Window</th>
                      <th className="px-4 py-3">Working Hours</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3D8C8]">
                    {records.map((rec) => (
                      <tr key={rec._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                        <td className="px-4 py-3 text-xs font-medium text-[#292524]">
                          {formatDate(rec.date)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={getArtisanPhoto(rec.artisan)}
                              alt={rec.artisan?.name}
                              onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                              className="w-8 h-8 rounded-full object-cover border border-[#D4A373]"
                            />
                            <div>
                              <p className="font-semibold text-[#292524]">
                                {rec.artisan?.name || 'Artisan'}
                              </p>
                              <p className="text-xs text-[#78716C]">
                                {rec.artisan?.paymentType || 'Cluster Member'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#78716C]">
                          {rec.checkIn || '—'} – {rec.checkOut || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#292524]">
                          {calcWorkingHours(rec.checkIn, rec.checkOut, rec.status)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              STATUS_BADGE[rec.status] || 'bg-[#F0E9DC] text-[#78716C]'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-[#E3D8C8] flex items-center justify-between text-xs text-[#78716C]">
              <span>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p - 1);
                  }}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mark Bulk Daily Attendance Modal */}
      <Modal
        isOpen={markOpen}
        onClose={() => setMarkOpen(false)}
        title="Mark Daily Cluster Attendance"
        size="lg"
      >
        <form onSubmit={handleSaveAttendance} className="space-y-4">
          {markError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {markError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">
              Attendance Date
            </label>
            <input
              type="date"
              required
              value={markDate}
              onChange={(e) => setMarkDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524]"
            />
          </div>

          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {bulkRows.map((row, idx) => (
              <div
                key={row.artisan}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 rounded-xl bg-[#F0E9DC]/60 border border-[#E3D8C8]"
              >
                <div className="sm:col-span-5 text-xs font-semibold text-[#292524] truncate">
                  {row.name}
                </div>
                <div className="grid grid-cols-3 sm:contents gap-2">
                  <div className="sm:col-span-3">
                    <select
                      value={row.status}
                      onChange={(e) =>
                        setBulkRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, status: e.target.value } : r))
                        )
                      }
                      className={inputClass}
                    >
                      <option value="Present">Present</option>
                      <option value="Half-day">Half-day</option>
                      <option value="Absent">Absent</option>
                      <option value="Leave">Leave</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="time"
                      value={row.checkIn}
                      onChange={(e) =>
                        setBulkRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, checkIn: e.target.value } : r))
                        )
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="time"
                      value={row.checkOut}
                      onChange={(e) =>
                        setBulkRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, checkOut: e.target.value } : r))
                        )
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setMarkOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Attendance
            </Button>
          </div>
        </form>
      </Modal>
    </MainLayout>
  );
}
