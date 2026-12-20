export type UserRole = 'student' | 'admin' | 'worker';

export type ComplaintStatus = 'Pending' | 'Assigned' | 'In Progress' | 'Resolved';

export type LocationGroup =
  | 'Boys Hostels'
  | 'Girls Hostels'
  | 'Department Blocks'
  | 'Other Campus Locations';

export type CoordinateVerificationStatus = 'verified' | 'pending_verification';

export interface AuthUser {
  id: number;
  role: UserRole;
  fullName: string;
  email: string;
  identifier: string;
  skill?: string;
}

export interface AuthStatus {
  adminConfigured: boolean;
  envPasscodeActive: boolean;
  hasAdmins: boolean;
}

export interface CampusLocation {
  locationId: string;
  buildingName: string;
  locationGroup: LocationGroup;
  latitude: number | null;
  longitude: number | null;
  verificationStatus: CoordinateVerificationStatus;
  coordinateSource: string;
  updatedAt: string;
}

export interface ComplaintCategory {
  categoryId: string;
  categoryName: string;
  recommendedSkill: string;
  description: string;
}

export interface ComplaintUpdateRecord {
  updateId: number;
  complaintId: string;
  actorRole: UserRole;
  actorName: string;
  status: ComplaintStatus;
  remarks: string;
  createdAt: string;
}

export interface ComplaintRecord {
  complaintId: string;
  studentId: number;
  studentName: string;
  studentRoll: string;
  title: string;
  description: string;
  categoryId: string;
  categoryName: string;
  recommendedSkill: string;
  locationId: string;
  locationName: string;
  locationGroup: LocationGroup;
  latitude: number | null;
  longitude: number | null;
  verificationStatus: CoordinateVerificationStatus;
  status: ComplaintStatus;
  assignedWorkerId: number | null;
  assignedWorkerName: string | null;
  assignedWorkerSkill: string | null;
  assignedAt: string | null;
  latestRemarks: string | null;
  attachmentName: string | null;
  attachmentMime: string | null;
  attachmentSize: number | null;
  submittedAt: string;
  updatedAt: string;
  updates: ComplaintUpdateRecord[];
}

export interface WorkerRecord {
  workerId: number;
  fullName: string;
  username: string;
  phone: string;
  email: string;
  skill: string;
  createdAt: string;
  assignedCount: number;
  activeCount: number;
  resolvedCount: number;
}

export interface WorkerCreationResponse {
  worker: WorkerRecord;
  generatedPassword: string;
}

export interface AnalyticsSummary {
  totals: {
    total: number;
    pending: number;
    assigned: number;
    inProgress: number;
    resolved: number;
  };
  byCategory: Array<{ categoryName: string; count: number }>;
  byLocation: Array<{ locationId: string; locationName: string; count: number }>;
  byWorker: Array<{ workerId: number; workerName: string; skill: string; assigned: number; resolved: number; active: number }>;
  monthlyTrends: Array<{ month: string; submitted: number; resolved: number }>;
  mostReportedLocations: Array<{ locationId: string; locationName: string; locationGroup: string; count: number }>;
}

export const WORKER_SKILLS = [
  'Electrician',
  'Plumber',
  'Network Technician',
  'Cleaning Worker',
  'Plumbing Worker',
  'Maintenance Worker',
  'General Maintenance',
] as const;

export const RGUKT_CAMPUS_CENTER: [number, number] = [18.8821, 77.9219];
export const RGUKT_OSM_WAY_REF = 'OpenStreetMap Way 572516268';

// Exact RGUKT Basar campus perimeter polygon from OpenStreetMap way/572516268
export const RGUKT_CAMPUS_BOUNDARY: Array<[number, number]> = [
  [18.885528, 77.924858],
  [18.884878, 77.923045],
  [18.884643, 77.92188],
  [18.884372, 77.920849],
  [18.884317, 77.920066],
  [18.884354, 77.918748],
  [18.884522, 77.917455],
  [18.884559, 77.917032],
  [18.884649, 77.916181],
  [18.884743, 77.915178],
  [18.883346, 77.914973],
  [18.880924, 77.914724],
  [18.880015, 77.914629],
  [18.87994, 77.914836],
  [18.877821, 77.914922],
  [18.877361, 77.91414],
  [18.872964, 77.914018],
  [18.87308, 77.916402],
  [18.874292, 77.91628],
  [18.874589, 77.918065],
  [18.874176, 77.918065],
  [18.874086, 77.920913],
  [18.875749, 77.921008],
  [18.875788, 77.920027],
  [18.87749, 77.920191],
  [18.877529, 77.919482],
  [18.879287, 77.919472],
  [18.878977, 77.922681],
  [18.878927, 77.923462],
  [18.878937, 77.925616],
  [18.878947, 77.925922],
  [18.879037, 77.926692],
  [18.879237, 77.927452],
  [18.881552, 77.926548],
  [18.885528, 77.924858],
];
