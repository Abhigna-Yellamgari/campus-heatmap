import { ClipboardList, Map as MapIcon, MapPin, Paperclip, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, formatDateTime } from '../lib/api';
import type { AuthUser, CampusLocation, ComplaintCategory, ComplaintRecord, ComplaintStatus } from '../types';
import { CampusHeatmap } from './CampusHeatmap';
import { PortalShell, type PortalNavItem } from './PortalShell';
import { StatusText } from './StatusText';

interface WorkerPortalProps {
  user: AuthUser;
  locations: CampusLocation[];
  categories: ComplaintCategory[];
  onLogout: () => void;
}

// Strictly ONLY two options in the Worker Portal.
const WORKER_NAV: PortalNavItem[] = [
  { id: 'complaints', label: 'Total Complaints', icon: ClipboardList },
  { id: 'map', label: 'Campus Map', icon: MapIcon },
];

export function WorkerPortal({ user, locations, categories, onLogout }: WorkerPortalProps) {
  const [activeTab, setActiveTab] = useState<string>('complaints');
  const [mapFocusLocationId, setMapFocusLocationId] = useState<string | null>(null);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<ComplaintRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<Exclude<ComplaintStatus, 'Pending'>>('In Progress');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const fetchAssigned = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getWorkerComplaints();
      setComplaints(res.complaints);
      setSelected((prev) =>
        prev ? res.complaints.find((c) => c.complaintId === prev.complaintId) ?? null : null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned complaints.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAssigned();
  }, [fetchAssigned]);

  const openOnMap = (locationId: string) => {
    setMapFocusLocationId(locationId);
    setSelected(null);
    setActiveTab('map');
  };

  const openTaskModal = (c: ComplaintRecord) => {
    setSelected(c);
    setNextStatus(c.status === 'Pending' ? 'Assigned' : c.status);
    setRemarks('');
    setSaveError(null);
    setSaveSuccess(null);
  };

  const handleUpdateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!remarks.trim()) {
      setSaveError('Please add remarks describing the status update.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      await api.updateWorkerComplaint(selected.complaintId, {
        status: nextStatus,
        remarks: remarks.trim(),
      });
      setSaveSuccess(`Updated ${selected.complaintId} to ${nextStatus}.`);
      setRemarks('');
      await fetchAssigned();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to update complaint.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalShell
      portalName="Worker Portal"
      user={user}
      navItems={WORKER_NAV}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onLogout={onLogout}
    >
      {error && (
        <div role="alert" className="mb-6 p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      {activeTab === 'complaints' ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Assigned Complaints</h1>
              <p className="mt-1 text-sm text-slate-600">
                Showing only complaints assigned to {user.fullName} ({user.identifier}{user.skill ? ` · ${user.skill}` : ''}).
              </p>
            </div>
            <button
              type="button"
              onClick={fetchAssigned}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#122B4E] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3" aria-busy="true">
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : complaints.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">No complaints assigned yet</h2>
              <p className="mt-1 text-sm text-slate-600">
                When the administrator assigns a complaint matching your skill, it appears here and on your campus map.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Complaint ID</th>
                      <th className="py-3 px-4">Title &amp; Description</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Exact Location</th>
                      <th className="py-3 px-4">Submitted</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {complaints.map((c) => (
                      <tr key={c.complaintId} className="hover:bg-slate-50/70 align-top">
                        <td className="py-3.5 px-4 font-mono font-semibold text-[#0B1F3A] whitespace-nowrap">
                          {c.complaintId}
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-semibold text-[#0B1F3A]">{c.title}</div>
                          <div className="text-slate-600 mt-0.5 line-clamp-2">{c.description}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-[#0B1F3A]">{c.categoryName}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#0B1F3A]">{c.locationName}</div>
                          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {c.locationId}
                            {c.latitude !== null && c.longitude !== null
                              ? ` · ${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)}`
                              : ''}
                          </div>
                          <button
                            type="button"
                            onClick={() => openOnMap(c.locationId)}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] hover:underline cursor-pointer"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>View on Map</span>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateTime(c.submittedAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusText status={c.status} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openTaskModal(c)}
                            className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white hover:bg-[#0D9488] font-semibold cursor-pointer"
                          >
                            Update Status
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <CampusHeatmap
          mode="worker"
          locations={locations}
          categories={categories}
          complaints={complaints}
          loading={loading}
          onRefresh={fetchAssigned}
          focusLocationId={mapFocusLocationId}
        />
      )}

      {/* Worker Update Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071529]/60">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="font-mono text-xs text-slate-500">{selected.complaintId}</div>
                <h2 className="font-display text-xl font-bold text-[#0B1F3A] mt-0.5">{selected.title}</h2>
                <div className="mt-1.5 text-xs text-slate-600 flex flex-wrap items-center gap-2">
                  <span>{selected.categoryName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selected.locationName} ({selected.locationId})</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close task details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-sm">
              <p className="text-slate-700 leading-relaxed">{selected.description}</p>
              <button
                type="button"
                onClick={() => openOnMap(selected.locationId)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  Open {selected.locationName} on Campus Map
                  {selected.latitude !== null && selected.longitude !== null
                    ? ` (${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)})`
                    : ''}
                </span>
              </button>
              {selected.attachmentName && (
                <button
                  type="button"
                  onClick={() => api.downloadAttachment(selected.complaintId, selected.attachmentName!)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Download evidence: {selected.attachmentName}</span>
                </button>
              )}
            </div>

            <form onSubmit={handleUpdateSubmit} className="border-t border-slate-200 pt-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#0B1F3A]">Update Status &amp; Add Remarks</h3>
              {saveError && (
                <div role="alert" className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                  {saveError}
                </div>
              )}
              {saveSuccess && (
                <div role="status" className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
                  {saveSuccess}
                </div>
              )}
              <div>
                <label htmlFor="wrk-status" className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                  New Status
                </label>
                <select
                  id="wrk-status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as Exclude<ComplaintStatus, 'Pending'>)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1F3A]"
                >
                  <option value="Assigned">Assigned</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label htmlFor="wrk-remarks" className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                  Remarks
                </label>
                <textarea
                  id="wrk-remarks"
                  rows={3}
                  required
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Describe inspection findings, repair steps taken, or parts replaced..."
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-[#0B1F3A]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D9488] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Update'}
                </button>
              </div>
            </form>

            {selected.updates.length > 0 && (
              <div className="border-t border-slate-200 pt-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-[#0B1F3A]">History</h3>
                <div className="divide-y divide-slate-100">
                  {selected.updates.map((u) => (
                    <div key={u.updateId} className="py-2 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B1F3A]">
                          {u.actorName} ({u.actorRole}) · {u.status}
                        </span>
                        <span className="text-slate-400 tabular-nums">{formatDateTime(u.createdAt)}</span>
                      </div>
                      <p className="text-slate-600">{u.remarks}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </PortalShell>
  );
}
