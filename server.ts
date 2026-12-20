import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { UPLOAD_DIR, db, generateNextComplaintId, initDatabase } from './server/db.ts';
import {
  createSessionToken,
  generateSecurePassword,
  hashPassword,
  hashSessionToken,
  resolveConfinedPath,
  timingSafeStringEqual,
  validateBase64Attachment,
  verifyPassword,
} from './server/security.ts';

dotenv.config();
initDatabase();

const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

interface AuthenticatedUser {
  id: number;
  role: 'student' | 'admin' | 'worker';
  fullName: string;
  email: string;
  identifier: string;
  skill?: string;
  tokenHash: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

const app = express();
app.use(express.json({ limit: '4mb' }));

// Security headers for iframe-compatible SPA hosting.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function hasEnvAdminPasscode(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

function getAdminCount(): number {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM Admins').get() as { cnt: number };
  return Number(row?.cnt ?? 0);
}

function issueSession(user: Omit<AuthenticatedUser, 'tokenHash'>): string {
  const { rawToken, tokenHash } = createSessionToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS);

  db.prepare(`
    INSERT INTO Sessions (
      token_hash, user_role, user_id, user_name, user_email, user_identifier, user_skill, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    tokenHash,
    user.role,
    user.id,
    user.fullName,
    user.email,
    user.identifier,
    user.skill ?? null,
    expires.toISOString(),
    now.toISOString(),
  );

  return rawToken;
}

function requireAuth(allowedRoles?: Array<'student' | 'admin' | 'worker'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rawToken = authHeader.slice(7).trim();
    if (!rawToken || rawToken.length < 16) {
      res.status(401).json({ error: 'Invalid session token.' });
      return;
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = db.prepare(`
      SELECT token_hash, user_role, user_id, user_name, user_email, user_identifier, user_skill, expires_at
      FROM Sessions
      WHERE token_hash = ?
    `).get(tokenHash) as
      | {
          token_hash: string;
          user_role: 'student' | 'admin' | 'worker';
          user_id: number;
          user_name: string;
          user_email: string;
          user_identifier: string;
          user_skill: string | null;
          expires_at: string;
        }
      | undefined;

    if (!session) {
      res.status(401).json({ error: 'Session expired or invalid.' });
      return;
    }

    if (new Date(session.expires_at).getTime() < Date.now()) {
      db.prepare('DELETE FROM Sessions WHERE token_hash = ?').run(tokenHash);
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    if (allowedRoles && !allowedRoles.includes(session.user_role)) {
      res.status(403).json({ error: 'You do not have permission to access this resource.' });
      return;
    }

    req.authUser = {
      id: session.user_id,
      role: session.user_role,
      fullName: session.user_name,
      email: session.user_email,
      identifier: session.user_identifier,
      skill: session.user_skill ?? undefined,
      tokenHash: session.token_hash,
    };
    next();
  };
}

function mapLocationRow(row: Record<string, unknown>) {
  return {
    locationId: String(row.location_id),
    buildingName: String(row.building_name),
    locationGroup: String(row.location_group),
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
    verificationStatus: String(row.verification_status),
    coordinateSource: String(row.coordinate_source),
    updatedAt: String(row.updated_at),
  };
}

function mapCategoryRow(row: Record<string, unknown>) {
  return {
    categoryId: String(row.category_id),
    categoryName: String(row.category_name),
    recommendedSkill: String(row.recommended_skill),
    description: String(row.description),
  };
}

function getUpdatesForComplaints(complaintIds: string[]) {
  if (complaintIds.length === 0) {
    return new Map<string, Array<Record<string, unknown>>>();
  }
  const placeholders = complaintIds.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT
      u.update_id,
      u.complaint_id,
      u.actor_role,
      u.status,
      u.remarks,
      u.created_at,
      COALESCE(w.full_name, a.full_name, 'Auto-Dispatch') AS actor_name
    FROM Complaint_Updates u
    LEFT JOIN Workers w ON u.worker_id = w.worker_id
    LEFT JOIN Admins a ON u.admin_id = a.admin_id
    WHERE u.complaint_id IN (${placeholders})
    ORDER BY u.update_id DESC
  `).all(...complaintIds) as Array<Record<string, unknown>>;

  const grouped = new Map<string, Array<Record<string, unknown>>>();
  for (const row of rows) {
    const cid = String(row.complaint_id);
    const list = grouped.get(cid) ?? [];
    list.push({
      updateId: Number(row.update_id),
      complaintId: cid,
      actorRole: String(row.actor_role),
      actorName: String(row.actor_name),
      status: String(row.status),
      remarks: String(row.remarks),
      createdAt: String(row.created_at),
    });
    grouped.set(cid, list);
  }
  return grouped;
}

