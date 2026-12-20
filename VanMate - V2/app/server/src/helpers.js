import crypto from "node:crypto";

export const makeId = (prefix = "") =>
  prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 12);

export const todayKey = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");

export const currentMonthKey = (d = new Date()) => todayKey(d).slice(0, 7);

export const formatMoney = (n) =>
  "PKR " + Number(n || 0).toLocaleString("en-PK");

export function normalizeContact(value) {
  const trimmed = String(value ?? "").trim();
  return trimmed.includes("@")
    ? trimmed.toLowerCase()
    : trimmed.replace(/[\s()-]/g, "");
}

export function afternoonStops(stops) {
  const rev = [...stops].reverse();
  const baseMin = 14 * 60 + 15;
  return rev.map((s, i) => {
    const mins = baseMin + i * 15;
    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    return { ...s, seq: i + 1, scheduled_time: `${hh}:${mm}` };
  });
}

export function getVanOccupied(db, van) {
  const approvedCount = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM seats WHERE van_id = ? AND status = 'Approved'"
    )
    .get(van.id).cnt;
  return van.base_occupied + approvedCount;
}

export function enrichVans(db) {
  const vans = db.prepare("SELECT * FROM vans ORDER BY id ASC").all();
  const stopsStmt = db.prepare(
    "SELECT seq, name, scheduled_time, lat, lng FROM van_stops WHERE van_id = ? ORDER BY seq ASC"
  );
  const driverStmt = db.prepare("SELECT id, name, contact FROM users WHERE id = ?");
  return vans.map((v) => {
    const stops = stopsStmt.all(v.id);
    const driver = v.driver_id ? driverStmt.get(v.driver_id) : null;
    const approvedSeats = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM seats WHERE van_id = ? AND status = 'Approved'"
      )
      .get(v.id).cnt;
    return {
      ...v,
      occupied: v.base_occupied + approvedSeats,
      approvedSeats,
      available: Math.max(0, v.capacity - (v.base_occupied + approvedSeats)),
      driver: driver || null,
      stops,
    };
  });
}

export function getChildMonthlyFee(db, childId) {
  const row = db
    .prepare(
      `SELECT v.monthly_fee FROM seats s
       JOIN vans v ON v.id = s.van_id
       WHERE s.child_id = ? AND s.status = 'Approved'
       LIMIT 1`
    )
    .get(childId);
  return row ? row.monthly_fee : 5000;
}

export function getLedger(db, childId, month) {
  const fee = getChildMonthlyFee(db, childId);
  const payments = db
    .prepare(
      "SELECT * FROM payments WHERE child_id = ? AND month = ? ORDER BY created_at DESC, id DESC"
    )
    .all(childId, month);
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  return {
    monthlyFee: fee,
    paid,
    balance: Math.max(0, fee - paid),
    payments,
  };
}

export function recordAudit(db, user, title, detail) {
  db.prepare(
    "INSERT INTO audit_logs (actor_name, actor_role, title, detail, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(user.name, user.role, title, detail, Date.now());
}

export function createAlert(
  db,
  { title, detail, category = "info", vanId = null, targetRole = null, userIds = [] }
) {
  const id = makeId("alt-");
  const now = Date.now();
  db.prepare(
    "INSERT INTO alerts (id, title, detail, category, van_id, target_role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, title, detail, category, vanId, targetRole, now);

  let recipients = [...new Set(userIds.filter(Boolean))];
  if (targetRole) {
    const roleUsers = db
      .prepare("SELECT id FROM users WHERE role = ?")
      .all(targetRole)
      .map((r) => r.id);
    recipients = [...new Set([...recipients, ...roleUsers])];
  }

  const insertRec = db.prepare(
    "INSERT OR IGNORE INTO alert_recipients (alert_id, user_id, read_at) VALUES (?, ?, NULL)"
  );
  for (const uid of recipients) {
    insertRec.run(id, uid);
  }
  return id;
}

export function enrichTrip(db, trip) {
  if (!trip) return null;
  const van = db.prepare("SELECT * FROM vans WHERE id = ?").get(trip.van_id);
  const baseStops = db
    .prepare(
      "SELECT seq, name, scheduled_time, lat, lng FROM van_stops WHERE van_id = ? ORDER BY seq ASC"
    )
    .all(trip.van_id);
  const stops = trip.run === "Afternoon" ? afternoonStops(baseStops) : baseStops;
  const driver = trip.driver_id
    ? db.prepare("SELECT id, name, contact FROM users WHERE id = ?").get(trip.driver_id)
    : null;
  const roster = db
    .prepare(
      `SELECT tr.*, c.name AS child_name, c.grade, c.school, c.parent_id
       FROM trip_roster tr
       JOIN children c ON c.id = tr.child_id
       WHERE tr.trip_id = ?
       ORDER BY tr.id ASC`
    )
    .all(trip.id);

  return {
    ...trip,
    van,
    driver,
    stops,
    roster,
  };
}
