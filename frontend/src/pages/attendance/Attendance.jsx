import { AlertCircle, CalendarCheck, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatDate, toInputDate } from '../../utils/formatters';

const STATUS_BADGE = {
  Present: 'bg-emerald-50 text-[#22C55E]',
  'Half-day': 'bg-amber-50 text-[#F59E0B]',
  Absent: 'bg-red-50 text-[#EF4444]',
  Leave: 'bg-slate-100 text-slate-600',
};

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
          limit: 20,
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

  return (
    <MainLayout title={isArtisan ? 'My Attendance' : 'Attendance'}>
      <div className="space-y-5">
        {feedback.text && (
          <div
            className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between ${
              feedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-[#EF4444]'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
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

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <p className="text-xs font-medium text-[#6B7280]">Eligible Working Days</p>
            <p className="mt-2 text-2xl font-bold text-[#2563EB]">{summary.workingDays}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <p className="text-xs font-medium text-[#6B7280]">Present Days</p>
            <p className="mt-2 text-2xl font-bold text-[#22C55E]">{summary.presentDays}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <p className="text-xs font-medium text-[#6B7280]">Half Days</p>
            <p className="mt-2 text-2xl font-bold text-[#F59E0B]">{summary.halfDays}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <p className="text-xs font-medium text-[#6B7280]">Absent / Leave</p>
            <p className="mt-2 text-2xl font-bold text-[#111827]">
              {summary.absentDays + summary.leaveDays}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setLoading(true);
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            {!isArtisan && (
              <select
                value={artisanFilter}
                onChange={(e) => {
                  setLoading(true);
                  setArtisanFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">All Artisans</option>
                {artisans.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
            {(dateFilter || artisanFilter) && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setLoading(true);
                  setDateFilter('');
                  setArtisanFilter('');
                  setPage(1);
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>

          {!isArtisan && (
            <Button onClick={openMarkModal} className="w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              Mark Daily Attendance
            </Button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading attendance records..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : records.length === 0 ? (
            <div className="p-12 text-center">
              <CalendarCheck className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#111827]">No attendance records found</p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {records.map((rec) => (
                  <div key={rec._id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#111827] text-sm">
                        {!isArtisan ? rec.artisan?.name || '—' : formatDate(rec.date)}
                      </p>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        {!isArtisan ? `${formatDate(rec.date)} • ` : ''}
                        {rec.checkIn || '—'} – {rec.checkOut || '—'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                        STATUS_BADGE[rec.status] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-6 py-3">Date</th>
                      {!isArtisan && <th className="px-6 py-3">Artisan</th>}
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Check-In</th>
                      <th className="px-6 py-3">Check-Out</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {records.map((rec) => (
                      <tr key={rec._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5 font-medium text-[#111827]">
                          {formatDate(rec.date)}
                        </td>
                        {!isArtisan && (
                          <td className="px-6 py-3.5 text-[#111827]">
                            {rec.artisan?.name || '—'}
                          </td>
                        )}
                        <td className="px-6 py-3.5">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              STATUS_BADGE[rec.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-[#6B7280]">{rec.checkIn || '—'}</td>
                        <td className="px-6 py-3.5 text-[#6B7280]">{rec.checkOut || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {pagination.totalPages > 1 && (
            <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#6B7280]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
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

      <Modal
        isOpen={markOpen}
        onClose={() => setMarkOpen(false)}
        title="Mark Daily Attendance"
        subtitle="Unique per artisan and date. Existing entries for the selected date will be updated."
        size="lg"
      >
        <form onSubmit={handleSaveAttendance} className="space-y-4">
          {markError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {markError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#111827]">Attendance Date *</label>
            <input
              type="date"
              required
              value={markDate}
              onChange={(e) => setMarkDate(e.target.value)}
              className="mt-1 px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {bulkRows.map((row, idx) => (
              <div
                key={row.artisan}
                className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-sm"
              >
                <div className="col-span-12 sm:col-span-4 font-medium text-[#111827]">
                  {row.name}
                </div>
                <div className="col-span-6 sm:col-span-4">
                  <select
                    value={row.status}
                    onChange={(e) =>
                      setBulkRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, status: e.target.value } : r))
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  >
                    <option value="Present">Present</option>
                    <option value="Half-day">Half-day</option>
                    <option value="Absent">Absent</option>
                    <option value="Leave">Leave</option>
                  </select>
                </div>
                <div className="col-span-3 sm:col-span-2">
                  <input
                    type="time"
                    value={row.checkIn}
                    onChange={(e) =>
                      setBulkRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, checkIn: e.target.value } : r))
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                </div>
                <div className="col-span-3 sm:col-span-2">
                  <input
                    type="time"
                    value={row.checkOut}
                    onChange={(e) =>
                      setBulkRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, checkOut: e.target.value } : r))
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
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