function mapComplaintRows(rows: Array<Record<string, unknown>>) {
  const ids = rows.map((r) => String(r.complaint_id));
  const updatesMap = getUpdatesForComplaints(ids);

  return rows.map((row) => {
    const complaintId = String(row.complaint_id);
    const updates = updatesMap.get(complaintId) ?? [];
    const latestWorkerUpdate = updates.find((u) => u.actorRole === 'worker' && String(u.remarks).trim().length > 0);
    const latestAnyUpdate = updates.find((u) => String(u.remarks).trim().length > 0);

    return {
      complaintId,
      studentId: Number(row.student_id),
      studentName: String(row.student_name),
      studentRoll: String(row.student_roll),
      title: String(row.title),
      description: String(row.description),
      categoryId: String(row.category_id),
      categoryName: String(row.category_name),
      recommendedSkill: String(row.recommended_skill),
      locationId: String(row.location_id),
      locationName: String(row.location_name),
      locationGroup: String(row.location_group),
      latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
      longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
      verificationStatus: String(row.verification_status),
      status: String(row.status),
      assignedWorkerId: row.assigned_worker_id === null || row.assigned_worker_id === undefined ? null : Number(row.assigned_worker_id),
      assignedWorkerName: row.assigned_worker_name ? String(row.assigned_worker_name) : null,
      assignedWorkerSkill: row.assigned_worker_skill ? String(row.assigned_worker_skill) : null,
      assignedAt: row.assigned_at ? String(row.assigned_at) : null,
      latestRemarks: latestWorkerUpdate ? String(latestWorkerUpdate.remarks) : latestAnyUpdate ? String(latestAnyUpdate.remarks) : null,
      attachmentName: row.attachment_name ? String(row.attachment_name) : null,
      attachmentMime: row.attachment_mime ? String(row.attachment_mime) : null,
      attachmentSize: row.attachment_size === null || row.attachment_size === undefined ? null : Number(row.attachment_size),
      submittedAt: String(row.submitted_at),
      updatedAt: String(row.updated_at),
      updates,
    };
  });
}

const COMPLAINT_BASE_SELECT = `
  SELECT
    c.complaint_id,
    c.student_id,
    s.full_name AS student_name,
    s.student_roll,
    c.title,
    c.description,
    c.category_id,
    cat.category_name,
    cat.recommended_skill,
    c.location_id,
    c.location_name,
    loc.location_group,
    loc.latitude,
    loc.longitude,
    loc.verification_status,
    c.status,
    c.attachment_name,
    c.attachment_mime,
    c.attachment_size,
    c.submitted_at,
    c.updated_at,
    wa.worker_id AS assigned_worker_id,
    wa.assigned_at,
    w.full_name AS assigned_worker_name,
    w.skill AS assigned_worker_skill
  FROM Complaints c
  JOIN Students s ON c.student_id = s.student_id
  JOIN Complaint_Categories cat ON c.category_id = cat.category_id
  JOIN Campus_Locations loc ON c.location_id = loc.location_id
  LEFT JOIN Worker_Assignments wa ON c.complaint_id = wa.complaint_id
  LEFT JOIN Workers w ON wa.worker_id = w.worker_id
`;

function mapWorkerRow(row: Record<string, unknown>) {
  return {
    workerId: Number(row.worker_id),
    fullName: String(row.full_name),
    username: String(row.username),
    phone: String(row.phone),
    email: String(row.email),
    skill: String(row.skill),
    createdAt: String(row.created_at),
    assignedCount: Number(row.assigned_count ?? 0),
    activeCount: Number(row.active_count ?? 0),
    resolvedCount: Number(row.resolved_count ?? 0),
  };
}

function getCompatibleSkills(categoryId: string, recommendedSkill: string): string[] {
  const norm = recommendedSkill.trim().toLowerCase();
  if (categoryId === 'CAT-PLUM' || categoryId === 'CAT-WATR' || norm === 'plumber' || norm === 'plumbing worker') {
    return ['plumber', 'plumbing worker'];
  }
  return [norm];
}

function autoAssignComplaintIfMatched(complaintId: string): boolean {
  const complaint = db.prepare(`
    SELECT c.complaint_id, c.category_id, c.status, cat.recommended_skill
    FROM Complaints c
    JOIN Complaint_Categories cat ON c.category_id = cat.category_id
    LEFT JOIN Worker_Assignments wa ON c.complaint_id = wa.complaint_id
    WHERE c.complaint_id = ? AND wa.assignment_id IS NULL AND c.status = 'Pending'
  `).get(complaintId) as
    | { complaint_id: string; category_id: string; status: string; recommended_skill: string }
    | undefined;

  if (!complaint) {
    return false;
  }

  const skills = getCompatibleSkills(complaint.category_id, complaint.recommended_skill);
  const placeholders = skills.map(() => '?').join(',');

  // Select the matching worker with the fewest active assigned tasks (load-balanced).
  const matchedWorker = db.prepare(`
    SELECT
      w.worker_id,
      w.full_name,
      w.skill,
      SUM(CASE WHEN c.status IN ('Assigned', 'In Progress') THEN 1 ELSE 0 END) AS active_load
    FROM Workers w
    LEFT JOIN Worker_Assignments wa ON w.worker_id = wa.worker_id
    LEFT JOIN Complaints c ON wa.complaint_id = c.complaint_id
    WHERE lower(w.skill) IN (${placeholders})
    GROUP BY w.worker_id
    ORDER BY active_load ASC, w.worker_id ASC
    LIMIT 1
  `).get(...skills) as { worker_id: number; full_name: string; skill: string } | undefined;

  if (!matchedWorker) {
    return false;
  }

  const now = new Date().toISOString();
  const remarks = `Automatically assigned to ${matchedWorker.full_name} (${matchedWorker.skill}) based on category match.`;

  try {
    db.exec('BEGIN IMMEDIATE');
    const stillUnassigned = db
      .prepare('SELECT 1 FROM Worker_Assignments WHERE complaint_id = ?')
      .get(complaintId);
    if (stillUnassigned) {
      db.exec('ROLLBACK');
      return false;
    }

    db.prepare(`
      INSERT INTO Worker_Assignments (complaint_id, worker_id, assigned_by_admin_id, assigned_at)
      VALUES (?, ?, NULL, ?)
    `).run(complaintId, matchedWorker.worker_id, now);

    db.prepare(`
      UPDATE Complaints SET status = 'Assigned', updated_at = ? WHERE complaint_id = ?
    `).run(now, complaintId);

    db.prepare(`
      INSERT INTO Complaint_Updates (complaint_id, worker_id, admin_id, actor_role, status, remarks, created_at)
      VALUES (?, NULL, NULL, 'admin', 'Assigned', ?, ?)
    `).run(complaintId, remarks, now);

    db.exec('COMMIT');
    return true;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    return false;
  }
}

