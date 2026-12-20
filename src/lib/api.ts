import type {
  AnalyticsSummary,
  AuthStatus,
  AuthUser,
  CampusLocation,
  ComplaintCategory,
  ComplaintRecord,
  ComplaintStatus,
  WorkerCreationResponse,
  WorkerRecord,
} from '../types';

// Keep auth bearer token strictly in JS memory — never localStorage or sessionStorage.
let activeToken: string | null = null;

export function setAuthToken(token: string | null): void {
  activeToken = token;
}

export function getAuthToken(): string | null {
  return activeToken;
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof payload?.error === 'string' ? payload.error : 'Request failed. Please try again.';
    throw new Error(message);
  }
  return payload as T;
}

export const api = {
  getAuthStatus: () => requestJson<AuthStatus>('/api/auth/status'),
  getLocations: () => requestJson<{ locations: CampusLocation[] }>('/api/reference/locations'),
  getCategories: () => requestJson<{ categories: ComplaintCategory[] }>('/api/reference/categories'),

  registerStudent: (data: { fullName: string; studentRoll: string; email: string; password: string }) =>
    requestJson<{ token: string; user: AuthUser }>('/api/auth/student/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  loginStudent: (data: { identifier: string; password: string }) =>
    requestJson<{ token: string; user: AuthUser }>('/api/auth/student/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  setupAdmin: (data: { fullName: string; email: string; password: string }) =>
    requestJson<{ token: string; user: AuthUser }>('/api/auth/admin/setup', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  loginAdmin: (data: { identifier: string; password: string }) =>
    requestJson<{ token: string; user: AuthUser }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  loginWorker: (data: { identifier: string; password: string }) =>
    requestJson<{ token: string; user: AuthUser }>('/api/auth/worker/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: () => requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Student
  submitComplaint: (data: {
    title: string;
    categoryId: string;
    description: string;
    locationId: string;
    attachment?: { name: string; base64: string };
  }) =>
    requestJson<{ complaint: ComplaintRecord }>('/api/student/complaints', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getStudentComplaints: () => requestJson<{ complaints: ComplaintRecord[] }>('/api/student/complaints'),

  // Admin
  getAdminComplaints: (filters?: { categoryId?: string; locationId?: string; status?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters?.categoryId) params.set('categoryId', filters.categoryId);
    if (filters?.locationId) params.set('locationId', filters.locationId);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.search) params.set('search', filters.search);
    const qs = params.toString();
    return requestJson<{ complaints: ComplaintRecord[] }>(`/api/admin/complaints${qs ? `?${qs}` : ''}`);
  },

  getAdminWorkers: () => requestJson<{ workers: WorkerRecord[] }>('/api/admin/workers'),

  createWorker: (data: { fullName: string; phone: string; email: string; skill: string; customPassword?: string }) =>
    requestJson<WorkerCreationResponse>('/api/admin/workers', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  resetWorkerPassword: (workerId: number) =>
    requestJson<{ workerId: number; username: string; fullName: string; generatedPassword: string }>(
      `/api/admin/workers/${workerId}/reset-password`,
      { method: 'POST' },
    ),

  assignComplaint: (complaintId: string, data: { workerId: number; remarks?: string }) =>
    requestJson<{ complaint: ComplaintRecord }>(`/api/admin/complaints/${encodeURIComponent(complaintId)}/assign`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateLocationCoordinates: (
    locationId: string,
    data: { latitude: number | null; longitude: number | null; coordinateSource?: string },
  ) =>
    requestJson<{ location: CampusLocation }>(
      `/api/admin/locations/${encodeURIComponent(locationId)}/coordinates`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      },
    ),

  importLocationCoordinates: (
    records: Array<{
      locationId?: string;
      buildingName?: string;
      latitude: number;
      longitude: number;
      coordinateSource?: string;
    }>,
  ) =>
    requestJson<{ updated: number; unmatched: string[]; locations: CampusLocation[] }>(
      '/api/admin/locations/import',
      {
        method: 'POST',
        body: JSON.stringify({ records }),
      },
    ),

  getAdminAnalytics: () => requestJson<AnalyticsSummary>('/api/admin/analytics'),

  // Worker
  getWorkerComplaints: () => requestJson<{ complaints: ComplaintRecord[] }>('/api/worker/complaints'),

  updateWorkerComplaint: (complaintId: string, data: { status: Exclude<ComplaintStatus, 'Pending'>; remarks: string }) =>
    requestJson<{ complaint: ComplaintRecord }>(
      `/api/worker/complaints/${encodeURIComponent(complaintId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      },
    ),

  // Authorized attachment download using in-memory Bearer token
  downloadAttachment: async (complaintId: string, filename: string) => {
    const headers = new Headers();
    if (activeToken) {
      headers.set('Authorization', `Bearer ${activeToken}`);
    }
    const response = await fetch(`/api/complaints/${encodeURIComponent(complaintId)}/attachment`, { headers });
    if (!response.ok) {
      throw new Error('Could not download evidence attachment.');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
