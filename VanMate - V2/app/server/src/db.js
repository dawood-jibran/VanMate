import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./auth.js";

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('parent', 'driver', 'owner', 'admin')),
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE(role, contact)
);

CREATE TABLE IF NOT EXISTS children (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  grade TEXT NOT NULL,
  school TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vans (
  id TEXT PRIMARY KEY,
  plate TEXT NOT NULL,
  driver_id TEXT REFERENCES users(id),
  owner_id TEXT REFERENCES users(id),
  capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 60),
  base_occupied INTEGER NOT NULL DEFAULT 0,
  monthly_fee INTEGER NOT NULL DEFAULT 4500,
  route_name TEXT NOT NULL,
  active_lat REAL,
  active_lng REAL,
  progress_pct INTEGER NOT NULL DEFAULT 35,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS van_stops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  van_id TEXT NOT NULL REFERENCES vans(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  name TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  UNIQUE(van_id, seq),
  UNIQUE(van_id, name)
);

CREATE TABLE IF NOT EXISTS seats (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  van_id TEXT NOT NULL REFERENCES vans(id) ON DELETE CASCADE,
  stop_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('Pending', 'Approved', 'Rejected')),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS absences (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  run TEXT NOT NULL CHECK(run IN ('Morning', 'Afternoon')),
  status TEXT NOT NULL CHECK(status IN ('Confirmed', 'Late notice')),
  reason TEXT DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE(child_id, date, run)
);

CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  van_id TEXT NOT NULL REFERENCES vans(id) ON DELETE CASCADE,
  driver_id TEXT REFERENCES users(id),
  run TEXT NOT NULL CHECK(run IN ('Morning', 'Afternoon')),
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('InProgress', 'Completed')),
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  updated_at INTEGER NOT NULL,
  current_stop_idx INTEGER NOT NULL DEFAULT 0,
  delay_minutes INTEGER NOT NULL DEFAULT 0,
  delay_reason TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS trip_roster (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  stop_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('Waiting', 'Boarded', 'Dropped', 'Not present')),
  marked_at INTEGER,
  UNIQUE(trip_id, child_id)
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  receipt_no TEXT NOT NULL UNIQUE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK(amount > 0),
  method TEXT NOT NULL,
  month TEXT NOT NULL,
  paid_date TEXT NOT NULL,
  reference TEXT DEFAULT '',
  recorded_by TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'info',
  van_id TEXT,
  target_role TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_recipients (
  alert_id TEXT NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at INTEGER,
  PRIMARY KEY(alert_id, user_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  van_id TEXT NOT NULL REFERENCES vans(id) ON DELETE CASCADE,
  reporter_id TEXT REFERENCES users(id),
  type TEXT NOT NULL CHECK(type IN ('Service complaint', 'Safety incident', 'Emergency')),
  detail TEXT NOT NULL,
  reviewed INTEGER NOT NULL DEFAULT 0,
  reviewed_by TEXT,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`;

const t = (iso) => new Date(iso).getTime();

export function createDatabase(dbPath) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);
  seedIfEmpty(db);
  return db;
}

export function seedIfEmpty(db) {
  const count = db.prepare("SELECT COUNT(*) AS cnt FROM users").get().cnt;
  if (count > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (id, role, name, contact, password_hash, salt, is_demo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const demoAccounts = [
    ["parent", "parent", "Ayesha Ali", "parent@example.com", "VanMate123", 1],
    ["driver", "driver", "Kamran Malik", "driver@example.com", "VanMate123", 1],
    ["owner", "owner", "Imran Malik", "owner@example.com", "VanMate123", 1],
    ["admin", "admin", "FAST CFD Transport Office", "admin@example.com", "VanMate123", 1],
    ["demo-other", "parent", "Tariq Shah", "tariq@example.com", "VanMate123", 0],
    ["demo-other-2", "parent", "Sana Tariq", "sana@example.com", "VanMate123", 0],
    ["demo-other-3", "parent", "Nadia Nawaz", "nadia@example.com", "VanMate123", 0],
    ["demo-other-4", "parent", "Farhan Tariq", "farhan@example.com", "VanMate123", 0],
    ["demo-other-5", "parent", "Raza Ahmed", "raza@example.com", "VanMate123", 0],
    ["demo-other-6", "parent", "Salman Farooq", "salman@example.com", "VanMate123", 0],
    ["demo-other-7", "parent", "Bilquis Ahmed", "bilquis@example.com", "VanMate123", 0],
    ["driver-2", "driver", "Asif Mahmood", "asif@example.com", "VanMate123", 0],
  ];

  const now = Date.now();
  for (const [id, role, name, contact, pwd, isDemo] of demoAccounts) {
    const { salt, hash } = hashPassword(pwd);
    insertUser.run(id, role, name, contact, hash, salt, isDemo, now);
  }

  const insertChild = db.prepare(`
    INSERT INTO children (id, parent_id, name, grade, school, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const children = [
    ["sara", "parent", "Sara Ali", "BS CS · Fall 24", "FAST-NUCES CFD"],
    ["bilal", "parent", "Bilal Ali", "BS SE · Fall 25", "FAST-NUCES CFD"],
    ["hamza", "demo-other", "Hamza Shah", "BS AI · Fall 24", "FAST-NUCES CFD"],
    ["amna", "demo-other-2", "Amna Tariq", "BS SE · Fall 24", "FAST-NUCES CFD"],
    ["hira", "demo-other-3", "Hira Nawaz", "BS CS · Fall 23", "FAST-NUCES CFD"],
    ["usman", "demo-other-4", "Usman Tariq", "BS DS · Fall 25", "FAST-NUCES CFD"],
    ["zainab", "demo-other-5", "Zainab Raza", "BS CS · Fall 25", "FAST-NUCES CFD"],
    ["omar", "demo-other-6", "Omar Farooq", "BS EE · Fall 24", "FAST-NUCES CFD"],
    ["saad", "demo-other-7", "Saad Ahmed", "BS SE · Fall 23", "FAST-NUCES CFD"],
  ];
  for (const [id, parentId, name, grade, school] of children) {
    insertChild.run(id, parentId, name, grade, school, now);
  }

  const insertVan = db.prepare(`
    INSERT INTO vans (id, plate, driver_id, owner_id, capacity, base_occupied, monthly_fee, route_name, active_lat, active_lng, progress_pct, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertVan.run("VM-204", "FDV-204", "driver", "owner", 14, 8, 5000, "D-Ground – FAST-NUCES CFD", 31.4181, 73.1112, 48, now);
  insertVan.run("VM-317", "FDV-317", "driver-2", "owner", 14, 10, 5000, "Madina Town – FAST-NUCES CFD", 31.4255, 73.1190, 0, now);

  const insertStop = db.prepare(`
    INSERT INTO van_stops (van_id, seq, name, scheduled_time, lat, lng)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const stops = [
    ["VM-204", 1, "D-Ground", "07:12", 31.4070, 73.1055],
    ["VM-204", 2, "Peoples Colony", "07:22", 31.4168, 73.1130],
    ["VM-204", 3, "Canal Road", "07:30", 31.4285, 73.1240],
    ["VM-204", 4, "FAST-NUCES CFD", "07:45", 31.4605, 73.1490],
    ["VM-317", 1, "Kohinoor Chowk", "07:15", 31.4130, 73.1145],
    ["VM-317", 2, "Madina Town", "07:25", 31.4260, 73.1210],
    ["VM-317", 3, "FAST-NUCES CFD", "07:45", 31.4605, 73.1490],
  ];
  for (const s of stops) insertStop.run(...s);

  const insertSeat = db.prepare(`
    INSERT INTO seats (id, child_id, van_id, stop_name, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const seats = [
    ["seat-sara", "sara", "VM-204", "D-Ground", "Approved"],
    ["seat-hamza", "hamza", "VM-204", "Peoples Colony", "Approved"],
    ["seat-amna", "amna", "VM-204", "Canal Road", "Approved"],
    ["seat-hira", "hira", "VM-317", "Kohinoor Chowk", "Approved"],
    ["seat-usman", "usman", "VM-317", "Madina Town", "Approved"],
    ["seat-zainab", "zainab", "VM-204", "D-Ground", "Pending"],
    ["seat-omar", "omar", "VM-204", "Peoples Colony", "Pending"],
    ["seat-saad", "saad", "VM-317", "Kohinoor Chowk", "Rejected"],
  ];
  for (const [id, childId, vanId, stop, status] of seats) {
    insertSeat.run(id, childId, vanId, stop, status, now);
  }

  const insertAbsence = db.prepare(`
    INSERT INTO absences (id, child_id, date, run, status, reason, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const absences = [
    ["abs-1", "sara", "2026-11-28", "Morning", "Late notice", "Doctor appointment"],
    ["abs-2", "hamza", today, "Afternoon", "Confirmed", "Family visit"],
    ["abs-3", "hira", today, "Morning", "Confirmed", "Fever"],
    ["abs-4", "sara", tomorrow, "Morning", "Confirmed", "Planned travel"],
  ];
  for (const a of absences) insertAbsence.run(...a, now);

  const insertTrip = db.prepare(`
    INSERT INTO trips (id, van_id, driver_id, run, date, status, started_at, ended_at, updated_at, current_stop_idx, delay_minutes, delay_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertRoster = db.prepare(`
    INSERT INTO trip_roster (trip_id, child_id, stop_name, status, marked_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  insertTrip.run(
    "trip-active-am",
    "VM-204",
    "driver",
    "Morning",
    today,
    "InProgress",
    now - 18 * 60000,
    null,
    now - 5 * 60000,
    1,
    0,
    ""
  );
  insertRoster.run("trip-active-am", "sara", "D-Ground", "Boarded", now - 5 * 60000);
  insertRoster.run("trip-active-am", "hamza", "Peoples Colony", "Waiting", null);
  insertRoster.run("trip-active-am", "amna", "Canal Road", "Waiting", null);

  insertTrip.run(
    "trip-20261202-am",
    "VM-204",
    "driver",
    "Morning",
    "2026-12-02",
    "Completed",
    t("2026-12-02T07:08:00"),
    t("2026-12-02T07:44:00"),
    t("2026-12-02T07:44:00"),
    3,
    0,
    ""
  );
  insertRoster.run("trip-20261202-am", "sara", "D-Ground", "Dropped", t("2026-12-02T07:43:00"));
  insertRoster.run("trip-20261202-am", "hamza", "Peoples Colony", "Dropped", t("2026-12-02T07:43:00"));
  insertRoster.run("trip-20261202-am", "amna", "Canal Road", "Not present", t("2026-12-02T07:31:00"));

  insertTrip.run(
    "trip-20261202-vm317",
    "VM-317",
    "driver-2",
    "Morning",
    "2026-12-02",
    "Completed",
    t("2026-12-02T07:12:00"),
    t("2026-12-02T07:46:00"),
    t("2026-12-02T07:46:00"),
    2,
    0,
    ""
  );
  insertRoster.run("trip-20261202-vm317", "hira", "Kohinoor Chowk", "Dropped", t("2026-12-02T07:45:00"));
  insertRoster.run("trip-20261202-vm317", "usman", "Madina Town", "Dropped", t("2026-12-02T07:45:00"));

  insertTrip.run(
    "trip-20261201-am",
    "VM-204",
    "driver",
    "Morning",
    "2026-12-01",
    "Completed",
    t("2026-12-01T07:10:00"),
    t("2026-12-01T07:45:00"),
    t("2026-12-01T07:45:00"),
    3,
    0,
    ""
  );
  insertRoster.run("trip-20261201-am", "sara", "D-Ground", "Dropped", t("2026-12-01T07:44:00"));
  insertRoster.run("trip-20261201-am", "hamza", "Peoples Colony", "Dropped", t("2026-12-01T07:44:00"));
  insertRoster.run("trip-20261201-am", "amna", "Canal Road", "Dropped", t("2026-12-01T07:44:00"));

  const currentMonth = today.slice(0, 7);
  const insertPayment = db.prepare(`
    INSERT INTO payments (id, receipt_no, child_id, amount, method, month, paid_date, reference, recorded_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const payments = [
    ["pay-108", "VM-R108", "sara", 3000, "Cash", currentMonth, today, "", "Kamran Malik"],
    ["pay-104", "VM-R104", "amna", 2500, "Cash", currentMonth, "2026-12-05", "", "Kamran Malik"],
    ["pay-101", "VM-R101", "hamza", 5000, "Bank transfer", currentMonth, "2026-12-04", "HBL-88421", "Imran Malik"],
    ["pay-098", "VM-R098", "hira", 5000, "Bank transfer", currentMonth, "2026-12-03", "UBL-41902", "Imran Malik"],
    ["pay-082", "VM-R082", "sara", 5000, "Cash", "2026-11", "2026-11-20", "", "Kamran Malik"],
    ["pay-079", "VM-R079", "hamza", 5000, "Bank transfer", "2026-11", "2026-11-12", "HBL-77210", "Imran Malik"],
    ["pay-075", "VM-R075", "amna", 5000, "JazzCash / EasyPaisa", "2026-11", "2026-11-14", "JC-55410", "Imran Malik"],
  ];
  for (const p of payments) insertPayment.run(...p, now);

  const insertAlert = db.prepare(`
    INSERT INTO alerts (id, title, detail, category, van_id, target_role, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertRecipient = db.prepare(`
    INSERT INTO alert_recipients (alert_id, user_id, read_at)
    VALUES (?, ?, ?)
  `);

  const alerts = [
    ["alt-5", "Boarded", "Sara Ali boarded VM-204 at D-Ground", "trip", "VM-204", null, now - 5 * 60000, ["parent"]],
    ["alt-4", "Trip started", "VM-204 · Morning run departed on schedule", "trip", "VM-204", null, now - 18 * 60000, ["parent", "demo-other", "demo-other-2"]],
    ["alt-3", "Announcement", "Winter timings active: D-Ground pickup at 07:12 sharp.", "info", "VM-204", null, now - 18 * 3600000, ["parent", "demo-other", "demo-other-2"]],
    ["alt-2", "Trip completed", "VM-204 · Morning run arrived safely at FAST-NUCES CFD", "trip", "VM-204", null, now - 24 * 3600000, ["parent", "demo-other", "demo-other-2"]],
    ["alt-1", "Payment recorded", "PKR 3,000 received for Sara Ali · Receipt VM-R108", "fee", "VM-204", null, now - 48 * 3600000, ["parent"]],
  ];
  for (const [id, title, detail, cat, vanId, targetRole, ts, recips] of alerts) {
    insertAlert.run(id, title, detail, cat, vanId, targetRole, ts);
    for (const uid of recips) {
      insertRecipient.run(id, uid, id === "alt-1" || id === "alt-2" ? ts : null);
    }
  }

  const insertReport = db.prepare(`
    INSERT INTO reports (id, van_id, reporter_id, type, detail, reviewed, reviewed_by, reviewed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReport.run("rep-1", "VM-204", "parent", "Service complaint", "Van arrived 10 minutes late at Peoples Colony due to roadwork.", 0, null, null, now - 36 * 3600000);
  insertReport.run("rep-2", "VM-317", "admin", "Safety incident", "Left side mirror loosened before departure; flagged for repair.", 0, null, null, now - 60 * 3600000);
  insertReport.run("rep-3", "VM-204", "driver", "Emergency", "Minor flat tire near Canal Road; students safely transferred and parents notified.", 1, "owner", now - 90 * 3600000, now - 96 * 3600000);

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (actor_name, actor_role, title, detail, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const audits = [
    ["Kamran Malik", "driver", "Attendance recorded", "Sara Ali · Boarded", now - 5 * 60000],
    ["Kamran Malik", "driver", "Trip started", "VM-204 · Morning", now - 18 * 60000],
    ["Kamran Malik", "driver", "Announcement sent", "VM-204 winter timings", now - 18 * 3600000],
    ["Kamran Malik", "driver", "Trip completed", "VM-204 · Morning", now - 24 * 3600000],
    ["Ayesha Ali", "parent", "Incident submitted", "VM-204 · Service complaint", now - 36 * 3600000],
    ["Kamran Malik", "driver", "Payment recorded", "Sara Ali · VM-R108", now - 48 * 3600000],
    ["Imran Malik", "owner", "Route updated", "VM-317 · Madina Town – FAST-NUCES CFD", now - 72 * 3600000],
  ];
  for (const a of audits) insertAudit.run(...a);
}