function autoAssignUnassignedComplaints(): number {
  const pendingRows = db.prepare(`
    SELECT c.complaint_id
    FROM Complaints c
    LEFT JOIN Worker_Assignments wa ON c.complaint_id = wa.complaint_id
    WHERE wa.assignment_id IS NULL AND c.status = 'Pending'
    ORDER BY c.submitted_at ASC, c.complaint_id ASC
  `).all() as Array<{ complaint_id: string }>;

  let count = 0;
  for (const row of pendingRows) {
    if (autoAssignComplaintIfMatched(row.complaint_id)) {
      count += 1;
    }
  }
  return count;
}

// Run once at boot so any existing pending complaints match available workers right away.
autoAssignUnassignedComplaints();

// =========================================================================
// Public Reference & Auth Status Endpoints
// =========================================================================

app.get('/api/auth/status', (_req, res) => {
  const hasAdmins = getAdminCount() > 0;
  const envPasscodeActive = hasEnvAdminPasscode();
  res.json({
    adminConfigured: hasAdmins || envPasscodeActive,
    envPasscodeActive,
    hasAdmins,
  });
});

app.get('/api/reference/locations', (_req, res) => {
  const rows = db.prepare(`
    SELECT location_id, building_name, location_group, latitude, longitude,
           verification_status, coordinate_source, updated_at
    FROM Campus_Locations
    ORDER BY
      CASE location_group
        WHEN 'Boys Hostels' THEN 1
        WHEN 'Girls Hostels' THEN 2
        WHEN 'Department Blocks' THEN 3
        ELSE 4
      END,
      location_id ASC
  `).all() as Array<Record<string, unknown>>;
  res.json({ locations: rows.map(mapLocationRow) });
});

app.get('/api/reference/categories', (_req, res) => {
  const rows = db.prepare(`
    SELECT category_id, category_name, recommended_skill, description
    FROM Complaint_Categories
    ORDER BY
      CASE category_id
        WHEN 'CAT-OTHR' THEN 2
        ELSE 1
      END,
      category_name ASC
  `).all() as Array<Record<string, unknown>>;
  res.json({ categories: rows.map(mapCategoryRow) });
});

app.get('/api/auth/me', requireAuth(), (req, res) => {
  const u = req.authUser!;
  res.json({
    user: {
      id: u.id,
      role: u.role,
      fullName: u.fullName,
      email: u.email,
      identifier: u.identifier,
      skill: u.skill,
    },
  });
});

app.post('/api/auth/logout', requireAuth(), (req, res) => {
  db.prepare('DELETE FROM Sessions WHERE token_hash = ?').run(req.authUser!.tokenHash);
  res.json({ ok: true });
});

// =========================================================================
// Student Authentication
// =========================================================================

const studentRegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(80),
  studentRoll: z.string().trim().min(3, 'University ID is required.').max(30),
  email: z.string().trim().email('Valid email address is required.').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

