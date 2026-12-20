import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";

async function startTestServer() {
  const db = createDatabase(":memory:");
  const app = createApp(db);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { server, baseUrl, db };
}

async function api(baseUrl, path, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test("VanMate v2 full-stack API flows", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Health & demo accounts
    const health = await api(baseUrl, "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    const demos = await api(baseUrl, "/api/auth/demo-accounts");
    assert.equal(demos.data.accounts.length, 4);

    // 2. Parent sign-in & add child & request seat
    const parentLogin = await api(baseUrl, "/api/auth/login", {
      method: "POST",
      body: { role: "parent", contact: "parent@example.com", password: "VanMate123" },
    });
    assert.equal(parentLogin.status, 200);
    const parentToken = parentLogin.data.token;

    const parentState = await api(baseUrl, "/api/state", { token: parentToken });
    assert.equal(parentState.data.children.length, 2);
    assert.ok(parentState.data.parentActiveTrip);

    const addChild = await api(baseUrl, "/api/children", {
      method: "POST",
      token: parentToken,
      body: { name: "Zoya Ali", grade: "BS CS · Fall 26", school: "FAST-NUCES CFD" },
    });
    assert.equal(addChild.status, 201);

    const reqSeat = await api(baseUrl, "/api/seats", {
      method: "POST",
      token: parentToken,
      body: { child_id: addChild.data.id, van_id: "VM-204", stop_name: "D-Ground" },
    });
    assert.equal(reqSeat.status, 201);

    // 3. Driver sign-in, attendance, advance, delay, SOS, end trip
    const driverLogin = await api(baseUrl, "/api/auth/login", {
      method: "POST",
      body: { role: "driver", contact: "driver@example.com", password: "VanMate123" },
    });
    assert.equal(driverLogin.status, 200);
    const driverToken = driverLogin.data.token;

    const drvState = await api(baseUrl, "/api/state", { token: driverToken });
    const activeTrip = drvState.data.activeTrips.find((t) => t.van_id === "VM-204");
    assert.ok(activeTrip);

    const boardHamza = await api(baseUrl, `/api/trips/${activeTrip.id}/attendance`, {
      method: "POST",
      token: driverToken,
      body: { child_id: "hamza", status: "Boarded" },
    });
    assert.equal(boardHamza.status, 200);

    const adv = await api(baseUrl, `/api/trips/${activeTrip.id}/advance`, {
      method: "POST",
      token: driverToken,
    });
    assert.equal(adv.status, 200);
    assert.equal(adv.data.current_stop_idx, 2);

    const dropAll = await api(baseUrl, `/api/trips/${activeTrip.id}/drop-all`, {
      method: "POST",
      token: driverToken,
    });
    assert.equal(dropAll.status, 200);
    assert.equal(dropAll.data.count, 2);

    const sos = await api(baseUrl, `/api/trips/${activeTrip.id}/sos`, {
      method: "POST",
      token: driverToken,
      body: { reason: "Traffic block near Canal Road" },
    });
    assert.equal(sos.status, 201);

    const end = await api(baseUrl, `/api/trips/${activeTrip.id}/end`, {
      method: "POST",
      token: driverToken,
    });
    assert.equal(end.status, 200);

    // 4. Owner approves seat & records payment & views analytics
    const ownerLogin = await api(baseUrl, "/api/auth/login", {
      method: "POST",
      body: { role: "owner", contact: "owner@example.com", password: "VanMate123" },
    });
    const ownerToken = ownerLogin.data.token;

    const approve = await api(baseUrl, `/api/seats/${reqSeat.data.id}`, {
      method: "PATCH",
      token: ownerToken,
      body: { status: "Approved" },
    });
    assert.equal(approve.status, 200);

    const analytics = await api(baseUrl, "/api/analytics", { token: ownerToken });
    assert.equal(analytics.status, 200);
    assert.ok(analytics.data.tripCount >= 4);

    // 5. Register new user
    const reg = await api(baseUrl, "/api/auth/register", {
      method: "POST",
      body: {
        role: "parent",
        name: "Test Parent",
        contact: "newparent@example.com",
        password: "Password123",
      },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
  } finally {
    server.close();
  }
});
