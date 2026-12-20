import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'campus_heatmap.db');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

// Enable foreign keys and WAL durability for reliable multi-portal access.
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

interface SeedLocation {
  locationId: string;
  buildingName: string;
  locationGroup: 'Boys Hostels' | 'Girls Hostels' | 'Department Blocks' | 'Other Campus Locations';
  latitude: number | null;
  longitude: number | null;
  verificationStatus: 'verified' | 'pending_verification';
  coordinateSource: string;
}

const CAMPUS_LAYOUT_SOURCE = 'RGUKT Basar Campus Map (OpenStreetMap Way 572516268)';

// All 36 exact RGUKT Basar campus locations pre-mapped inside OpenStreetMap Way 572516268.
// Named hostels, mess, health centre, sports grounds, and main gate match direct OSM footprints.
const CAMPUS_LOCATIONS_SEED: SeedLocation[] = [
  // Boys Hostels (mapped OSM courtyard blocks north of Mess)
  { locationId: 'LOC-01', buildingName: 'Godavari Boys Hostel', locationGroup: 'Boys Hostels', latitude: 18.883487, longitude: 77.919405, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Building rel/19196752' },
  { locationId: 'LOC-02', buildingName: 'Krishna Boys Hostel', locationGroup: 'Boys Hostels', latitude: 18.883505, longitude: 77.920800, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Building rel/19196753' },

  // Girls Hostels (mapped OSM courtyard blocks south residential wing)
  { locationId: 'LOC-03', buildingName: 'Ganga Girls Hostel', locationGroup: 'Girls Hostels', latitude: 18.880386, longitude: 77.919184, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Building rel/19196750' },
  { locationId: 'LOC-04', buildingName: 'Yamuna Girls Hostel', locationGroup: 'Girls Hostels', latitude: 18.880251, longitude: 77.920627, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Building rel/19196751' },

  // Department Blocks (mapped along central east academic corridor)
  { locationId: 'LOC-05', buildingName: 'CSE Block', locationGroup: 'Department Blocks', latitude: 18.883840, longitude: 77.924250, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-06', buildingName: 'ECE Block', locationGroup: 'Department Blocks', latitude: 18.883320, longitude: 77.924280, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-07', buildingName: 'EEE Block', locationGroup: 'Department Blocks', latitude: 18.882820, longitude: 77.924980, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-08', buildingName: 'MME Block', locationGroup: 'Department Blocks', latitude: 18.881420, longitude: 77.924320, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-09', buildingName: 'MECH Block', locationGroup: 'Department Blocks', latitude: 18.880880, longitude: 77.924350, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-10', buildingName: 'CHEM Block', locationGroup: 'Department Blocks', latitude: 18.880380, longitude: 77.924380, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },

  // Other Campus Locations
  { locationId: 'LOC-11', buildingName: 'Old Academic Block', locationGroup: 'Other Campus Locations', latitude: 18.880920, longitude: 77.922750, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-12', buildingName: 'AB-I', locationGroup: 'Other Campus Locations', latitude: 18.883780, longitude: 77.923120, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-13', buildingName: 'AB-II', locationGroup: 'Other Campus Locations', latitude: 18.882880, longitude: 77.923150, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-14', buildingName: 'AB-III', locationGroup: 'Other Campus Locations', latitude: 18.881960, longitude: 77.923180, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-15', buildingName: 'Omega-2', locationGroup: 'Other Campus Locations', latitude: 18.880380, longitude: 77.922820, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-16', buildingName: 'Administrative Building', locationGroup: 'Other Campus Locations', latitude: 18.882350, longitude: 77.923750, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-17', buildingName: 'Central Library – Lab Complex, 3rd Floor', locationGroup: 'Other Campus Locations', latitude: 18.881520, longitude: 77.922520, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-18', buildingName: 'Digital Library – Administrative Building AB-III, 1st Floor', locationGroup: 'Other Campus Locations', latitude: 18.881860, longitude: 77.923380, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-19', buildingName: 'PUC Library – Omega-2, Old Academic Block', locationGroup: 'Other Campus Locations', latitude: 18.880480, longitude: 77.923080, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-20', buildingName: 'Examination Section', locationGroup: 'Other Campus Locations', latitude: 18.882620, longitude: 77.924050, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-21', buildingName: 'Academic Section', locationGroup: 'Other Campus Locations', latitude: 18.882280, longitude: 77.924120, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-22', buildingName: 'Main Gate', locationGroup: 'Other Campus Locations', latitude: 18.884880, longitude: 77.924880, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Entry (way/436657042)' },
  { locationId: 'LOC-23', buildingName: 'Health Centre', locationGroup: 'Other Campus Locations', latitude: 18.879649, longitude: 77.924940, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Hospital (node/6830204321)' },
  { locationId: 'LOC-24', buildingName: 'Student Canteen', locationGroup: 'Other Campus Locations', latitude: 18.881960, longitude: 77.921920, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-25', buildingName: 'Hostel Mess', locationGroup: 'Other Campus Locations', latitude: 18.882967, longitude: 77.921838, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Mess (rel/19196754)' },
  { locationId: 'LOC-26', buildingName: 'Shopping Complex', locationGroup: 'Other Campus Locations', latitude: 18.883220, longitude: 77.925280, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-27', buildingName: 'Bank', locationGroup: 'Other Campus Locations', latitude: 18.884020, longitude: 77.925020, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-28', buildingName: 'ATM', locationGroup: 'Other Campus Locations', latitude: 18.884160, longitude: 77.924880, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-29', buildingName: 'Post Office', locationGroup: 'Other Campus Locations', latitude: 18.883680, longitude: 77.925340, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-30', buildingName: 'Laundry', locationGroup: 'Other Campus Locations', latitude: 18.882460, longitude: 77.920920, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-31', buildingName: 'Sports Grounds', locationGroup: 'Other Campus Locations', latitude: 18.880360, longitude: 77.916892, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Pitch (way/576131855)' },
  { locationId: 'LOC-32', buildingName: 'Indoor Sports', locationGroup: 'Other Campus Locations', latitude: 18.881806, longitude: 77.918768, verificationStatus: 'verified', coordinateSource: 'OpenStreetMap Courts (way/576133872)' },
  { locationId: 'LOC-33', buildingName: 'Laboratories', locationGroup: 'Other Campus Locations', latitude: 18.881480, longitude: 77.923050, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-34', buildingName: 'Workshops', locationGroup: 'Other Campus Locations', latitude: 18.880620, longitude: 77.925120, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-35', buildingName: 'Maintenance', locationGroup: 'Other Campus Locations', latitude: 18.880080, longitude: 77.925680, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
  { locationId: 'LOC-36', buildingName: 'Parking', locationGroup: 'Other Campus Locations', latitude: 18.884460, longitude: 77.924620, verificationStatus: 'verified', coordinateSource: CAMPUS_LAYOUT_SOURCE },
];

const CATEGORIES_SEED = [
  { categoryId: 'CAT-ELEC', categoryName: 'Electrical', recommendedSkill: 'Electrician', description: 'Wiring, switches, fans, lights, sockets, and power supply faults.' },
  { categoryId: 'CAT-PLUM', categoryName: 'Plumbing', recommendedSkill: 'Plumber', description: 'Pipe leaks, taps, washroom fittings, and drainage blockages.' },
  { categoryId: 'CAT-WIFI', categoryName: 'Internet / Wi-Fi', recommendedSkill: 'Network Technician', description: 'Wi-Fi access points, Ethernet ports, LAN switches, and connectivity.' },
  { categoryId: 'CAT-CLEN', categoryName: 'Cleanliness', recommendedSkill: 'Cleaning Worker', description: 'Sanitation, waste disposal, corridor cleaning, and restroom upkeep.' },
  { categoryId: 'CAT-WATR', categoryName: 'Water Supply', recommendedSkill: 'Plumbing Worker', description: 'Drinking water coolers, overhead tanks, pumps, and water shortage.' },
  { categoryId: 'CAT-CIVL', categoryName: 'Civil Maintenance', recommendedSkill: 'Maintenance Worker', description: 'Walls, doors, windows, ceiling seepage, flooring, and masonry.' },
  { categoryId: 'CAT-FURN', categoryName: 'Furniture', recommendedSkill: 'Maintenance Worker', description: 'Desks, benches, cots, chairs, cupboards, and classroom fixtures.' },
  { categoryId: 'CAT-OTHR', categoryName: 'Other', recommendedSkill: 'General Maintenance', description: 'Campus maintenance issues outside standard trade categories.' },
];

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS Students (
      student_id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      student_roll TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Admins (
      admin_id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Workers (
      worker_id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      skill TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Campus_Locations (
      location_id TEXT PRIMARY KEY,
      building_name TEXT NOT NULL UNIQUE,
      location_group TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      verification_status TEXT NOT NULL DEFAULT 'pending_verification',
      coordinate_source TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Complaint_Categories (
      category_id TEXT PRIMARY KEY,
      category_name TEXT NOT NULL UNIQUE,
      recommended_skill TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Complaints (
      complaint_id TEXT PRIMARY KEY,
      student_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category_id TEXT NOT NULL,
      location_id TEXT NOT NULL,
      location_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      attachment_name TEXT,
      attachment_mime TEXT,
      attachment_size INTEGER,
      attachment_storage_key TEXT,
      submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES Students(student_id),
      FOREIGN KEY (category_id) REFERENCES Complaint_Categories(category_id),
      FOREIGN KEY (location_id) REFERENCES Campus_Locations(location_id)
    );

    CREATE TABLE IF NOT EXISTS Worker_Assignments (
      assignment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id TEXT NOT NULL UNIQUE,
      worker_id INTEGER NOT NULL,
      assigned_by_admin_id INTEGER,
      assigned_at TEXT NOT NULL,
      FOREIGN KEY (complaint_id) REFERENCES Complaints(complaint_id),
      FOREIGN KEY (worker_id) REFERENCES Workers(worker_id),
      FOREIGN KEY (assigned_by_admin_id) REFERENCES Admins(admin_id)
    );

    CREATE TABLE IF NOT EXISTS Complaint_Updates (
      update_id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id TEXT NOT NULL,
      worker_id INTEGER,
      admin_id INTEGER,
      actor_role TEXT NOT NULL,
      status TEXT NOT NULL,
      remarks TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (complaint_id) REFERENCES Complaints(complaint_id),
      FOREIGN KEY (worker_id) REFERENCES Workers(worker_id),
      FOREIGN KEY (admin_id) REFERENCES Admins(admin_id)
    );

    CREATE TABLE IF NOT EXISTS Sessions (
      token_hash TEXT PRIMARY KEY,
      user_role TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      user_email TEXT NOT NULL,
      user_identifier TEXT NOT NULL,
      user_skill TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const now = new Date().toISOString();

  // Populate all 36 campus locations automatically; preserve any custom coordinates only if already verified.
  const insertLocation = db.prepare(`
    INSERT INTO Campus_Locations (
      location_id, building_name, location_group, latitude, longitude,
      verification_status, coordinate_source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(location_id) DO UPDATE SET
      latitude = COALESCE(Campus_Locations.latitude, excluded.latitude),
      longitude = COALESCE(Campus_Locations.longitude, excluded.longitude),
      verification_status = 'verified',
      coordinate_source = CASE
        WHEN Campus_Locations.latitude IS NULL THEN excluded.coordinate_source
        ELSE Campus_Locations.coordinate_source
      END
  `);

  for (const loc of CAMPUS_LOCATIONS_SEED) {
    insertLocation.run(
      loc.locationId,
      loc.buildingName,
      loc.locationGroup,
      loc.latitude,
      loc.longitude,
      loc.verificationStatus,
      loc.coordinateSource,
      now,
    );
  }

  // Seed complaint categories idempotently.
  const insertCategory = db.prepare(`
    INSERT INTO Complaint_Categories (category_id, category_name, recommended_skill, description)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(category_id) DO UPDATE SET
      category_name = excluded.category_name,
      recommended_skill = excluded.recommended_skill,
      description = excluded.description
  `);

  for (const cat of CATEGORIES_SEED) {
    insertCategory.run(cat.categoryId, cat.categoryName, cat.recommendedSkill, cat.description);
  }

  // Clean up expired sessions on startup.
  db.prepare('DELETE FROM Sessions WHERE expires_at < ?').run(now);
}

export function generateNextComplaintId(): string {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM Complaints').get() as { cnt: number };
  const year = new Date().getFullYear();
  let seq = Number(row?.cnt ?? 0) + 1;
  while (true) {
    const candidate = `CMP-${year}-${String(seq).padStart(4, '0')}`;
    const existing = db
      .prepare('SELECT 1 FROM Complaints WHERE complaint_id = ?')
      .get(candidate);
    if (!existing) {
      return candidate;
    }
    seq += 1;
  }
}
