"use strict";

const Store = (() => {
  const key = "vanmate-demo-v3";
  const roleNames = { parent: "Parent", driver: "Driver", owner: "Van Owner", admin: "Uni Admin" };
  const demos = {
    parent: { id: "parent", name: "Ayesha Ali" },
    driver: { id: "driver", name: "Kamran Malik" },
    owner: { id: "owner", name: "Imran Malik" },
    admin: { id: "admin", name: "FAST CFD Transport Office" }
  };
  const seed = {
    accounts: [],
    drivers: [],
    children: [],
    vans: [],
    seats: [],
    absences: [],
    trip: null,
    trips: [],
    payments: [],
    alerts: [],
    reports: [],
    audit: []
  };

  function read() {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : structuredClone(seed);
  }

  function update(edit) {
    const state = read();
    const result = edit(state);
    localStorage.setItem(key, JSON.stringify(state));
    return result;
  }

  function id() {
    return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  async function hash(password, salt) {
    const bytes = new TextEncoder().encode(salt + ":" + password);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function session() {
    const data = JSON.parse(sessionStorage.getItem("vanmate-session") || "null");
    if (data && data.expires > Date.now()) return data;
    sessionStorage.removeItem("vanmate-session");
    return null;
  }

  function signIn(account) {
    sessionStorage.setItem("vanmate-session", JSON.stringify({
      id: account.id, role: account.role, name: account.name,
      expires: Date.now() + 60 * 60 * 1000
    }));
  }

  function signOut() {
    sessionStorage.removeItem("vanmate-session");
  }

  return { roleNames, demos, read, update, id, hash, session, signIn, signOut };
})();
