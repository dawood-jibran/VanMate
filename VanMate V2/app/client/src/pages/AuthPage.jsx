import React, { useEffect, useState } from "react";
import { Bus, ShieldCheck, Moon, Sun, ArrowRight } from "lucide-react";
import { apiRequest } from "../api";

const ROLE_LABELS = {
  parent: "Parent",
  driver: "Driver",
  owner: "Van Owner",
  admin: "Transport Admin",
};

export default function AuthPage({ onLogin, theme, toggleTheme }) {
  const [mode, setMode] = useState("login");
  const [role, setRole] = useState("parent");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [demos, setDemos] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest("/api/auth/demo-accounts")
      .then((res) => setDemos(res.accounts || []))
      .catch(() => {});
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { role, contact, password } : { role, name, contact, password };
      const res = await apiRequest(endpoint, { method: "POST", body: payload });
      onLogin(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function quickDemoLogin(acc) {
    setError("");
    setLoading(true);
    try {
      const res = await apiRequest("/api/auth/login", {
        method: "POST",
        body: { role: acc.role, contact: acc.contact, password: "VanMate123" },
      });
      onLogin(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-brand-panel">
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="brand-pill">
              <span className="brand-dot" />
              <span>VanMate v2</span>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              title="Toggle light/dark mode"
              style={{ background: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.2)", color: "#fff" }}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
          <h1>Every school & campus trip, accounted for.</h1>
          <p>
            Full-stack transport operations connecting parents, drivers, fleet owners, and campus
            transport offices in real time.
          </p>
        </div>

        <div className="auth-highlights">
          <div className="auth-highlight-card">
            <strong>Live Route Tracking</strong>
            <span>Follow van stops, boarding updates, and campus ETAs.</span>
          </div>
          <div className="auth-highlight-card">
            <strong>Driver Trip Console</strong>
            <span>One-tap boarding attendance, delays, and 5s SOS alerts.</span>
          </div>
          <div className="auth-highlight-card">
            <strong>Fee Ledger & Receipts</strong>
            <span>Track monthly balances and print QR-verified receipts.</span>
          </div>
          <div className="auth-highlight-card">
            <strong>SQLite Persistence</strong>
            <span>Real accounts, fleet allocation, analytics, and audit trails.</span>
          </div>
        </div>
      </aside>

      <main className="auth-form-card">
        <div className="card-header">
          <div>
            <h2 style={{ fontSize: "22px", fontWeight: 800 }}>
              {mode === "login" ? "Welcome back" : "Create an account"}
            </h2>
            <p className="card-sub">
              {mode === "login"
                ? "Sign in with your role credentials or try a demo workspace."
                : "Register a new account persisted in the VanMate database."}
            </p>
          </div>
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${mode === "login" ? "active" : ""}`}
              onClick={() => {
                setMode("login");
                setError("");
              }}
            >
              Log in
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === "register" ? "active" : ""}`}
              onClick={() => {
                setMode("register");
                setError("");
              }}
            >
              Sign up
            </button>
          </div>
        </div>

        {error && (
          <div className="error-box" role="alert">
            {error}
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          <label className="field">
            <span>Workspace Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value)} required>
              {Object.entries(ROLE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          {mode === "register" && (
            <label className="field">
              <span>Full Name</span>
              <input
                type="text"
                required
                maxLength={70}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ayesha Ali"
              />
            </label>
          )}

          <label className="field">
            <span>Email or Phone</span>
            <input
              type="text"
              required
              maxLength={120}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="e.g. parent@example.com or +923001234567"
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </label>

          <button type="submit" className="btn" disabled={loading}>
            {loading ? "Signing in…" : mode === "login" ? "Log in to workspace" : "Create account"}
            <ArrowRight size={15} />
          </button>
        </form>

        {mode === "login" && demos.length > 0 && (
          <div style={{ display: "grid", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-muted)" }}>
                INSTANT DEMO WORKSPACES
              </span>
              <span className="badge">
                <ShieldCheck size={12} /> One-click sign in
              </span>
            </div>
            <div className="demo-grid">
              {demos.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  className="demo-card"
                  disabled={loading}
                  onClick={() => quickDemoLogin(acc)}
                >
                  <div className="role-tag">{ROLE_LABELS[acc.role] || acc.role}</div>
                  <div className="name">{acc.name}</div>
                  <div className="muted" style={{ fontSize: "11px" }}>
                    {acc.contact}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
