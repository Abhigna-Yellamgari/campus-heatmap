import {
  BarChart3,
  Check,
  ClipboardList,
  Copy,
  KeyRound,
  Map as MapIcon,
  Paperclip,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatDateTime } from '../lib/api';
import {
  WORKER_SKILLS,
  type AnalyticsSummary,
  type AuthUser,
  type CampusLocation,
  type ComplaintCategory,
  type ComplaintRecord,
  type WorkerRecord,
} from '../types';
import { CampusHeatmap } from './CampusHeatmap';
import { LocationCombobox } from './LocationCombobox';
import { PortalShell, type PortalNavItem } from './PortalShell';
import { StatusText } from './StatusText';

interface AdminPortalProps {
  user: AuthUser;
  locations: CampusLocation[];
  categories: ComplaintCategory[];
  onLogout: () => void;
}

// Strictly ONLY four sidebar options in the Admin Portal.
const ADMIN_NAV: PortalNavItem[] = [
  { id: 'map', label: 'Campus Map', icon: MapIcon },
  { id: 'complaints', label: 'Total Complaints', icon: ClipboardList },
  { id: 'workers', label: 'Workers Management', icon: Users },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
];

export function AdminPortal({
  user,
  locations,
  categories,
  onLogout,
}: AdminPortalProps) {
  const [activeTab, setActiveTab] = useState<string>('map');

  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Complaints Filters
  const [search, setSearch] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [filterLocationId, setFilterLocationId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Detail & Assignment Modal
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRecord | null>(null);
  const [assignWorkerId, setAssignWorkerId] = useState<string>('');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Worker Creation Form
  const [workerName, setWorkerName] = useState('');
  const [workerPhone, setWorkerPhone] = useState('');
  const [workerEmail, setWorkerEmail] = useState('');
  const [workerSkill, setWorkerSkill] = useState<string>(WORKER_SKILLS[0]);
  const [workerCustomPass, setWorkerCustomPass] = useState('');
  const [workerBusy, setWorkerBusy] = useState(false);
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [generatedCreds, setGeneratedCreds] = useState<{
    fullName: string;
    username: string;
    email: string;
    password: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Inline quick assignment inside Workers Management
  const [quickAssignComplaintId, setQuickAssignComplaintId] = useState('');
  const [quickAssignWorkerId, setQuickAssignWorkerId] = useState('');
  const [quickAssignMessage, setQuickAssignMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cmpRes, wrkRes, anlRes] = await Promise.all([
        api.getAdminComplaints(),
        api.getAdminWorkers(),
        api.getAdminAnalytics(),
      ]);
      setComplaints(cmpRes.complaints);
      setWorkers(wrkRes.workers);
      setAnalytics(anlRes);
      setSelectedComplaint((prev) =>
        prev ? cmpRes.complaints.find((c) => c.complaintId === prev.complaintId) ?? null : null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load campus data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const filteredComplaints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return complaints.filter((c) => {
      if (filterCategoryId && c.categoryId !== filterCategoryId) return false;
      if (filterLocationId && c.locationId !== filterLocationId) return false;
      if (filterStatus && c.status !== filterStatus) return false;
      if (q) {
        const hay = `${c.complaintId} ${c.title} ${c.description} ${c.studentName} ${c.studentRoll} ${c.locationName} ${c.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [complaints, search, filterCategoryId, filterLocationId, filterStatus]);

  const openComplaintModal = (c: ComplaintRecord) => {
    setSelectedComplaint(c);
    setAssignError(null);
    setAssignRemarks('');
    if (c.assignedWorkerId) {
      setAssignWorkerId(String(c.assignedWorkerId));
    } else {
      const match = workers.find(
        (w) => w.skill.toLowerCase() === c.recommendedSkill.toLowerCase() ||
          (c.recommendedSkill === 'Plumbing Worker' && w.skill === 'Plumber'),
      );
      setAssignWorkerId(match ? String(match.workerId) : '');
    }
  };

  const handleAssignSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint) return;
    const workerId = Number(assignWorkerId);
    if (!Number.isInteger(workerId) || workerId <= 0) {
      setAssignError('Please select a worker to assign.');
      return;
    }

    setAssignBusy(true);
    setAssignError(null);
    try {
      await api.assignComplaint(selectedComplaint.complaintId, {
        workerId,
        remarks: assignRemarks.trim() || undefined,
      });
      await refreshAll();
      setAssignRemarks('');
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Unable to assign worker.');
    } finally {
      setAssignBusy(false);
    }
  };

  const handleCreateWorker = async (e: FormEvent) => {
    e.preventDefault();
    setWorkerError(null);
    setWorkerBusy(true);
    try {
      const res = await api.createWorker({
        fullName: workerName.trim(),
        phone: workerPhone.trim(),
        email: workerEmail.trim(),
        skill: workerSkill,
        customPassword: workerCustomPass.trim() || undefined,
      });
      setGeneratedCreds({
        fullName: res.worker.fullName,
        username: res.worker.username,
        email: res.worker.email,
        password: res.generatedPassword,
      });
      setWorkerName('');
      setWorkerPhone('');
      setWorkerEmail('');
      setWorkerCustomPass('');
      await refreshAll();
    } catch (err) {
      setWorkerError(err instanceof Error ? err.message : 'Unable to create worker account.');
    } finally {
      setWorkerBusy(false);
    }
  };

  const handleResetPassword = async (w: WorkerRecord) => {
    setWorkerError(null);
    try {
      const res = await api.resetWorkerPassword(w.workerId);
      setGeneratedCreds({
        fullName: w.fullName,
        username: res.username,
        email: w.email,
        password: res.generatedPassword,
      });
    } catch (err) {
      setWorkerError(err instanceof Error ? err.message : 'Could not reset password.');
    }
  };

  const handleQuickAssign = async (e: FormEvent) => {
    e.preventDefault();
    setQuickAssignMessage(null);
    if (!quickAssignComplaintId || !quickAssignWorkerId) {
      setQuickAssignMessage({ type: 'err', text: 'Select both a complaint and an appropriate worker.' });
      return;
    }
    try {
      const res = await api.assignComplaint(quickAssignComplaintId, {
        workerId: Number(quickAssignWorkerId),
      });
      setQuickAssignMessage({
        type: 'ok',
        text: `Assigned ${res.complaint.complaintId} to ${res.complaint.assignedWorkerName}.`,
      });
      setQuickAssignComplaintId('');
      setQuickAssignWorkerId('');
      await refreshAll();
    } catch (err) {
      setQuickAssignMessage({ type: 'err', text: err instanceof Error ? err.message : 'Assignment failed.' });
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    });
  };

  const skillRecommendedWorkers = useMemo(() => {
    if (!selectedComplaint) return workers;
    const target = selectedComplaint.recommendedSkill.toLowerCase();
    return [...workers].sort((a, b) => {
      const aMatch =
        a.skill.toLowerCase() === target ||
        (target === 'plumbing worker' && a.skill.toLowerCase() === 'plumber')
          ? 0
          : 1;
      const bMatch =
        b.skill.toLowerCase() === target ||
        (target === 'plumbing worker' && b.skill.toLowerCase() === 'plumber')
          ? 0
          : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [selectedComplaint, workers]);

  const unassignedComplaints = useMemo(
    () => complaints.filter((c) => !c.assignedWorkerId && c.status !== 'Resolved'),
    [complaints],
  );

  return (
    <PortalShell
      portalName="Admin Portal"
      user={user}
      navItems={ADMIN_NAV}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onLogout={onLogout}
    >
      {error && (
        <div role="alert" className="mb-6 p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* 1. CAMPUS MAP */}
      {activeTab === 'map' && (
        <CampusHeatmap
          mode="admin"
          locations={locations}
          categories={categories}
          complaints={complaints}
          loading={loading}
          onRefresh={refreshAll}
        />
      )}

      {/* 2. TOTAL COMPLAINTS */}
      {activeTab === 'complaints' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Total Complaints</h1>
              <p className="mt-1 text-sm text-slate-600 tabular-nums">
                {complaints.length} total submitted records from the live campus database.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#122B4E] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <label htmlFor="adm-search" className="block text-xs font-semibold text-slate-600 mb-1">Search</label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="adm-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ID, student, title, or building..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Location</label>
              <LocationCombobox
                locations={locations}
                value={filterLocationId}
                onChange={setFilterLocationId}
                allowEmptyLabel="All locations"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="adm-cat" className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
              <select
                id="adm-cat"
                value={filterCategoryId}
                onChange={(e) => setFilterCategoryId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              >
                <option value="">All categories</option>
                {categories.map((cat) => (
                  <option key={cat.categoryId} value={cat.categoryId}>{cat.categoryName}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="adm-status" className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <select
                id="adm-status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              >
                <option value="">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="Assigned">Assigned</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
          </div>

          {filteredComplaints.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                {complaints.length === 0 ? 'No complaints submitted yet' : 'No matching complaints'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {complaints.length === 0
                  ? 'Complaints submitted through the Student Portal appear here immediately without manual approval.'
                  : 'Try clearing one or more search filters.'}
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[1040px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">ID</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Complaint &amp; Description</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Building Location</th>
                      <th className="py-3 px-4">Submitted</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Assigned Worker</th>
                      <th className="py-3 px-4">Remarks</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredComplaints.map((c) => (
                      <tr key={c.complaintId} className="hover:bg-slate-50/70 align-top">
                        <td className="py-3.5 px-4 font-mono font-semibold text-[#0B1F3A] whitespace-nowrap">
                          {c.complaintId}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-[#0B1F3A]">{c.studentName}</div>
                          <div className="font-mono text-slate-400">{c.studentRoll}</div>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-semibold text-[#0B1F3A]">{c.title}</div>
                          <div className="text-slate-600 mt-0.5 line-clamp-2">{c.description}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-[#0B1F3A]">
                          {c.categoryName}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#0B1F3A]">{c.locationName}</div>
                          <div className="font-mono text-slate-400">{c.locationId}</div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateTime(c.submittedAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusText status={c.status} />
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {c.assignedWorkerName ? (
                            <>
                              <div className="font-medium text-[#0B1F3A]">{c.assignedWorkerName}</div>
                              <div className="text-slate-500">{c.assignedWorkerSkill}</div>
                            </>
                          ) : (
                            <span className="text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 max-w-[180px]">
                          <span className="line-clamp-2">{c.latestRemarks || '—'}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openComplaintModal(c)}
                            className="px-3 py-1.5 rounded-lg border border-[#0F766E] text-[#0F766E] hover:bg-teal-50 font-semibold cursor-pointer"
                          >
                            {c.assignedWorkerId ? 'Manage' : 'Assign'}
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
      )}

      {/* 3. WORKERS MANAGEMENT */}
      {activeTab === 'workers' && (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Workers Management</h1>
            <p className="mt-1 text-sm text-slate-600">
              Create worker accounts with secure hashed credentials and assign complaints based on category skill.
            </p>
          </div>

          {generatedCreds && (
            <div className="bg-[#0B1F3A] text-white rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Login Credentials Ready — Save Now
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    For security, this password is stored as a cryptographic hash and will not be shown again.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGeneratedCreds(null)}
                  className="text-slate-300 hover:text-white cursor-pointer"
                  aria-label="Close credentials notice"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white/10 rounded-lg p-3">
                  <div className="text-slate-300">Worker</div>
                  <div className="font-semibold mt-0.5">{generatedCreds.fullName}</div>
                </div>
                <div className="bg-white/10 rounded-lg p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-slate-300">Login ID / Email</div>
                    <div className="font-mono font-semibold mt-0.5 truncate">{generatedCreds.username}</div>
                    <div className="font-mono text-[11px] text-slate-300 truncate">{generatedCreds.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('user', generatedCreds.username)}
                    className="p-1.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
                    aria-label="Copy worker login ID"
                  >
                    {copiedKey === 'user' ? <Check className="w-4 h-4 text-teal-300" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="bg-white/10 rounded-lg p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-slate-300">Password</div>
                    <div className="font-mono font-semibold mt-0.5 truncate">{generatedCreds.password}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('pass', generatedCreds.password)}
                    className="p-1.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
                    aria-label="Copy generated password"
                  >
                    {copiedKey === 'pass' ? <Check className="w-4 h-4 text-teal-300" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Create Worker Form */}
            <form
              onSubmit={handleCreateWorker}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#0F766E]" />
                <h2 className="font-display text-base font-bold text-[#0B1F3A]">Create Worker Account</h2>
              </div>

              {workerError && (
                <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                  {workerError}
                </div>
              )}

              <div>
                <label htmlFor="wrk-name" className="block text-xs font-semibold text-[#0B1F3A] mb-1">Worker Name</label>
                <input
                  id="wrk-name"
                  type="text"
                  required
                  value={workerName}
                  onChange={(e) => setWorkerName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="wrk-phone" className="block text-xs font-semibold text-[#0B1F3A] mb-1">Contact Phone</label>
                  <input
                    id="wrk-phone"
                    type="tel"
                    required
                    value={workerPhone}
                    onChange={(e) => setWorkerPhone(e.target.value)}
                    placeholder="+91 9XXXXXXXXX"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  />
                </div>
                <div>
                  <label htmlFor="wrk-skill" className="block text-xs font-semibold text-[#0B1F3A] mb-1">Worker Skill</label>
                  <select
                    id="wrk-skill"
                    value={workerSkill}
                    onChange={(e) => setWorkerSkill(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  >
                    {WORKER_SKILLS.map((skill) => (
                      <option key={skill} value={skill}>{skill}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="wrk-email" className="block text-xs font-semibold text-[#0B1F3A] mb-1">Email Address</label>
                <input
                  id="wrk-email"
                  type="email"
                  required
                  value={workerEmail}
                  onChange={(e) => setWorkerEmail(e.target.value)}
                  placeholder="worker@rgukt.ac.in"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>

              <div>
                <label htmlFor="wrk-pass" className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                  Password <span className="font-normal text-slate-500">(leave blank to auto-generate)</span>
                </label>
                <input
                  id="wrk-pass"
                  type="text"
                  value={workerCustomPass}
                  onChange={(e) => setWorkerCustomPass(e.target.value)}
                  placeholder="Auto-generates secure 12-character password"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>

              <button
                type="submit"
                disabled={workerBusy}
                className="w-full py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {workerBusy ? 'Creating Account...' : 'Create Worker & Generate Login'}
              </button>
            </form>

            {/* Quick Skill-Matched Assignment + Category Guide */}
            <div className="lg:col-span-7 space-y-6">
              <form
                onSubmit={handleQuickAssign}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <h2 className="font-display text-base font-bold text-[#0B1F3A]">
                  Assign Pending Complaint
                </h2>
                {quickAssignMessage && (
                  <div
                    role="status"
                    className={`p-3 rounded-lg border text-xs ${
                      quickAssignMessage.type === 'ok'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-red-200 bg-red-50 text-red-800'
                    }`}
                  >
                    {quickAssignMessage.text}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="qa-cmp" className="block text-xs font-semibold text-slate-600 mb-1">
                      Unassigned Complaint
                    </label>
                    <select
                      id="qa-cmp"
                      value={quickAssignComplaintId}
                      onChange={(e) => setQuickAssignComplaintId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F3A]"
                    >
                      <option value="">Select complaint...</option>
                      {unassignedComplaints.map((c) => (
                        <option key={c.complaintId} value={c.complaintId}>
                          {c.complaintId} · {c.categoryName} · {c.locationName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="qa-wrk" className="block text-xs font-semibold text-slate-600 mb-1">
                      Appropriate Worker
                    </label>
                    <select
                      id="qa-wrk"
                      value={quickAssignWorkerId}
                      onChange={(e) => setQuickAssignWorkerId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F3A]"
                    >
                      <option value="">Select worker...</option>
                      {workers.map((w) => (
                        <option key={w.workerId} value={String(w.workerId)}>
                          {w.fullName} — {w.skill} ({w.activeCount} active)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#122B4E] cursor-pointer"
                >
                  Assign Complaint
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h2 className="font-display text-sm font-bold text-[#0B1F3A] mb-3">
                  Skill Matching Reference
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2 pr-4">Complaint Category</th>
                        <th className="py-2">Recommended Worker Skill</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {categories.map((cat) => (
                        <tr key={cat.categoryId}>
                          <td className="py-2 pr-4 font-medium text-[#0B1F3A]">{cat.categoryName}</td>
                          <td className="py-2 text-slate-600">{cat.recommendedSkill}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Workers Directory */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#0B1F3A]">Registered Workers</h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">{workers.length} accounts</span>
            </div>
            {workers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No worker accounts created yet. Use the form above to add electricians, plumbers, technicians, and maintenance staff.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Worker ID</th>
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4">Skill</th>
                      <th className="py-3 px-4 text-right">Assigned</th>
                      <th className="py-3 px-4 text-right">Active</th>
                      <th className="py-3 px-4 text-right">Resolved</th>
                      <th className="py-3 px-4 text-right">Credentials</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {workers.map((w) => (
                      <tr key={w.workerId} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-4 font-mono font-semibold text-[#0B1F3A]">{w.username}</td>
                        <td className="py-3.5 px-4 font-medium text-[#0B1F3A]">{w.fullName}</td>
                        <td className="py-3.5 px-4 text-slate-600">
                          <div>{w.email}</div>
                          <div className="font-mono text-slate-400">{w.phone}</div>
                        </td>
                        <td className="py-3.5 px-4 text-[#0B1F3A]">{w.skill}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums">{w.assignedCount}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0F766E]">{w.activeCount}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700">{w.resolvedCount}</td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleResetPassword(w)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Password</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. ANALYTICS & REPORTS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">Analytics &amp; Reports</h1>
              <p className="mt-1 text-sm text-slate-600">
                Real-time statistics calculated directly from the RGUKT Basar complaints database.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#122B4E] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Analytics</span>
            </button>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Complaints', value: analytics?.totals.total ?? 0, tone: 'text-[#0B1F3A]' },
              { label: 'Pending Complaints', value: analytics?.totals.pending ?? 0, tone: 'text-amber-700' },
              { label: 'In Progress Complaints', value: analytics?.totals.inProgress ?? 0, tone: 'text-[#0F766E]' },
              { label: 'Resolved Complaints', value: analytics?.totals.resolved ?? 0, tone: 'text-emerald-700' },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
                <div className={`mt-2 font-display text-3xl font-bold tabular-nums ${kpi.tone}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Complaints by Category */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[#0B1F3A] mb-4">Complaints by Category</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics?.byCategory ?? []} margin={{ top: 8, right: 12, left: -12, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="categoryName"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      angle={-22}
                      textAnchor="end"
                      interval={0}
                      height={56}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Complaints" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Monthly Complaint Trends */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[#0B1F3A] mb-4">Monthly Complaint Trends</h2>
              {analytics && analytics.monthlyTrends.length > 0 ? (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.monthlyTrends} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="submitted" name="Submitted" stroke="#0B1F3A" strokeWidth={2} />
                      <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#0F766E" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-72 flex items-center justify-center text-sm text-slate-500">
                  No monthly trend data yet. Data will populate automatically as complaints are submitted.
                </div>
              )}
            </div>

            {/* Complaints by Location */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[#0B1F3A] mb-4">Complaints by Location</h2>
              {analytics && analytics.byLocation.length > 0 ? (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.byLocation.slice(0, 10)}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis
                        type="category"
                        dataKey="locationName"
                        width={150}
                        tick={{ fontSize: 11, fill: '#0B1F3A' }}
                      />
                      <Tooltip />
                      <Bar dataKey="count" name="Complaints" fill="#0F766E" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-72 flex items-center justify-center text-sm text-slate-500">
                  No location reports recorded yet.
                </div>
              )}
            </div>

            {/* Worker-wise Assigned Complaints */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[#0B1F3A] mb-4">Worker-wise Assigned Complaints</h2>
              {analytics && analytics.byWorker.length > 0 ? (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.byWorker} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="workerName" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="assigned" name="Assigned" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="resolved" name="Resolved" fill="#15803D" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-72 flex items-center justify-center text-sm text-slate-500">
                  Create worker accounts and assign complaints to populate workload analytics.
                </div>
              )}
            </div>
          </div>

          {/* Most Reported Campus Locations Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-[#0B1F3A]">Most Reported Campus Locations</h2>
            </div>
            {analytics && analytics.mostReportedLocations.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6">Location ID</th>
                      <th className="py-3 px-6">Building Name</th>
                      <th className="py-3 px-6">Zone</th>
                      <th className="py-3 px-6 text-right">Complaint Count</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {analytics.mostReportedLocations.map((loc) => (
                      <tr key={loc.locationId}>
                        <td className="py-3 px-6 font-mono text-slate-500">{loc.locationId}</td>
                        <td className="py-3 px-6 font-semibold text-[#0B1F3A]">{loc.locationName}</td>
                        <td className="py-3 px-6 text-slate-600">{loc.locationGroup}</td>
                        <td className="py-3 px-6 text-right font-mono font-bold text-[#0F766E] tabular-nums">
                          {loc.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-slate-500">
                No reported buildings yet. Once students submit complaints, the top locations appear here automatically.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Complaint Detail & Worker Assignment Modal */}
      {selectedComplaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071529]/60">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="font-mono text-xs text-slate-500">{selectedComplaint.complaintId}</div>
                <h2 className="font-display text-xl font-bold text-[#0B1F3A] mt-0.5">
                  {selectedComplaint.title}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span>{selectedComplaint.categoryName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedComplaint.locationName}</span>
                  <span aria-hidden="true">·</span>
                  <StatusText status={selectedComplaint.status} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedComplaint(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close complaint details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <p className="text-slate-700 leading-relaxed">{selectedComplaint.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <div>
                  <span className="text-slate-500">Submitted by:</span>{' '}
                  <strong className="text-[#0B1F3A]">{selectedComplaint.studentName} ({selectedComplaint.studentRoll})</strong>
                </div>
                <div>
                  <span className="text-slate-500">Submitted at:</span>{' '}
                  <span className="text-[#0B1F3A] tabular-nums">{formatDateTime(selectedComplaint.submittedAt)}</span>
                </div>
                <div>
                  <span className="text-slate-500">Location ID:</span>{' '}
                  <span className="font-mono text-[#0B1F3A]">{selectedComplaint.locationId}</span>
                </div>
                <div>
                  <span className="text-slate-500">Recommended skill:</span>{' '}
                  <strong className="text-[#0F766E]">{selectedComplaint.recommendedSkill}</strong>
                </div>
              </div>
              {selectedComplaint.attachmentName && (
                <button
                  type="button"
                  onClick={() => api.downloadAttachment(selectedComplaint.complaintId, selectedComplaint.attachmentName!)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Download evidence: {selectedComplaint.attachmentName}</span>
                </button>
              )}
            </div>

            {/* Assign Worker Form */}
            <form onSubmit={handleAssignSubmit} className="border-t border-slate-200 pt-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#0B1F3A]">
                {selectedComplaint.assignedWorkerId ? 'Reassign Worker' : 'Assign Worker'}
              </h3>
              {assignError && (
                <div role="alert" className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                  {assignError}
                </div>
              )}
              {workers.length === 0 ? (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  No worker accounts exist yet. Create a worker account in Workers Management before assigning complaints.
                </p>
              ) : (
                <>
                  <select
                    value={assignWorkerId}
                    onChange={(e) => setAssignWorkerId(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B1F3A]"
                  >
                    <option value="">Select worker...</option>
                    {skillRecommendedWorkers.map((w) => (
                      <option key={w.workerId} value={String(w.workerId)}>
                        {w.fullName} — {w.skill} ({w.activeCount} active)
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={assignRemarks}
                    onChange={(e) => setAssignRemarks(e.target.value)}
                    placeholder="Optional instruction note for the assigned worker..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-[#0B1F3A]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedComplaint(null)}
                      className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={assignBusy}
                      className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D9488] disabled:opacity-60 cursor-pointer"
                    >
                      {assignBusy ? 'Saving...' : 'Save Assignment'}
                    </button>
                  </div>
                </>
              )}
            </form>

            {/* Activity History */}
            {selectedComplaint.updates.length > 0 && (
              <div className="border-t border-slate-200 pt-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-[#0B1F3A]">Update History</h3>
                <div className="divide-y divide-slate-100">
                  {selectedComplaint.updates.map((upd) => (
                    <div key={upd.updateId} className="py-2 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B1F3A]">
                          {upd.actorName} ({upd.actorRole}) · {upd.status}
                        </span>
                        <span className="text-slate-400 tabular-nums">{formatDateTime(upd.createdAt)}</span>
                      </div>
                      <p className="text-slate-600">{upd.remarks}</p>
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