app.post('/api/auth/student/register', (req, res) => {
  const parsed = studentRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const studentRoll = parsed.data.studentRoll.toUpperCase();

  const existing = db.prepare(`
    SELECT student_id FROM Students WHERE lower(email) = ? OR upper(student_roll) = ?
  `).get(email, studentRoll);

  if (existing) {
    res.status(409).json({ error: 'A student account with this email or University ID already exists.' });
    return;
  }

  const passwordHash = hashPassword(parsed.data.password);
  const now = new Date().toISOString();

  const result = db.prepare(`
    INSERT INTO Students (full_name, student_roll, email, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(parsed.data.fullName, studentRoll, email, passwordHash, now);

  const userId = Number(result.lastInsertRowid);
  const user = {
    id: userId,
    role: 'student' as const,
    fullName: parsed.data.fullName,
    email,
    identifier: studentRoll,
  };
  const token = issueSession(user);
  res.status(201).json({ token, user });
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Account email or ID is required.').max(120),
  password: z.string().min(1, 'Password is required.').max(128),
});

app.post('/api/auth/student/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' });
    return;
  }

  const idNorm = parsed.data.identifier.toLowerCase();
  const row = db.prepare(`
    SELECT student_id, full_name, student_roll, email, password_hash
    FROM Students
    WHERE lower(email) = ? OR lower(student_roll) = ?
  `).get(idNorm, idNorm) as
    | {
        student_id: number;
        full_name: string;
        student_roll: string;
        email: string;
        password_hash: string;
      }
    | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid University ID/email or password.' });
    return;
  }

  const user = {
    id: row.student_id,
    role: 'student' as const,
    fullName: row.full_name,
    email: row.email,
    identifier: row.student_roll,
  };
  const token = issueSession(user);
  res.json({ token, user });
});

// =========================================================================
// Admin Authentication (with one-time first-run setup when unset)
// =========================================================================

const adminSetupSchema = z.object({
  fullName: z.string().trim().min(2, 'Administrator name is required.').max(80),
  email: z.string().trim().email('Valid administrator email is required.').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

app.post('/api/auth/admin/setup', (req, res) => {
  if (hasEnvAdminPasscode() || getAdminCount() > 0) {
    res.status(403).json({ error: 'Administrator setup is already completed.' });
    return;
  }

  const parsed = adminSetupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid setup data.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const passwordHash = hashPassword(parsed.data.password);
  const now = new Date().toISOString();

  let userId = 0;
  try {
    db.exec('BEGIN IMMEDIATE');
    if (getAdminCount() > 0) {
      db.exec('ROLLBACK');
      res.status(403).json({ error: 'Administrator setup is already completed.' });
      return;
    }
    const result = db.prepare(`
      INSERT INTO Admins (full_name, email, password_hash, created_at)
      VALUES (?, ?, ?, ?)
    `).run(parsed.data.fullName, email, passwordHash, now);
    userId = Number(result.lastInsertRowid);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }

  const user = {
    id: userId,
    role: 'admin' as const,
    fullName: parsed.data.fullName,
    email,
    identifier: 'ADMIN',
  };
  const token = issueSession(user);
  res.status(201).json({ token, user });
});

app.post('/api/auth/admin/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' });
    return;
  }

  const emailNorm = parsed.data.identifier.toLowerCase();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const envEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@rgukt.ac.in').toLowerCase();

  // Configured server environment passcode overrides any claimed fallback hash.
  if (envPasscode && timingSafeStringEqual(parsed.data.password, envPasscode) && emailNorm === envEmail) {
    let existing = db.prepare(`
      SELECT admin_id, full_name, email FROM Admins WHERE lower(email) = ?
    `).get(envEmail) as { admin_id: number; full_name: string; email: string } | undefined;

    if (!existing) {
      const now = new Date().toISOString();
      const inserted = db.prepare(`
        INSERT INTO Admins (full_name, email, password_hash, created_at)
        VALUES (?, ?, ?, ?)
      `).run('Campus Administrator', envEmail, hashPassword(envPasscode), now);
      existing = {
        admin_id: Number(inserted.lastInsertRowid),
        full_name: 'Campus Administrator',
        email: envEmail,
      };
    }

    const user = {
      id: existing.admin_id,
      role: 'admin' as const,
      fullName: existing.full_name,
      email: existing.email,
      identifier: 'ADMIN',
    };
    const token = issueSession(user);
    res.json({ token, user });
    return;
  }

  const row = db.prepare(`
    SELECT admin_id, full_name, email, password_hash FROM Admins WHERE lower(email) = ?
  `).get(emailNorm) as
    | { admin_id: number; full_name: string; email: string; password_hash: string }
    | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid administrator email or password.' });
    return;
  }

  const user = {
    id: row.admin_id,
    role: 'admin' as const,
    fullName: row.full_name,
    email: row.email,
    identifier: 'ADMIN',
  };
  const token = issueSession(user);
  res.json({ token, user });
});

// =========================================================================
// Worker Authentication
// =========================================================================

app.post('/api/auth/worker/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' });
    return;
  }

  const idNorm = parsed.data.identifier.toLowerCase();
  const row = db.prepare(`
    SELECT worker_id, full_name, username, email, skill, password_hash
    FROM Workers
    WHERE lower(email) = ? OR lower(username) = ?
  `).get(idNorm, idNorm) as
    | {
        worker_id: number;
        full_name: string;
        username: string;
        email: string;
        skill: string;
        password_hash: string;
      }
    | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid worker email/username or password.' });
    return;
  }

  // Ensure any previously pending complaints matching this worker's skill are assigned immediately.
  autoAssignUnassignedComplaints();

  const user = {
    id: row.worker_id,
    role: 'worker' as const,
    fullName: row.full_name,
    email: row.email,
    identifier: row.username,
    skill: row.skill,
  };
  const token = issueSession(user);
  res.json({ token, user });
});

// =========================================================================
// Student Endpoints (Strictly Student-scoped)
// =========================================================================

const createComplaintSchema = z.object({
  title: z.string().trim().min(4, 'Complaint title must be at least 4 characters.').max(120),
  categoryId: z.string().trim().min(1, 'Select a problem category.').max(30),
  description: z.string().trim().min(10, 'Describe the problem in at least 10 characters.').max(2000),
  locationId: z.string().trim().min(1, 'Select an exact campus building.').max(30),
  attachment: z
    .object({
      name: z.string().trim().min(1).max(160),
      base64: z.string().min(1),
    })
    .optional(),
});

app.post('/api/student/complaints', requireAuth(['student']), (req, res) => {
  const parsed = createComplaintSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid complaint submission.' });
    return;
  }

  const category = db.prepare(`
    SELECT category_id, category_name FROM Complaint_Categories WHERE category_id = ?
  `).get(parsed.data.categoryId) as { category_id: string; category_name: string } | undefined;

  if (!category) {
    res.status(400).json({ error: 'Selected problem category does not exist.' });
    return;
  }

  const location = db.prepare(`
    SELECT location_id, building_name FROM Campus_Locations WHERE location_id = ?
  `).get(parsed.data.locationId) as { location_id: string; building_name: string } | undefined;

  if (!location) {
    res.status(400).json({ error: 'Selected campus location does not exist.' });
    return;
  }

  let attachmentMeta: {
    name: string;
    mime: string;
    size: number;
    storageKey: string;
    fullPath: string;
    buffer: Buffer;
  } | null = null;

  if (parsed.data.attachment) {
    try {
      const validated = validateBase64Attachment(
        parsed.data.attachment.name,
        parsed.data.attachment.base64,
      );
      const storageKey = `${crypto.randomUUID()}.${validated.ext}`;
      const confined = resolveConfinedPath(UPLOAD_DIR, storageKey);
      if (!confined) {
        res.status(400).json({ error: 'Invalid attachment destination.' });
        return;
      }
      attachmentMeta = {
        name: validated.originalName,
        mime: validated.mime,
        size: validated.size,
        storageKey,
        fullPath: confined,
        buffer: validated.buffer,
      };
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid attachment.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const complaintId = generateNextComplaintId();

  if (attachmentMeta) {
    fs.writeFileSync(attachmentMeta.fullPath, attachmentMeta.buffer);
  }

  db.prepare(`
    INSERT INTO Complaints (
      complaint_id, student_id, title, description, category_id, location_id, location_name,
      status, attachment_name, attachment_mime, attachment_size, attachment_storage_key,
      submitted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?)
  `).run(
    complaintId,
    req.authUser!.id,
    parsed.data.title,
    parsed.data.description,
    category.category_id,
    location.location_id,
    location.building_name,
    attachmentMeta?.name ?? null,
    attachmentMeta?.mime ?? null,
    attachmentMeta?.size ?? null,
    attachmentMeta?.storageKey ?? null,
    now,
    now,
  );

  // Automatically dispatch to a matching skilled worker if one is available.
  autoAssignComplaintIfMatched(complaintId);

  const createdRow = db.prepare(`
    ${COMPLAINT_BASE_SELECT}
    WHERE c.complaint_id = ?
  `).get(complaintId) as Record<string, unknown>;

  res.status(201).json({ complaint: mapComplaintRows([createdRow])[0] });
});

app.get('/api/student/complaints', requireAuth(['student']), (req, res) => {
  const rows = db.prepare(`
    ${COMPLAINT_BASE_SELECT}
    WHERE c.student_id = ?
    ORDER BY c.submitted_at DESC, c.complaint_id DESC
  `).all(req.authUser!.id) as Array<Record<string, unknown>>;

  res.json({ complaints: mapComplaintRows(rows) });
});

// =========================================================================
// Authorized Attachment Download (Owner Student, Assigned Worker, or Admin)
// =========================================================================

app.get('/api/complaints/:complaintId/attachment', requireAuth(), (req, res) => {
  const complaintId = String(req.params.complaintId);
  const row = db.prepare(`
    SELECT c.complaint_id, c.student_id, c.attachment_name, c.attachment_mime, c.attachment_storage_key,
           wa.worker_id AS assigned_worker_id
    FROM Complaints c
    LEFT JOIN Worker_Assignments wa ON c.complaint_id = wa.complaint_id
    WHERE c.complaint_id = ?
  `).get(complaintId) as
    | {
        complaint_id: string;
        student_id: number;
        attachment_name: string | null;
        attachment_mime: string | null;
        attachment_storage_key: string | null;
        assigned_worker_id: number | null;
      }
    | undefined;

  if (!row || !row.attachment_storage_key || !row.attachment_mime || !row.attachment_name) {
    res.status(404).json({ error: 'Attachment not found.' });
    return;
  }

  const user = req.authUser!;
  const isAllowed =
    user.role === 'admin' ||
    (user.role === 'student' && row.student_id === user.id) ||
    (user.role === 'worker' && row.assigned_worker_id === user.id);

  if (!isAllowed) {
    res.status(403).json({ error: 'Not authorized to download this attachment.' });
    return;
  }

  const resolved = resolveConfinedPath(UPLOAD_DIR, row.attachment_storage_key);
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Attachment file is unavailable.' });
    return;
  }

  res.setHeader('Content-Type', row.attachment_mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${row.attachment_name.replace(/"/g, '')}"`);
  fs.createReadStream(resolved).pipe(res);
});

