"use strict";

const Store = (() => {
  const key = "vanmate-demo-v1";
  const roleNames = {
    parent: "Parent",
    driver: "Driver",
    owner: "Van Owner",
    admin: "School Admin",
  };
  const demos = {
    parent: { id: "parent", name: "Ayesha Ali" },
    driver: { id: "driver", name: "Kamran Malik" },
    owner: { id: "owner", name: "Imran Malik" },
    admin: { id: "admin", name: "School Administrator" },
  };
  const seed = {
    accounts: [],
    children: [
      {
        id: "sara",
        parent: "parent",
        name: "Sara Ali",
        grade: "5",
        school: "City School",
      },
      {
        id: "bilal",
        parent: "parent",
        name: "Bilal Ali",
        grade: "3",
        school: "City School",
      },
      {
        id: "hamza",
        parent: "demo-other",
        name: "Hamza Shah",
        grade: "6",
        school: "City School",
      },
    ],
    vans: [
      {
        id: "VM-204",
        plate: "FDV-204",
        capacity: 14,
        base: 10,
        route: "Morning run",
        stops: [
          ["Canal View Gate", "07:12"],
          ["Central Market", "07:22"],
          ["City School", "07:36"],
        ],
      },
      {
        id: "VM-317",
        plate: "FDV-317",
        capacity: 14,
        base: 14,
        route: "Morning run",
        stops: [
          ["Green Park", "07:15"],
          ["City School", "07:36"],
        ],
      },
    ],
    seats: [
      {
        id: "seat-sara",
        child: "sara",
        van: "VM-204",
        stop: "Canal View Gate",
        status: "Approved",
      },
      {
        id: "seat-hamza",
        child: "hamza",
        van: "VM-204",
        stop: "Central Market",
        status: "Approved",
      },
    ],
    absences: [],
    trip: null,
    trips: [],
    payments: [
      {
        id: "VM-R108",
        child: "sara",
        amount: 3000,
        method: "Cash",
        month: "2026-11",
        date: "2026-11-24",
        reference: "",
      },
    ],
    alerts: [],
    reports: [],
    audit: [],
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
    return (
      globalThis.crypto?.randomUUID?.() ??
      Date.now().toString(36) + Math.random().toString(36).slice(2)
    );
  }

  async function hash(password, salt) {
    const bytes = new TextEncoder().encode(salt + ":" + password);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  }

  function session() {
    const data = JSON.parse(
      sessionStorage.getItem("vanmate-session") || "null",
    );
    if (data && data.expires > Date.now()) return data;
    sessionStorage.removeItem("vanmate-session");
    return null;
  }

  function signIn(account) {
    sessionStorage.setItem(
      "vanmate-session",
      JSON.stringify({
        id: account.id,
        role: account.role,
        name: account.name,
        expires: Date.now() + 60 * 60 * 1000,
      }),
    );
  }

  function signOut() {
    sessionStorage.removeItem("vanmate-session");
  }

  return { roleNames, demos, read, update, id, hash, session, signIn, signOut };
})();
