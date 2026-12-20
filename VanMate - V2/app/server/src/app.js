import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import {
  ROLE_NAMES,
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  requireRole,
} from "./auth.js";
import {
  makeId,
  todayKey,
  currentMonthKey,
  formatMoney,
  normalizeContact,
  getVanOccupied,
  enrichVans,
  getLedger,
  recordAudit,
  createAlert,
  enrichTrip,
} from "./helpers.js";

export function createApp(db, options = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "vanmate-v2" });
  });

  // --- Auth Routes ---
  app.get("/api/auth/demo-accounts", (_req, res) => {
    const demos = db
      .prepare(
        "SELECT id, role, name, contact FROM users WHERE is_demo = 1 ORDER BY CASE role WHEN 'parent' THEN 1 WHEN 'driver' THEN 2 WHEN 'owner' THEN 3 ELSE 4 END"
      )
      .all();
    res.json({ accounts: demos, roleNames: ROLE_NAMES });
  });

  app.post("/api/auth/login", (req, res) => {
    const { role, contact, password } = req.body || {};
    if (!Object.hasOwn(ROLE_NAMES, role)) {
      return res.status(400).json({ error: "Choose a valid role." });
    }
    const normalized = normalizeContact(contact);
    if (!normalized || !password) {
      return res.status(400).json({ error: "Enter your email or phone and password." });
    }
    const user = db
      .prepare("SELECT * FROM users WHERE role = ? AND contact = ?")
      .get(role, normalized);
    if (!user || !verifyPassword(password, user.salt, user.password_hash)) {
      return res
        .status(401)
        .json({ error: "Invalid credentials. Check your role, contact, and password." });
    }
    const safeUser = {
      id: user.id,
      role: user.role,
      name: user.name,
      contact: user.contact,
    };
    const token = signToken(safeUser);
    res.json({ token, user: safeUser });
  });

  app.post("/api/auth/register", (req, res) => {
    const { role, name, contact, password } = req.body || {};
    const cleanName = String(name ?? "").trim();
    const normalized = normalizeContact(contact);
    if (!Object.hasOwn(ROLE_NAMES, role)) {
      return res.status(400).json({ error: "Choose a valid role." });
    }
    if (!cleanName) {
      return res.status(400).json({ error: "Enter your full name." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$|^\+?\d{7,15}$/.test(normalized)) {
      return res.status(400).json({ error: "Enter a valid email address or phone number." });
    }
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters." });
    }
    const existing = db
      .prepare("SELECT id FROM users WHERE role = ? AND contact = ?")
      .get(role, normalized);
    if (existing) {
      return res
        .status(409)
        .json({ error: "An account already uses those details for this role." });
    }
    const id = makeId("usr-");
    const { salt, hash } = hashPassword(password);
    db.prepare(
      "INSERT INTO users (id, role, name, contact, password_hash, salt, is_demo, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)"
    ).run(id, role, cleanName, normalized, hash, salt, Date.now());
    const safeUser = { id, role, name: cleanName, contact: normalized };
    const token = signToken(safeUser);
    res.status(201).json({ token, user: safeUser });
  });

  app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // --- Unified State Snapshot ---
  app.get("/api/state", requireAuth, (req, res) => {
    const user = req.user;
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month)
      ? req.query.month
      : currentMonthKey();

    const vans = enrichVans(db);
    const drivers = db
      .prepare("SELECT id, name, contact FROM users WHERE role = 'driver' ORDER BY name ASC")
      .all();

    let children = [];
    if (user.role === "parent") {
      children = db
        .prepare("SELECT * FROM children WHERE parent_id = ? ORDER BY created_at DESC")
        .all(user.id);
    } else {
      children = db
        .prepare(
          `SELECT c.*, u.name AS parent_name, u.contact AS parent_contact
           FROM children c
           LEFT JOIN users u ON u.id = c.parent_id
           ORDER BY c.name ASC`
        )
        .all();
    }

    const seatsQuery = `
      SELECT s.*, c.name AS child_name, c.grade, c.school, c.parent_id, v.route_name
      FROM seats s
      JOIN children c ON c.id = s.child_id
      JOIN vans v ON v.id = s.van_id
      ${user.role === "parent" ? "WHERE c.parent_id = ?" : ""}
      ORDER BY s.created_at DESC
    `;
    const seats =
      user.role === "parent"
        ? db.prepare(seatsQuery).all(user.id)
        : db.prepare(seatsQuery).all();

    const absencesQuery = `
      SELECT a.*, c.name AS child_name, c.parent_id
      FROM absences a
      JOIN children c ON c.id = a.child_id
      ${user.role === "parent" ? "WHERE c.parent_id = ?" : ""}
      ORDER BY a.date DESC, a.created_at DESC
    `;
    const absences =
      user.role === "parent"
        ? db.prepare(absencesQuery).all(user.id)
        : db.prepare(absencesQuery).all();

    const activeTripsRows = db
      .prepare("SELECT * FROM trips WHERE status = 'InProgress' ORDER BY started_at DESC")
      .all();
    const activeTrips = activeTripsRows.map((t) => enrichTrip(db, t));

    const completedTripsRows = db
      .prepare("SELECT * FROM trips WHERE status = 'Completed' ORDER BY ended_at DESC LIMIT 25")
      .all();
    const completedTrips = completedTripsRows.map((t) => enrichTrip(db, t));

    // Parent's relevant active trip
    let parentActiveTrip = null;
    if (user.role === "parent") {
      const approvedVanIds = new Set(
        seats.filter((s) => s.status === "Approved").map((s) => s.van_id)
      );
      parentActiveTrip = activeTrips.find((t) => approvedVanIds.has(t.van_id)) || null;
    }

    // Fee ledgers
    const ledgers = {};
    const targetChildren =
      user.role === "parent"
        ? children
        : children.filter((c) =>
            seats.some((s) => s.child_id === c.id && s.status === "Approved")
          );
    for (const c of targetChildren) {
      ledgers[c.id] = getLedger(db, c.id, month);
    }

    const alerts = db
      .prepare(
        `SELECT a.*, ar.read_at
         FROM alerts a
         JOIN alert_recipients ar ON ar.alert_id = a.id
         WHERE ar.user_id = ?
         ORDER BY a.created_at DESC
         LIMIT 50`
      )
      .all(user.id);

    let reports = [];
    if (user.role === "owner") {
      reports = db
        .prepare(
          `SELECT r.*, u.name AS reporter_name
           FROM reports r
           LEFT JOIN users u ON u.id = r.reporter_id
           ORDER BY r.created_at DESC`
        )
        .all();
    } else if (user.role === "admin") {
      reports = db
        .prepare(
          `SELECT r.*, u.name AS reporter_name
           FROM reports r
           LEFT JOIN users u ON u.id = r.reporter_id
           WHERE r.type IN ('Emergency', 'Safety incident')
           ORDER BY r.created_at DESC`
        )
        .all();
    } else {
      reports = db
        .prepare(
          "SELECT * FROM reports WHERE reporter_id = ? ORDER BY created_at DESC"
        )
        .all(user.id);
    }

    const audit =
      user.role === "owner" || user.role === "admin"
        ? db
            .prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60")
            .all()
        : [];

    res.json({
      month,
      user,
      vans,
      drivers,
      children,
      seats,
      absences,
      activeTrips,
      parentActiveTrip,
      completedTrips,
      ledgers,
      alerts,
      reports,
      audit,
    });
  });

  // --- Children (Parent) ---
  app.post("/api/children", requireAuth, requireRole("parent"), (req, res) => {
    const name = String(req.body?.name ?? "").trim();
    const school = String(req.body?.school ?? "").trim() || "FAST-NUCES CFD";
    const grade = String(req.body?.grade ?? "").trim();
    if (!name || !grade) {
      return res.status(400).json({ error: "Enter student name and program/grade." });
    }
    const id = makeId("ch-");
    db.prepare(
      "INSERT INTO children (id, parent_id, name, grade, school, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, req.user.id, name, grade, school, Date.now());
    recordAudit(db, req.user, "Student profile created", name);
    res.status(201).json({ id, name, grade, school });
  });

  app.delete("/api/children/:id", requireAuth, requireRole("parent"), (req, res) => {
    const child = db
      .prepare("SELECT * FROM children WHERE id = ? AND parent_id = ?")
      .get(req.params.id, req.user.id);
    if (!child) return res.status(404).json({ error: "Student profile not found." });
    db.prepare("DELETE FROM children WHERE id = ?").run(child.id);
    recordAudit(db, req.user, "Student profile removed", child.name);
    res.json({ ok: true });
  });

  // --- Vans & Routes ---
  app.post("/api/vans", requireAuth, requireRole("owner", "admin"), (req, res) => {
    const id = String(req.body?.id ?? "")
      .trim()
      .toUpperCase();
    const plate = String(req.body?.plate ?? "").trim().toUpperCase();
    const routeName = String(req.body?.route_name ?? "").trim();
    const capacity = Number(req.body?.capacity);
    const monthlyFee = Number(req.body?.monthly_fee || 5000);
    const stops = Array.isArray(req.body?.stops) ? req.body.stops : [];

    if (!id || !plate || !routeName) {
      return res.status(400).json({ error: "Enter van ID, plate number, and route name." });
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 60) {
      return res.status(400).json({ error: "Capacity must be between 1 and 60." });
    }
    if (db.prepare("SELECT id FROM vans WHERE id = ?").get(id)) {
      return res.status(409).json({ error: "A van with that ID already exists." });
    }
    const cleanStops = stops
      .map((s) => ({
        name: String(s?.name ?? "").trim(),
        scheduled_time: String(s?.scheduled_time ?? "").trim(),
      }))
      .filter((s) => s.name && s.scheduled_time);
    const uniqueNames = new Set(cleanStops.map((s) => s.name));
    if (cleanStops.length < 2 || uniqueNames.size !== cleanStops.length) {
      return res.status(400).json({ error: "Provide at least 2 uniquely named stops with times." });
    }

    const now = Date.now();
    db.prepare(
      "INSERT INTO vans (id, plate, driver_id, owner_id, capacity, base_occupied, monthly_fee, route_name, active_lat, active_lng, progress_pct, created_at) VALUES (?, ?, NULL, ?, ?, 0, ?, ?, 31.415, 73.112, 0, ?)"
    ).run(id, plate, req.user.id, capacity, monthlyFee, routeName, now);

    const insStop = db.prepare(
      "INSERT INTO van_stops (van_id, seq, name, scheduled_time, lat, lng) VALUES (?, ?, ?, ?, ?, ?)"
    );
    cleanStops.forEach((s, idx) => {
      const lat = 31.405 + idx * 0.015;
      const lng = 73.105 + idx * 0.012;
      insStop.run(id, idx + 1, s.name, s.scheduled_time, lat, lng);
    });
    recordAudit(db, req.user, "Van added", `${id} · ${routeName}`);
    res.status(201).json({ id });
  });

  app.put("/api/vans/:id", requireAuth, requireRole("driver", "owner"), (req, res) => {
    const van = db.prepare("SELECT * FROM vans WHERE id = ?").get(req.params.id);
    if (!van) return res.status(404).json({ error: "Van not found." });
    if (req.user.role === "driver" && van.driver_id !== req.user.id) {
      return res.status(403).json({ error: "You can only edit your assigned vehicle." });
    }
    const plate = String(req.body?.plate ?? "").trim().toUpperCase();
    const routeName = String(req.body?.route_name ?? "").trim();
    const capacity = Number(req.body?.capacity);
    const monthlyFee = Number(req.body?.monthly_fee ?? van.monthly_fee);
    const stops = Array.isArray(req.body?.stops) ? req.body.stops : [];

    const occupied = getVanOccupied(db, van);
    if (!Number.isInteger(capacity) || capacity < occupied || capacity > 60) {
      return res.status(400).json({
        error: `Capacity must cover ${occupied} occupied seats and be at most 60.`,
      });
    }
    if (!plate || !routeName) {
      return res.status(400).json({ error: "Enter plate number and route name." });
    }
    const cleanStops = stops
      .map((s) => ({
        name: String(s?.name ?? "").trim(),
        scheduled_time: String(s?.scheduled_time ?? "").trim(),
      }))
      .filter((s) => s.name && s.scheduled_time);
    const stopNames = cleanStops.map((s) => s.name);
    if (cleanStops.length < 2 || new Set(stopNames).size !== cleanStops.length) {
      return res.status(400).json({ error: "Provide at least 2 uniquely named stops with times." });
    }

    const activeSeats = db
      .prepare(
        "SELECT stop_name FROM seats WHERE van_id = ? AND status IN ('Approved', 'Pending')"
      )
      .all(van.id);
    const missingStop = activeSeats.find((s) => !stopNames.includes(s.stop_name));
    if (missingStop) {
      return res.status(400).json({
        error: `Keep pickup stop "${missingStop.stop_name}" while seats are assigned to it.`,
      });
    }

    db.prepare(
      "UPDATE vans SET plate = ?, route_name = ?, capacity = ?, monthly_fee = ? WHERE id = ?"
    ).run(plate, routeName, capacity, monthlyFee, van.id);
    db.prepare("DELETE FROM van_stops WHERE van_id = ?").run(van.id);
    const insStop = db.prepare(
      "INSERT INTO van_stops (van_id, seq, name, scheduled_time, lat, lng) VALUES (?, ?, ?, ?, ?, ?)"
    );
    cleanStops.forEach((s, idx) => {
      insStop.run(van.id, idx + 1, s.name, s.scheduled_time, 31.405 + idx * 0.015, 73.105 + idx * 0.012);
    });
    recordAudit(db, req.user, "Route updated", `${van.id} · ${routeName}`);
    res.json({ ok: true });
  });

  app.patch("/api/vans/:id/driver", requireAuth, requireRole("owner", "admin"), (req, res) => {
    const van = db.prepare("SELECT * FROM vans WHERE id = ?").get(req.params.id);
    if (!van) return res.status(404).json({ error: "Van not found." });
    const active = db
      .prepare("SELECT id FROM trips WHERE van_id = ? AND status = 'InProgress'")
      .get(van.id);
    if (active) {
      return res
        .status(400)
        .json({ error: "End the active trip on this van before reassigning its driver." });
    }
    const driverId = req.body?.driver_id ? String(req.body.driver_id) : null;
    let driverName = "Unassigned";
    if (driverId) {
      const drv = db
        .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'driver'")
        .get(driverId);
      if (!drv) return res.status(400).json({ error: "Select a valid driver." });
      driverName = drv.name;
      // Unassign driver from any other van first
      db.prepare("UPDATE vans SET driver_id = NULL WHERE driver_id = ? AND id != ?").run(
        driverId,
        van.id
      );
    }
    db.prepare("UPDATE vans SET driver_id = ? WHERE id = ?").run(driverId, van.id);
    recordAudit(db, req.user, "Driver allocated", `${van.id} · ${driverName}`);
    res.json({ ok: true });
  });

  // --- Seats ---
  app.post("/api/seats", requireAuth, requireRole("parent"), (req, res) => {
    const { child_id, van_id, stop_name } = req.body || {};
    const child = db
      .prepare("SELECT * FROM children WHERE id = ? AND parent_id = ?")
      .get(child_id, req.user.id);
    const van = db.prepare("SELECT * FROM vans WHERE id = ?").get(van_id);
    const stop = db
      .prepare("SELECT * FROM van_stops WHERE van_id = ? AND name = ?")
      .get(van_id, stop_name);
    if (!child || !van || !stop) {
      return res.status(400).json({ error: "Choose a valid student, van, and pickup stop." });
    }
    if (getVanOccupied(db, van) >= van.capacity) {
      return res.status(400).json({ error: "This van has reached full capacity." });
    }
    const existing = db
      .prepare(
        "SELECT id FROM seats WHERE child_id = ? AND status IN ('Approved', 'Pending')"
      )
      .get(child.id);
    if (existing) {
      return res
        .status(409)
        .json({ error: "This student already has an approved seat or pending request." });
    }
    const id = makeId("seat-");
    db.prepare(
      "INSERT INTO seats (id, child_id, van_id, stop_name, status, created_at) VALUES (?, ?, ?, ?, 'Pending', ?)"
    ).run(id, child.id, van.id, stop.name, Date.now());
    recordAudit(db, req.user, "Seat requested", `${child.name} · ${van.id}`);
    res.status(201).json({ id, status: "Pending" });
  });

  app.patch("/api/seats/:id", requireAuth, requireRole("driver", "owner"), (req, res) => {
    const seat = db
      .prepare("SELECT * FROM seats WHERE id = ? AND status = 'Pending'")
      .get(req.params.id);
    if (!seat) {
      return res.status(404).json({ error: "Pending seat request not found." });
    }
    const action = req.body?.status;
    if (!["Approved", "Rejected"].includes(action)) {
      return res.status(400).json({ error: "Status must be Approved or Rejected." });
    }
    const van = db.prepare("SELECT * FROM vans WHERE id = ?").get(seat.van_id);
    if (req.user.role === "driver" && van.driver_id !== req.user.id) {
      return res.status(403).json({ error: "You can only review requests for your assigned van." });
    }
    if (action === "Approved" && getVanOccupied(db, van) >= van.capacity) {
      return res.status(400).json({ error: "This van is already full." });
    }
    db.prepare("UPDATE seats SET status = ? WHERE id = ?").run(action, seat.id);
    const child = db.prepare("SELECT * FROM children WHERE id = ?").get(seat.child_id);
    createAlert(db, {
      title: `Seat ${action.toLowerCase()}`,
      detail: `${child.name} · ${van.id} (${seat.stop_name})`,
      category: "info",
      vanId: van.id,
      userIds: [child.parent_id],
    });
    recordAudit(db, req.user, `Seat ${action.toLowerCase()}`, `${child.name} · ${van.id}`);
    res.json({ ok: true, status: action });
  });

  app.delete("/api/seats/:id", requireAuth, requireRole("driver", "owner", "parent"), (req, res) => {
    const seat = db.prepare("SELECT * FROM seats WHERE id = ?").get(req.params.id);
    if (!seat) return res.status(404).json({ error: "Seat record not found." });
    const child = db.prepare("SELECT * FROM children WHERE id = ?").get(seat.child_id);
    if (req.user.role === "parent" && (child.parent_id !== req.user.id || seat.status !== "Pending")) {
      return res.status(403).json({ error: "You can only cancel your own pending seat requests." });
    }
    db.prepare("DELETE FROM seats WHERE id = ?").run(seat.id);
    recordAudit(db, req.user, "Seat removed", `${child.name} · ${seat.van_id}`);
    res.json({ ok: true });
  });

  // --- Absences ---
  app.post("/api/absences", requireAuth, requireRole("parent"), (req, res) => {
    const { child_id, date, run, reason = "" } = req.body || {};
    const child = db
      .prepare("SELECT * FROM children WHERE id = ? AND parent_id = ?")
      .get(child_id, req.user.id);
    const seat =
      child &&
      db
        .prepare("SELECT * FROM seats WHERE child_id = ? AND status = 'Approved'")
        .get(child.id);
    if (!seat || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayKey() || !["Morning", "Afternoon"].includes(run)) {
      return res.status(400).json({ error: "Choose an approved rider, a future or today's date, and a run." });
    }
    const dup = db
      .prepare("SELECT id FROM absences WHERE child_id = ? AND date = ? AND run = ?")
      .get(child.id, date, run);
    if (dup) {
      return res.status(409).json({ error: "Absence already reported for this run." });
    }
    const cutoff = run === "Morning" ? "07:00" : "12:00";
    const activeTrip = db
      .prepare(
        "SELECT id FROM trips WHERE van_id = ? AND date = ? AND run = ? AND status = 'InProgress'"
      )
      .get(seat.van_id, date, run);
    const status =
      activeTrip || Date.now() >= new Date(`${date}T${cutoff}:00`).getTime()
        ? "Late notice"
        : "Confirmed";

    const id = makeId("abs-");
    db.prepare(
      "INSERT INTO absences (id, child_id, date, run, status, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, child.id, date, run, status, String(reason).trim(), Date.now());
    recordAudit(db, req.user, "Absence reported", `${child.name} · ${date} (${status})`);
    res.status(201).json({ id, status });
  });

  // --- Trips & Live Attendance ---
  app.post("/api/trips/start", requireAuth, requireRole("driver"), (req, res) => {
    const { van_id, run } = req.body || {};
    const van = db.prepare("SELECT * FROM vans WHERE id = ?").get(van_id);
    if (!van || !["Morning", "Afternoon"].includes(run)) {
      return res.status(400).json({ error: "Choose a valid van and run." });
    }
    if (van.driver_id !== req.user.id) {
      return res.status(403).json({ error: "You can only start a trip for your assigned vehicle." });
    }
    const existing = db
      .prepare("SELECT id FROM trips WHERE van_id = ? AND status = 'InProgress'")
      .get(van.id);
    if (existing) {
      return res.status(409).json({ error: "A trip is already in progress on this van." });
    }
    const date = todayKey();
    const approved = db
      .prepare(
        `SELECT s.child_id, s.stop_name, c.parent_id
         FROM seats s
         JOIN children c ON c.id = s.child_id
         WHERE s.van_id = ? AND s.status = 'Approved'`
      )
      .all(van.id);

    const eligible = approved.filter(
      (s) =>
        !db
          .prepare(
            "SELECT id FROM absences WHERE child_id = ? AND date = ? AND run = ? AND status = 'Confirmed'"
          )
          .get(s.child_id, date, run)
    );

    const tripId = makeId("trp-");
    const now = Date.now();
    db.prepare(
      "INSERT INTO trips (id, van_id, driver_id, run, date, status, started_at, updated_at, current_stop_idx) VALUES (?, ?, ?, ?, ?, 'InProgress', ?, ?, 0)"
    ).run(tripId, van.id, req.user.id, run, date, now, now);

    const insRoster = db.prepare(
      "INSERT INTO trip_roster (trip_id, child_id, stop_name, status, marked_at) VALUES (?, ?, ?, 'Waiting', NULL)"
    );
    for (const item of eligible) {
      insRoster.run(tripId, item.child_id, item.stop_name);
    }

    const firstStop = db
      .prepare("SELECT lat, lng FROM van_stops WHERE van_id = ? ORDER BY seq ASC LIMIT 1")
      .get(van.id);
    if (firstStop) {
      db.prepare("UPDATE vans SET active_lat = ?, active_lng = ?, progress_pct = 10 WHERE id = ?").run(
        firstStop.lat,
        firstStop.lng,
        van.id
      );
    }

    createAlert(db, {
      title: "Trip started",
      detail: `${van.id} · ${run} run departed`,
      category: "trip",
      vanId: van.id,
      userIds: eligible.map((e) => e.parent_id),
    });
    recordAudit(db, req.user, "Trip started", `${van.id} · ${run}`);
    res.status(201).json({ id: tripId });
  });

  app.post("/api/trips/:id/attendance", requireAuth, requireRole("driver"), (req, res) => {
    const trip = db
      .prepare("SELECT * FROM trips WHERE id = ? AND status = 'InProgress'")
      .get(req.params.id);
    if (!trip || trip.driver_id !== req.user.id) {
      return res.status(404).json({ error: "Active trip not found for your account." });
    }
    const { child_id, status } = req.body || {};
    if (!["Boarded", "Not present", "Dropped"].includes(status)) {
      return res.status(400).json({ error: "Invalid attendance status." });
    }
    const entry = db
      .prepare("SELECT * FROM trip_roster WHERE trip_id = ? AND child_id = ?")
      .get(trip.id, child_id);
    if (!entry) return res.status(404).json({ error: "Student is not on this trip roster." });
    if (status === "Dropped" && entry.status !== "Boarded") {
      return res.status(400).json({ error: "Student must be boarded before marking dropped." });
    }
    if ((status === "Boarded" || status === "Not present") && entry.status !== "Waiting") {
      return res.status(400).json({ error: "Attendance has already been marked for this student." });
    }

    const now = Date.now();
    db.prepare("UPDATE trip_roster SET status = ?, marked_at = ? WHERE id = ?").run(
      status,
      now,
      entry.id
    );
    db.prepare("UPDATE trips SET updated_at = ? WHERE id = ?").run(now, trip.id);

    const child = db.prepare("SELECT * FROM children WHERE id = ?").get(child_id);
    createAlert(db, {
      title: status,
      detail: `${child.name} · ${trip.van_id} (${entry.stop_name})`,
      category: "trip",
      vanId: trip.van_id,
      userIds: [child.parent_id],
    });
    recordAudit(db, req.user, "Attendance recorded", `${child.name} · ${status}`);
    res.json({ ok: true });
  });

  app.post("/api/trips/:id/drop-all", requireAuth, requireRole("driver"), (req, res) => {
    const trip = db
      .prepare("SELECT * FROM trips WHERE id = ? AND status = 'InProgress'")
      .get(req.params.id);
    if (!trip || trip.driver_id !== req.user.id) {
      return res.status(404).json({ error: "Active trip not found." });
    }
    const boarded = db
      .prepare(
        `SELECT tr.*, c.name AS child_name, c.parent_id
         FROM trip_roster tr JOIN children c ON c.id = tr.child_id
         WHERE tr.trip_id = ? AND tr.status = 'Boarded'`
      )
      .all(trip.id);
    if (!boarded.length) {
      return res.status(400).json({ error: "No boarded students to drop." });
    }
    const now = Date.now();
    const upd = db.prepare("UPDATE trip_roster SET status = 'Dropped', marked_at = ? WHERE id = ?");
    for (const item of boarded) {
      upd.run(now, item.id);
      createAlert(db, {
        title: "Dropped at campus",
        detail: `${item.child_name} · ${trip.van_id}`,
        category: "trip",
        vanId: trip.van_id,
        userIds: [item.parent_id],
      });
    }
    db.prepare("UPDATE trips SET updated_at = ? WHERE id = ?").run(now, trip.id);
    recordAudit(db, req.user, "Dropped all at campus", `${trip.van_id} · ${boarded.length} students`);
    res.json({ ok: true, count: boarded.length });
  });

  app.post("/api/trips/:id/advance", requireAuth, requireRole("driver"), (req, res) => {
    const trip = db
      .prepare("SELECT * FROM trips WHERE id = ? AND status = 'InProgress'")
      .get(req.params.id);
    if (!trip || trip.driver_id !== req.user.id) {
      return res.status(404).json({ error: "Active trip not found." });
    }
    const stops = db
      .prepare("SELECT * FROM van_stops WHERE van_id = ? ORDER BY seq ASC")
      .all(trip.van_id);
    const nextIdx = Math.min(stops.length - 1, trip.current_stop_idx + 1);
    const stop = stops[nextIdx];
    const pct = stops.length > 1 ? Math.round((nextIdx / (stops.length - 1)) * 100) : 100;
    const now = Date.now();
    db.prepare("UPDATE trips SET current_stop_idx = ?, updated_at = ? WHERE id = ?").run(
      nextIdx,
      now,
      trip.id
    );
    if (stop) {
      db.prepare("UPDATE vans SET active_lat = ?, active_lng = ?, progress_pct = ? WHERE id = ?").run(
        stop.lat,
        stop.lng,
        pct,
        trip.van_id
      );
    }
    res.json({ ok: true, current_stop_idx: nextIdx, progress_pct: pct });
  });

  app.post("/api/trips/:id/delay", requireAuth, requireRole("driver"), (req, res) => {
    const trip = db
      .prepare("SELECT * FROM trips WHERE id = ? AND status = 'InProgress'")
      .get(req.params.id);
    if (!trip || trip.driver_id !== req.user.id) {
      return res.status(404).json({ error: "Active trip not found." });
    }
    const minutes = Number(req.body?.minutes);
    const reason = String(req.body?.reason ?? "").trim();
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180 || !reason) {
      return res.status(400).json({ error: "Enter valid delay minutes (1–180) and reason." });
    }
    db.prepare(
      "UPDATE trips SET delay_minutes = ?, delay_reason = ?, updated_at = ? WHERE id = ?"
    ).run(minutes, reason, Date.now(), trip.id);
    const parentIds = db
      .prepare(
        "SELECT c.parent_id FROM trip_roster tr JOIN children c ON c.id = tr.child_id WHERE tr.trip_id = ?"
      )
      .all(trip.id)
      .map((r) => r.parent_id);

    createAlert(db, {
      title: `Trip delay (${minutes} min)`,
      detail: `${trip.van_id} · ${reason}`,
      category: "delay",
      vanId: trip.van_id,
      userIds: parentIds,
    });
    recordAudit(db, req.user, "Delay flagged", `${trip.van_id} · ${minutes} min (${reason})`);
    res.json({ ok: true });
  });

  app.post("/api/trips/:id/sos", requireAuth, requireRole("driver"), (req, res) => {
    const trip = db
      .prepare("SELECT * FROM trips WHERE id = ? AND status = 'InProgress'")
      .get(req.params.id);
    if (!trip || trip.driver_id !== req.user.id) {
      return res.status(404).json({ error: "Active trip not found." });
    }
    const detail =
      String(req.body?.reason ?? "").trim() ||
      "Driver triggered emergency SOS alert and requested immediate attention.";
    const repId = makeId("rep-");
    const now = Date.now();
    db.prepare(
      "INSERT INTO reports (id, van_id, reporter_id, type, detail, reviewed, created_at) VALUES (?, ?, ?, 'Emergency', ?, 0, ?)"
    ).run(repId, trip.van_id, req.user.id, detail, now);

    const parentIds = db
      .prepare(
        "SELECT c.parent_id FROM trip_roster tr JOIN children c ON c.id = tr.child_id WHERE tr.trip_id = ?"
      )
      .all(trip.id)
      .map((r) => r.parent_id);

    createAlert(db, {
      title: "Emergency SOS alert",
      detail: `${trip.van_id} · ${detail}`,
      category: "emergency",
      vanId: trip.van_id,
      targetRole: "admin",
      userIds: parentIds,
    });
    createAlert(db, {
      title: "Emergency SOS alert",
      detail: `${trip.van_id} · ${detail}`,
      category: "emergency",
      vanId: trip.van_id,
      targetRole: "owner",
    });
    recordAudit(db, req.user, "Emergency SOS sent", `${trip.van_id} · ${detail}`);
    res.status(201).json({ ok: true, reportId: repId });
  });

  app.post("/api/trips/:id/end", requireAuth, requireRole("driver"), (req, res) => {
    const trip = db
      .prepare("SELECT * FROM trips WHERE id = ? AND status = 'InProgress'")
      .get(req.params.id);
    if (!trip || trip.driver_id !== req.user.id) {
      return res.status(404).json({ error: "Active trip not found." });
    }
    const now = Date.now();
    db.prepare(
      "UPDATE trips SET status = 'Completed', ended_at = ?, updated_at = ? WHERE id = ?"
    ).run(now, now, trip.id);
    db.prepare("UPDATE vans SET progress_pct = 100 WHERE id = ?").run(trip.van_id);
    const parentIds = db
      .prepare(
        "SELECT c.parent_id FROM trip_roster tr JOIN children c ON c.id = tr.child_id WHERE tr.trip_id = ?"
      )
      .all(trip.id)
      .map((r) => r.parent_id);

    createAlert(db, {
      title: "Trip completed",
      detail: `${trip.van_id} · ${trip.run} run completed`,
      category: "trip",
      vanId: trip.van_id,
      userIds: parentIds,
    });
    recordAudit(db, req.user, "Trip completed", `${trip.van_id} · ${trip.run}`);
    res.json({ ok: true });
  });

  // --- Payments & Fee Reminders ---
  app.post("/api/payments", requireAuth, requireRole("driver", "owner"), (req, res) => {
    const { child_id, month, amount, method = "Cash", reference = "" } = req.body || {};
    const child = db.prepare("SELECT * FROM children WHERE id = ?").get(child_id);
    const seat =
      child &&
      db
        .prepare("SELECT * FROM seats WHERE child_id = ? AND status = 'Approved'")
        .get(child.id);
    if (!child || !seat) {
      return res.status(400).json({ error: "Choose a student with an approved seat." });
    }
    if (req.user.role === "driver") {
      const van = db.prepare("SELECT * FROM vans WHERE id = ?").get(seat.van_id);
      if (van.driver_id !== req.user.id) {
        return res.status(403).json({ error: "You can only record fees for students on your van." });
      }
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({ error: "Choose a valid fee month (YYYY-MM)." });
    }
    const ledger = getLedger(db, child.id, month);
    const numAmount = Number(amount);
    if (!Number.isInteger(numAmount) || numAmount < 1 || numAmount > ledger.balance) {
      return res.status(400).json({
        error: `Enter a whole amount between PKR 1 and ${formatMoney(ledger.balance)}.`,
      });
    }
    const id = makeId("pay-");
    const receiptNo = "VM-R" + Math.floor(1000 + Math.random() * 9000);
    db.prepare(
      "INSERT INTO payments (id, receipt_no, child_id, amount, method, month, paid_date, reference, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      id,
      receiptNo,
      child.id,
      numAmount,
      String(method),
      month,
      todayKey(),
      String(reference).trim(),
      req.user.name,
      Date.now()
    );
    createAlert(db, {
      title: "Payment recorded",
      detail: `${formatMoney(numAmount)} received for ${child.name} · Receipt ${receiptNo}`,
      category: "fee",
      vanId: seat.van_id,
      userIds: [child.parent_id],
    });
    recordAudit(db, req.user, "Payment recorded", `${child.name} · ${receiptNo}`);
    res.status(201).json({ id, receipt_no: receiptNo });
  });

  app.post("/api/payments/remind", requireAuth, requireRole("driver", "owner"), (req, res) => {
    const { child_id, month = currentMonthKey() } = req.body || {};
    const child = db.prepare("SELECT * FROM children WHERE id = ?").get(child_id);
    if (!child) return res.status(404).json({ error: "Student not found." });
    const ledger = getLedger(db, child.id, month);
    if (!ledger.balance) {
      return res.status(400).json({ error: "This student has no outstanding balance." });
    }
    createAlert(db, {
      title: "Fee reminder",
      detail: `${child.name} · ${formatMoney(ledger.balance)} outstanding for ${month}`,
      category: "fee",
      userIds: [child.parent_id],
    });
    recordAudit(db, req.user, "Fee reminder sent", `${child.name} (${month})`);
    res.json({ ok: true });
  });

  // --- Announcements & Alerts ---
  app.post("/api/alerts/announce", requireAuth, requireRole("driver", "owner"), (req, res) => {
    const vanId = String(req.body?.van_id ?? "all");
    const detail = String(req.body?.detail ?? "").trim();
    if (!detail) return res.status(400).json({ error: "Enter an announcement message." });

    const parentRows =
      vanId === "all"
        ? db
            .prepare(
              "SELECT DISTINCT c.parent_id FROM seats s JOIN children c ON c.id = s.child_id WHERE s.status = 'Approved'"
            )
            .all()
        : db
            .prepare(
              "SELECT DISTINCT c.parent_id FROM seats s JOIN children c ON c.id = s.child_id WHERE s.status = 'Approved' AND s.van_id = ?"
            )
            .all(vanId);

    createAlert(db, {
      title: "Announcement",
      detail,
      category: "info",
      vanId: vanId === "all" ? null : vanId,
      userIds: parentRows.map((r) => r.parent_id),
    });
    recordAudit(db, req.user, "Announcement sent", vanId === "all" ? "All vans" : vanId);
    res.status(201).json({ ok: true });
  });

  app.patch("/api/alerts/:id/read", requireAuth, (req, res) => {
    db.prepare(
      "UPDATE alert_recipients SET read_at = ? WHERE alert_id = ? AND user_id = ?"
    ).run(Date.now(), req.params.id, req.user.id);
    res.json({ ok: true });
  });

  app.post("/api/alerts/read-all", requireAuth, (req, res) => {
    db.prepare(
      "UPDATE alert_recipients SET read_at = ? WHERE user_id = ? AND read_at IS NULL"
    ).run(Date.now(), req.user.id);
    res.json({ ok: true });
  });

  // --- Support & Incidents ---
  app.post("/api/reports", requireAuth, requireRole("parent", "admin", "driver"), (req, res) => {
    const { van_id, type, detail } = req.body || {};
    const cleanDetail = String(detail ?? "").trim();
    if (!db.prepare("SELECT id FROM vans WHERE id = ?").get(van_id)) {
      return res.status(400).json({ error: "Select a valid van." });
    }
    if (!["Service complaint", "Safety incident", "Emergency"].includes(type)) {
      return res.status(400).json({ error: "Select a valid issue type." });
    }
    if (!cleanDetail) {
      return res.status(400).json({ error: "Enter incident details." });
    }
    const id = makeId("rep-");
    db.prepare(
      "INSERT INTO reports (id, van_id, reporter_id, type, detail, reviewed, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)"
    ).run(id, van_id, req.user.id, type, cleanDetail, Date.now());

    createAlert(db, {
      title: type,
      detail: `${van_id} · ${cleanDetail}`,
      category: type === "Emergency" ? "emergency" : "info",
      vanId: van_id,
      targetRole: "owner",
    });
    if (type !== "Service complaint") {
      createAlert(db, {
        title: type,
        detail: `${van_id} · ${cleanDetail}`,
        category: type === "Emergency" ? "emergency" : "info",
        vanId: van_id,
        targetRole: "admin",
      });
    }
    recordAudit(db, req.user, "Incident submitted", `${van_id} · ${type}`);
    res.status(201).json({ id });
  });

  app.patch("/api/reports/:id/review", requireAuth, requireRole("owner", "admin"), (req, res) => {
    const report = db.prepare("SELECT * FROM reports WHERE id = ?").get(req.params.id);
    if (!report) return res.status(404).json({ error: "Report not found." });
    db.prepare(
      "UPDATE reports SET reviewed = 1, reviewed_by = ?, reviewed_at = ? WHERE id = ?"
    ).run(req.user.name, Date.now(), report.id);
    recordAudit(db, req.user, "Incident reviewed", `${report.van_id} · ${report.type}`);
    res.json({ ok: true });
  });

  // --- Analytics & Reports (Owner & Admin) ---
  app.get("/api/analytics", requireAuth, requireRole("owner", "admin"), (req, res) => {
    const from = req.query.from || "2026-01-01";
    const to = req.query.to || todayKey();

    const paymentsByMethod = db
      .prepare(
        "SELECT method, SUM(amount) AS total, COUNT(*) AS count FROM payments WHERE paid_date BETWEEN ? AND ? GROUP BY method"
      )
      .all(from, to);

    const paymentsByMonth = db
      .prepare(
        "SELECT month, SUM(amount) AS total, COUNT(*) AS count FROM payments GROUP BY month ORDER BY month ASC"
      )
      .all();

    const paymentEntries = db
      .prepare(
        `SELECT p.*, c.name AS child_name
         FROM payments p
         JOIN children c ON c.id = p.child_id
         WHERE p.paid_date BETWEEN ? AND ?
         ORDER BY p.paid_date DESC`
      )
      .all(from, to);

    const attendanceSummary = db
      .prepare(
        `SELECT tr.status, COUNT(*) AS count
         FROM trip_roster tr
         JOIN trips t ON t.id = tr.trip_id
         WHERE t.date BETWEEN ? AND ?
         GROUP BY tr.status`
      )
      .all(from, to);

    const tripCount = db
      .prepare("SELECT COUNT(*) AS count FROM trips WHERE date BETWEEN ? AND ?")
      .get(from, to).count;

    const absenceCount = db
      .prepare("SELECT COUNT(*) AS count FROM absences WHERE date BETWEEN ? AND ?")
      .get(from, to).count;

    res.json({
      from,
      to,
      paymentsByMethod,
      paymentsByMonth,
      paymentEntries,
      attendanceSummary,
      tripCount,
      absenceCount,
    });
  });

  // Serve built React client if present
  if (options.clientDist && fs.existsSync(options.clientDist)) {
    app.use(express.static(options.clientDist));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      res.sendFile(path.join(options.clientDist, "index.html"));
    });
  }

  return app;
}