// =========================================================================
// Admin Endpoints (Complaints, Workers, Assignments, Locations, Analytics)
// =========================================================================

app.get('/api/admin/complaints', requireAuth(['admin']), (req, res) => {
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';
  const locationId = typeof req.query.locationId === 'string' ? req.query.locationId.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (categoryId) {
    clauses.push('c.category_id = ?');
    params.push(categoryId);
  }
  if (locationId) {
    clauses.push('c.location_id = ?');
    params.push(locationId);
  }
  if (status) {
    clauses.push('c.status = ?');
    params.push(status);
  }
  if (search) {
    clauses.push(`(
      lower(c.complaint_id) LIKE ? OR
      lower(c.title) LIKE ? OR
      lower(c.description) LIKE ? OR
      lower(c.location_name) LIKE ? OR
      lower(s.full_name) LIKE ? OR
      lower(s.student_roll) LIKE ? OR
      lower(cat.category_name) LIKE ?
    )`);
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`
    ${COMPLAINT_BASE_SELECT}
    ${whereSql}
    ORDER BY c.submitted_at DESC, c.complaint_id DESC
  `).all(...params) as Array<Record<string, unknown>>;

  res.json({ complaints: mapComplaintRows(rows) });
});

app.get('/api/admin/workers', requireAuth(['admin']), (_req, res) => {
  const rows = db.prepare(`
    SELECT
      w.worker_id,
      w.full_name,
      w.username,
      w.phone,
      w.email,
      w.skill,
      w.created_at,
      COUNT(wa.assignment_id) AS assigned_count,
      SUM(CASE WHEN c.status IN ('Assigned', 'In Progress') THEN 1 ELSE 0 END) AS active_count,
      SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_count
    FROM Workers w
    LEFT JOIN Worker_Assignments wa ON w.worker_id = wa.worker_id
    LEFT JOIN Complaints c ON wa.complaint_id = c.complaint_id
    GROUP BY w.worker_id
    ORDER BY w.created_at DESC, w.worker_id DESC
  `).all() as Array<Record<string, unknown>>;

  res.json({ workers: rows.map(mapWorkerRow) });
});

