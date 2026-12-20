import { ClipboardList, FilePlus2, Paperclip, RefreshCw, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { api, formatBytes, formatDateTime } from '../lib/api';
import type { AuthUser, CampusLocation, ComplaintCategory, ComplaintRecord } from '../types';
import { LocationCombobox } from './LocationCombobox';
import { PortalShell, type PortalNavItem } from './PortalShell';
import { StatusText } from './StatusText';

interface StudentPortalProps {
  user: AuthUser;
  locations: CampusLocation[];
  categories: ComplaintCategory[];
  onLogout: () => void;
}

// Strictly ONLY two options in the Student Portal — NO campus map.
const STUDENT_NAV: PortalNavItem[] = [
  { id: 'report', label: 'Report', icon: FilePlus2 },
  { id: 'complaints', label: 'My Complaints', icon: ClipboardList },
];

export function StudentPortal({ user, locations, categories, onLogout }: StudentPortalProps) {
  const [activeTab, setActiveTab] = useState<string>('report');

  // Report Form state
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [locationId, setLocationId] = useState('');
  const [attachment, setAttachment] = useState<{ name: string; size: number; base64: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedComplaint, setSubmittedComplaint] = useState<ComplaintRecord | null>(null);

  // My Complaints state
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [loadingComplaints, setLoadingComplaints] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const fetchMyComplaints = useCallback(async () => {
    setLoadingComplaints(true);
    setListError(null);
    try {
      const res = await api.getStudentComplaints();
      setComplaints(res.complaints);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Unable to load complaints.');
    } finally {
      setLoadingComplaints(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'complaints') {
      fetchMyComplaints();
    }
  }, [activeTab, fetchMyComplaints]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFormError('Only PNG, JPEG, or WebP evidence files are accepted.');
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError('Attachment must be 2 MB or smaller.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setAttachment({ name: file.name, size: file.size, base64: result });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmittedComplaint(null);

    if (!categoryId) {
      setFormError('Please select a problem category.');
      return;
    }
    if (!locationId) {
      setFormError('Please select the exact RGUKT Basar campus building.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitComplaint({
        title: title.trim(),
        categoryId,
        description: description.trim(),
        locationId,
        attachment: attachment ? { name: attachment.name, base64: attachment.base64 } : undefined,
      });
      setSubmittedComplaint(res.complaint);
      setTitle('');
      setCategoryId('');
      setDescription('');
      setLocationId('');
      setAttachment(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalShell
      portalName="Student Portal"
      user={user}
      navItems={STUDENT_NAV}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onLogout={onLogout}
    >
      {activeTab === 'report' ? (
        <div className="max-w-2xl space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
              Report a Campus Problem
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Your complaint is saved directly against the selected building ID and appears immediately in the Administrator queue.
            </p>
          </div>

          {submittedComplaint && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-2"
            >
              <div className="text-sm font-bold text-emerald-900">
                Complaint submitted successfully
              </div>
              <p className="text-xs text-emerald-800 leading-relaxed">
                Reference ID <span className="font-mono font-semibold">{submittedComplaint.complaintId}</span> at{' '}
                <strong>{submittedComplaint.locationName}</strong> ({submittedComplaint.categoryName}) is now live in Admin Total Complaints.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('complaints')}
                className="text-xs font-semibold text-emerald-900 underline underline-offset-2 cursor-pointer"
              >
                Track in My Complaints
              </button>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
          >
            {formError && (
              <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="cmp-title" className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                Complaint Title
              </label>
              <input
                id="cmp-title"
                type="text"
                required
                minLength={4}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Example: Ceiling fan not working in Room 204"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E] focus:border-[#0F766E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cmp-category" className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Problem Category
                </label>
                <select
                  id="cmp-category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E] focus:border-[#0F766E]"
                >
                  <option value="">Select category...</option>
                  {categories.map((cat) => (
                    <option key={cat.categoryId} value={cat.categoryId}>
                      {cat.categoryName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cmp-location" className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Campus Location
                </label>
                <LocationCombobox
                  id="cmp-location"
                  locations={locations}
                  value={locationId}
                  onChange={setLocationId}
                  placeholder="Select exact building..."
                />
              </div>
            </div>

            <div>
              <label htmlFor="cmp-description" className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                Complaint Description
              </label>
              <textarea
                id="cmp-description"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Include floor number, room/wing, and exact details to help the assigned technician locate the issue quickly."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E] focus:border-[#0F766E]"
              />
            </div>

            <div>
              <label htmlFor="cmp-file" className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                Upload Complaint Image <span className="font-normal text-slate-500">(optional, PNG/JPG/WebP up to 2 MB)</span>
              </label>
              {attachment ? (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-[#0B1F3A]">
                    <Paperclip className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                    <span className="font-medium truncate">{attachment.name}</span>
                    <span className="text-slate-500 shrink-0 tabular-nums">{formatBytes(attachment.size)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="p-1 text-slate-500 hover:text-red-700 cursor-pointer"
                    aria-label="Remove attachment"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="cmp-file"
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-slate-300 hover:border-[#0F766E] hover:bg-teal-50/40 text-xs font-medium text-slate-600 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 text-[#0F766E]" />
                  <span>Attach evidence file (stored privately for admin &amp; assigned worker)</span>
                  <input
                    id="cmp-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting ? 'Submitting Complaint...' : 'Submit Complaint'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
                My Complaints
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Showing only complaints submitted under {user.identifier}.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchMyComplaints}
              disabled={loadingComplaints}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingComplaints ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>
          </div>

          {listError && (
            <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
              {listError}
            </div>
          )}

          {loadingComplaints ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3" aria-busy="true">
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : complaints.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">No complaints submitted yet</h2>
              <p className="text-sm text-slate-600">
                Report a maintenance issue using the exact campus location to track resolution here.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('report')}
                className="px-5 py-2.5 rounded-lg bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D9488] cursor-pointer"
              >
                Submit First Report
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Complaint ID</th>
                      <th className="py-3 px-4">Title &amp; Category</th>
                      <th className="py-3 px-4">Campus Location</th>
                      <th className="py-3 px-4">Submitted</th>
                      <th className="py-3 px-4">Assigned Worker</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Worker Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {complaints.map((c) => (
                      <tr key={c.complaintId} className="hover:bg-slate-50/60 align-top">
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B1F3A] whitespace-nowrap">
                          {c.complaintId}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#0B1F3A]">{c.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{c.categoryName}</div>
                          {c.attachmentName && (
                            <button
                              type="button"
                              onClick={() => api.downloadAttachment(c.complaintId, c.attachmentName!)}
                              className="mt-1 inline-flex items-center gap-1 text-xs text-[#0F766E] hover:underline cursor-pointer"
                            >
                              <Paperclip className="w-3 h-3" />
                              <span>{c.attachmentName}</span>
                            </button>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#0B1F3A]">
                          <div className="font-medium">{c.locationName}</div>
                          <div className="font-mono text-slate-400 mt-0.5">{c.locationId}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateTime(c.submittedAt)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">
                          {c.assignedWorkerName ? (
                            <>
                              <div className="font-medium text-[#0B1F3A]">{c.assignedWorkerName}</div>
                              <div className="text-slate-500">{c.assignedWorkerSkill}</div>
                            </>
                          ) : (
                            <span className="text-slate-400">Pending assignment</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusText status={c.status} />
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                          {c.latestRemarks ? c.latestRemarks : <span className="text-slate-400">No remarks yet</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </PortalShell>
  );
}