const createWorkerSchema = z.object({
  fullName: z.string().trim().min(2, 'Worker name is required.').max(80),
  phone: z.string().trim().min(7, 'Enter a valid contact phone number.').max(25),
  email: z.string().trim().email('Enter a valid email address.').max(120),
  skill: z.string().trim().min(2, 'Select a worker skill.').max(60),
  customPassword: z.string().min(8).max(128).optional().or(z.literal('')),
});

app.post('/api/admin/workers', requireAuth(['admin']), (req, res) => {
  const parsed = createWorkerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid worker details.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existingEmail = db.prepare('SELECT worker_id FROM Workers WHERE lower(email) = ?').get(email);
  if (existingEmail) {
    res.status(409).json({ error: 'A worker account with this email already exists.' });
    return;
  }

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM Workers').get() as { cnt: number };
  let seq = Number(countRow?.cnt ?? 0) + 1;
  let username = `WRK-${String(seq).padStart(3, '0')}`;
  while (db.prepare('SELECT 1 FROM Workers WHERE username = ?').get(username)) {
    seq += 1;
    username = `WRK-${String(seq).padStart(3, '0')}`;
  }

  const plainPassword =
    parsed.data.customPassword && parsed.data.customPassword.trim().length >= 8
      ? parsed.data.customPassword.trim()
      : generateSecurePassword(12);

  const passwordHash = hashPassword(plainPassword);
  const now = new Date().toISOString();

  const result = db.prepare(`
    INSERT INTO Workers (full_name, username, phone, email, skill, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    parsed.data.fullName,
    username,
    parsed.data.phone,
    email,
    parsed.data.skill,
    passwordHash,
    now,
  );

  const workerId = Number(result.lastInsertRowid);

  // Immediately assign any existing pending complaints that match this new worker's skill.
  autoAssignUnassignedComplaints();

  const workerRow = db.prepare(`
    SELECT
      w.worker_id,
      w.full_name,
      w.username,
      w.phone,
      w.email,
      w.skill,
      w.created_at,
      COUNT(wa.assignment_id) AS assigned_count,
      SUM(CASE WHEN c.status IN ('Assigned', 'In Progress') THEN 1 ELSE 0 END) AS active_count,
      SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_count
    FROM Workers w
    LEFT JOIN Worker_Assignments wa ON w.worker_id = wa.worker_id
    LEFT JOIN Complaints c ON wa.complaint_id = c.complaint_id
    WHERE w.worker_id = ?
    GROUP BY w.worker_id
  `).get(workerId) as Record<string, unknown>;

  res.status(201).json({
    worker: mapWorkerRow(workerRow),
    generatedPassword: plainPassword,
  });
});

app.post('/api/admin/workers/:workerId/reset-password', requireAuth(['admin']), (req, res) => {
  const workerId = Number(req.params.workerId);
  if (!Number.isInteger(workerId) || workerId <= 0) {
    res.status(400).json({ error: 'Invalid worker ID.' });
    return;
  }

  const worker = db.prepare('SELECT worker_id, username, full_name FROM Workers WHERE worker_id = ?').get(workerId) as
    | { worker_id: number; username: string; full_name: string }
    | undefined;
  if (!worker) {
    res.status(404).json({ error: 'Worker account not found.' });
    return;
  }

  const newPassword = generateSecurePassword(12);
  db.prepare('UPDATE Workers SET password_hash = ? WHERE worker_id = ?').run(
    hashPassword(newPassword),
    workerId,
  );
  // Invalidate active sessions for that worker so the reset takes effect immediately.
  db.prepare("DELETE FROM Sessions WHERE user_role = 'worker' AND user_id = ?").run(workerId);

  res.json({
    workerId,
    username: worker.username,
    fullName: worker.full_name,
    generatedPassword: newPassword,
  });
});

const assignComplaintSchema = z.object({
  workerId: z.number().int().positive('Select a valid worker.'),
  remarks: z.string().trim().max(500).optional(),
});

app.post('/api/admin/complaints/:complaintId/assign', requireAuth(['admin']), (req, res) => {
  const complaintId = String(req.params.complaintId);
  const parsed = assignComplaintSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid assignment payload.' });
    return;
  }

  const complaint = db.prepare(`
    SELECT complaint_id, status FROM Complaints WHERE complaint_id = ?
  `).get(complaintId) as { complaint_id: string; status: string } | undefined;

  if (!complaint) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }

  const worker = db.prepare(`
    SELECT worker_id, full_name, skill FROM Workers WHERE worker_id = ?
  `).get(parsed.data.workerId) as { worker_id: number; full_name: string; skill: string } | undefined;

  if (!worker) {
    res.status(404).json({ error: 'Worker account not found.' });
    return;
  }

  const now = new Date().toISOString();
  const nextStatus = complaint.status === 'Pending' ? 'Assigned' : complaint.status;
  const remarks =
    parsed.data.remarks && parsed.data.remarks.length > 0
      ? parsed.data.remarks
      : `Assigned to ${worker.full_name} (${worker.skill}).`;

  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare(`
      INSERT INTO Worker_Assignments (complaint_id, worker_id, assigned_by_admin_id, assigned_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(complaint_id) DO UPDATE SET
        worker_id = excluded.worker_id,
        assigned_by_admin_id = excluded.assigned_by_admin_id,
        assigned_at = excluded.assigned_at
    `).run(complaintId, worker.worker_id, req.authUser!.id, now);

    db.prepare(`
      UPDATE Complaints SET status = ?, updated_at = ? WHERE complaint_id = ?
    `).run(nextStatus, now, complaintId);

    db.prepare(`
      INSERT INTO Complaint_Updates (complaint_id, worker_id, admin_id, actor_role, status, remarks, created_at)
      VALUES (?, NULL, ?, 'admin', ?, ?, ?)
    `).run(complaintId, req.authUser!.id, nextStatus, remarks, now);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }

  const updatedRow = db.prepare(`
    ${COMPLAINT_BASE_SELECT}
    WHERE c.complaint_id = ?
  `).get(complaintId) as Record<string, unknown>;

  res.json({ complaint: mapComplaintRows([updatedRow])[0] });
});

// Admin Coordinate Verification & Import Endpoints
const updateCoordSchema = z.object({
  latitude: z.number().min(18.80, 'Latitude must be within the RGUKT Basar region (18.80–18.96).').max(18.96).nullable(),
  longitude: z.number().min(77.85, 'Longitude must be within the RGUKT Basar region (77.85–79.00).').max(79.00).nullable(),
  coordinateSource: z.string().trim().min(2).max(160).optional(),
});

app.patch('/api/admin/locations/:locationId/coordinates', requireAuth(['admin']), (req, res) => {
  const locationId = String(req.params.locationId);
  const parsed = updateCoordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid coordinates.' });
    return;
  }

  const existing = db.prepare(`
    SELECT location_id FROM Campus_Locations WHERE location_id = ?
  `).get(locationId);
  if (!existing) {
    res.status(404).json({ error: 'Campus location not found.' });
    return;
  }

  const clearing = parsed.data.latitude === null || parsed.data.longitude === null;
  if ((parsed.data.latitude === null) !== (parsed.data.longitude === null)) {
    res.status(400).json({ error: 'Provide both latitude and longitude, or clear both.' });
    return;
  }

  const now = new Date().toISOString();
  const status = clearing ? 'pending_verification' : 'verified';
  const source = clearing
    ? 'Pending verified campus survey or OpenStreetMap export'
    : parsed.data.coordinateSource || 'Admin OpenStreetMap building pin';

  db.prepare(`
    UPDATE Campus_Locations
    SET latitude = ?, longitude = ?, verification_status = ?, coordinate_source = ?, updated_at = ?
    WHERE location_id = ?
  `).run(
    clearing ? null : Number(parsed.data.latitude!.toFixed(6)),
    clearing ? null : Number(parsed.data.longitude!.toFixed(6)),
    status,
    source,
    now,
    locationId,
  );

  const row = db.prepare(`
    SELECT location_id, building_name, location_group, latitude, longitude,
           verification_status, coordinate_source, updated_at
    FROM Campus_Locations WHERE location_id = ?
  `).get(locationId) as Record<string, unknown>;

  res.json({ location: mapLocationRow(row) });
});

const importLocationsSchema = z.object({
  records: z
    .array(
      z.object({
        locationId: z.string().trim().optional(),
        buildingName: z.string().trim().optional(),
        latitude: z.number().min(18.80).max(18.96),
        longitude: z.number().min(77.85).max(79.00),
        coordinateSource: z.string().trim().min(2).max(160).optional(),
      }),
    )
    .min(1)
    .max(100),
});

app.post('/api/admin/locations/import', requireAuth(['admin']), (req, res) => {
  const parsed = importLocationsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid coordinate import payload.' });
    return;
  }

  const now = new Date().toISOString();
  let updated = 0;
  const unmatched: string[] = [];

  try {
    db.exec('BEGIN IMMEDIATE');
    const byId = db.prepare('SELECT location_id FROM Campus_Locations WHERE location_id = ?');
    const byName = db.prepare('SELECT location_id FROM Campus_Locations WHERE lower(building_name) = lower(?)');
    const updateStmt = db.prepare(`
      UPDATE Campus_Locations
      SET latitude = ?, longitude = ?, verification_status = 'verified', coordinate_source = ?, updated_at = ?
      WHERE location_id = ?
    `);

    for (const rec of parsed.data.records) {
      let match: { location_id: string } | undefined;
      if (rec.locationId) {
        match = byId.get(rec.locationId) as { location_id: string } | undefined;
      }
      if (!match && rec.buildingName) {
        match = byName.get(rec.buildingName) as { location_id: string } | undefined;
      }
      if (!match) {
        unmatched.push(rec.locationId || rec.buildingName || 'Unknown entry');
        continue;
      }
      updateStmt.run(
        Number(rec.latitude.toFixed(6)),
        Number(rec.longitude.toFixed(6)),
        rec.coordinateSource || 'Imported verified coordinate dataset',
        now,
        match.location_id,
      );
      updated += 1;
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }

  const rows = db.prepare(`
    SELECT location_id, building_name, location_group, latitude, longitude,
           verification_status, coordinate_source, updated_at
    FROM Campus_Locations
    ORDER BY location_id ASC
  `).all() as Array<Record<string, unknown>>;

  res.json({
    updated,
    unmatched,
    locations: rows.map(mapLocationRow),
  });
});

// Real Database Analytics Endpoint
app.get('/api/admin/analytics', requireAuth(['admin']), (_req, res) => {
  const totalsRow = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'Assigned' THEN 1 ELSE 0 END) AS assigned,
      SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
      SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved
    FROM Complaints
  `).get() as Record<string, unknown>;

  const byCategoryRows = db.prepare(`
    SELECT cat.category_name, COUNT(c.complaint_id) AS count
    FROM Complaint_Categories cat
    LEFT JOIN Complaints c ON c.category_id = cat.category_id
    GROUP BY cat.category_id, cat.category_name
    ORDER BY count DESC, cat.category_name ASC
  `).all() as Array<Record<string, unknown>>;

  const byLocationRows = db.prepare(`
    SELECT loc.location_id, loc.building_name AS location_name, loc.location_group, COUNT(c.complaint_id) AS count
    FROM Campus_Locations loc
    JOIN Complaints c ON c.location_id = loc.location_id
    GROUP BY loc.location_id, loc.building_name, loc.location_group
    ORDER BY count DESC, loc.building_name ASC
  `).all() as Array<Record<string, unknown>>;

  const byWorkerRows = db.prepare(`
    SELECT
      w.worker_id,
      w.full_name AS worker_name,
      w.skill,
      COUNT(wa.assignment_id) AS assigned,
      SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS resolved,
      SUM(CASE WHEN c.status IN ('Assigned', 'In Progress') THEN 1 ELSE 0 END) AS active
    FROM Workers w
    LEFT JOIN Worker_Assignments wa ON w.worker_id = wa.worker_id
    LEFT JOIN Complaints c ON wa.complaint_id = c.complaint_id
    GROUP BY w.worker_id, w.full_name, w.skill
    ORDER BY assigned DESC, w.full_name ASC
  `).all() as Array<Record<string, unknown>>;

  const monthlySubmitted = db.prepare(`
    SELECT substr(submitted_at, 1, 7) AS month, COUNT(*) AS submitted,
           SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved
    FROM Complaints
    GROUP BY substr(submitted_at, 1, 7)
    ORDER BY month ASC
  `).all() as Array<Record<string, unknown>>;

  res.json({
    totals: {
      total: Number(totalsRow?.total ?? 0),
      pending: Number(totalsRow?.pending ?? 0),
      assigned: Number(totalsRow?.assigned ?? 0),
      inProgress: Number(totalsRow?.in_progress ?? 0),
      resolved: Number(totalsRow?.resolved ?? 0),
    },
    byCategory: byCategoryRows.map((r) => ({
      categoryName: String(r.category_name),
      count: Number(r.count ?? 0),
    })),
    byLocation: byLocationRows.map((r) => ({
      locationId: String(r.location_id),
      locationName: String(r.location_name),
      count: Number(r.count ?? 0),
    })),
    byWorker: byWorkerRows.map((r) => ({
      workerId: Number(r.worker_id),
      workerName: String(r.worker_name),
      skill: String(r.skill),
      assigned: Number(r.assigned ?? 0),
      resolved: Number(r.resolved ?? 0),
      active: Number(r.active ?? 0),
    })),
    monthlyTrends: monthlySubmitted.map((r) => ({
      month: String(r.month),
      submitted: Number(r.submitted ?? 0),
      resolved: Number(r.resolved ?? 0),
    })),
    mostReportedLocations: byLocationRows.slice(0, 8).map((r) => ({
      locationId: String(r.location_id),
      locationName: String(r.location_name),
      locationGroup: String(r.location_group),
      count: Number(r.count ?? 0),
    })),
  });
});

// =========================================================================
// Worker Endpoints (Strictly Assigned-to-Worker Scoped)
// =========================================================================

app.get('/api/worker/complaints', requireAuth(['worker']), (req, res) => {
  const rows = db.prepare(`
    ${COMPLAINT_BASE_SELECT}
    WHERE wa.worker_id = ?
    ORDER BY c.updated_at DESC, c.complaint_id DESC
  `).all(req.authUser!.id) as Array<Record<string, unknown>>;

  res.json({ complaints: mapComplaintRows(rows) });
});

const workerUpdateSchema = z.object({
  status: z.enum(['Assigned', 'In Progress', 'Resolved']),
  remarks: z.string().trim().min(1, 'Please add a status remark before saving.').max(1000),
});

app.patch('/api/worker/complaints/:complaintId', requireAuth(['worker']), (req, res) => {
  const complaintId = String(req.params.complaintId);
  const parsed = workerUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
    return;
  }

  // Enforce backend authorization: only the assigned worker may update this complaint.
  const assignment = db.prepare(`
    SELECT assignment_id, worker_id FROM Worker_Assignments WHERE complaint_id = ?
  `).get(complaintId) as { assignment_id: number; worker_id: number } | undefined;

  if (!assignment || assignment.worker_id !== req.authUser!.id) {
    res.status(403).json({ error: 'You can only update complaints assigned to your worker account.' });
    return;
  }

  const now = new Date().toISOString();
  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare(`
      UPDATE Complaints SET status = ?, updated_at = ? WHERE complaint_id = ?
    `).run(parsed.data.status, now, complaintId);

    db.prepare(`
      INSERT INTO Complaint_Updates (complaint_id, worker_id, admin_id, actor_role, status, remarks, created_at)
      VALUES (?, ?, NULL, 'worker', ?, ?, ?)
    `).run(complaintId, req.authUser!.id, parsed.data.status, parsed.data.remarks, now);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }

  const updatedRow = db.prepare(`
    ${COMPLAINT_BASE_SELECT}
    WHERE c.complaint_id = ? AND wa.worker_id = ?
  `).get(complaintId, req.authUser!.id) as Record<string, unknown>;

  res.json({ complaint: mapComplaintRows([updatedRow])[0] });
});

// Unknown API route handler
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// JSON / Server error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Server error:', err.message);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RGUKT Basar Campus Heatmap server listening on port ${PORT}`);
  });
}

startServer();
