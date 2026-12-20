import React, { useCallback, useEffect, useState } from "react";
import {
  Home,
  Users,
  MapPin,
  Bus,
  CalendarOff,
  CreditCard,
  LifeBuoy,
  Play,
  Route,
  History,
  Megaphone,
  BarChart3,
  ShieldAlert,
  FileWarning,
  Bell,
  Moon,
  Sun,
  LogOut,
  RefreshCw,
  Menu,
  X,
  CheckCheck,
} from "lucide-react";
import { apiRequest, formatClock, getStoredToken, setStoredToken } from "./api";
import AuthPage from "./pages/AuthPage";
import ParentViews from "./pages/ParentViews";
import DriverViews from "./pages/DriverViews";
import OwnerViews from "./pages/OwnerViews";
import AdminViews from "./pages/AdminViews";

const NAV_BY_ROLE = {
  parent: [
    { id: "home", label: "Dashboard", icon: Home },
    { id: "track", label: "Live Track", icon: MapPin },
    { id: "children", label: "Children", icon: Users },
    { id: "vans", label: "Find a Van", icon: Bus },
    { id: "absences", label: "Absences", icon: CalendarOff },
    { id: "fees", label: "Fees & Receipts", icon: CreditCard },
    { id: "support", label: "Support", icon: LifeBuoy },
  ],
  driver: [
    { id: "home", label: "Dashboard", icon: Home },
    { id: "trip", label: "Active Trip", icon: Play },
    { id: "roster", label: "Roster & Seats", icon: Users },
    { id: "route", label: "Route & Stops", icon: Route },
    { id: "fees", label: "Fee Collection", icon: CreditCard },
    { id: "history", label: "Trip History", icon: History },
    { id: "announce", label: "Announcements", icon: Megaphone },
  ],
  owner: [
    { id: "home", label: "Overview", icon: Home },
    { id: "fleet", label: "Fleet & Drivers", icon: Bus },
    { id: "requests", label: "Seat Requests", icon: Users },
    { id: "fees", label: "Fee Ledger", icon: CreditCard },
    { id: "reports", label: "Analytics & PDF", icon: BarChart3 },
    { id: "incidents", label: "Incidents & Audit", icon: ShieldAlert },
  ],
  admin: [
    { id: "home", label: "Oversight", icon: Home },
    { id: "vans", label: "Registered Vans", icon: Bus },
    { id: "incidents", label: "Safety Alerts", icon: ShieldAlert },
    { id: "report", label: "Log Incident", icon: FileWarning },
  ],
};

const ROLE_TITLES = {
  parent: "Parent Portal",
  driver: "Driver Console",
  owner: "Fleet Owner",
  admin: "Transport Office",
};

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem("vanmate_theme") || "light");
  const [token, setToken] = useState(() => getStoredToken());
  const [state, setState] = useState(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [tab, setTab] = useState("home");
  const [toast, setToast] = useState(null);
  const [showNotifs, setShowNotifs] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("vanmate_theme", theme);
  }, [theme]);

  const notify = useCallback((text, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiRequest(`/api/state?month=${month}`, { token });
      setState(data);
    } catch (err) {
      if (err.message.toLowerCase().includes("authentication")) {
        setStoredToken(null);
        setToken(null);
        setState(null);
      } else {
        notify(err.message, true);
      }
    } finally {
      setLoading(false);
    }
  }, [token, month, notify]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!token) return;
    const id = setInterval(refresh, 15000);
    return () => clearInterval(id);
  }, [token, refresh]);

  function handleLogin(newToken) {
    setStoredToken(newToken);
    setToken(newToken);
    setTab("home");
    setLoading(true);
  }

  function handleLogout() {
    setStoredToken(null);
    setToken(null);
    setState(null);
    setShowNotifs(false);
    setTab("home");
  }

  async function markAllRead() {
    try {
      await apiRequest("/api/alerts/read-all", { method: "POST" });
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function markRead(alertId) {
    try {
      await apiRequest(`/api/alerts/${alertId}/read`, { method: "PATCH" });
      await refresh();
    } catch {
      // ignore
    }
  }

  if (!token || (!state && !loading)) {
    return (
      <>
        <AuthPage
          onLogin={handleLogin}
          theme={theme}
          toggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        />
        {toast && <div className={`toast ${toast.isError ? "error" : ""}`}>{toast.text}</div>}
      </>
    );
  }

  if (!state) {
    return (
      <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center" }}>
        <p className="muted">Loading VanMate v2 workspace…</p>
      </div>
    );
  }

  const navItems = NAV_BY_ROLE[state.user.role] || [];
  const alerts = state.alerts || [];
  const unreadCount = alerts.filter((a) => !a.read_at).length;
  const initials = state.user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "open" : ""}`}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div className="brand-pill">
              <span className="brand-dot" />
              <span>VanMate v2</span>
            </div>
            <div className="brand-sub" style={{ marginTop: "4px" }}>
              {ROLE_TITLES[state.user.role]}
            </div>
          </div>
          {mobileMenu && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => setMobileMenu(false)}
              aria-label="Close navigation"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <nav className="nav-list" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${tab === item.id ? "active" : ""}`}
                onClick={() => {
                  setTab(item.id);
                  setMobileMenu(false);
                }}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="avatar">{initials}</div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 800,
                  fontSize: "13px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {state.user.name}
              </div>
              <div className="muted" style={{ fontSize: "11px" }}>
                {state.user.contact}
              </div>
            </div>
          </div>

          <button type="button" className="btn secondary sm" onClick={handleLogout}>
            <LogOut size={14} /> Switch Role / Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setMobileMenu(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <div>
              <strong style={{ fontSize: "15px" }}>
                {navItems.find((n) => n.id === tab)?.label || "Dashboard"}
              </strong>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={refresh}
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              title="Toggle light/dark mode"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowNotifs((s) => !s)}
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell size={16} />
              {unreadCount > 0 && <span className="notif-count">{unreadCount}</span>}
            </button>
          </div>
        </header>

        <main className="content">
          {state.user.role === "parent" && (
            <ParentViews
              tab={tab}
              setTab={setTab}
              state={state}
              month={month}
              setMonth={setMonth}
              refresh={refresh}
              notify={notify}
            />
          )}
          {state.user.role === "driver" && (
            <DriverViews
              tab={tab}
              setTab={setTab}
              state={state}
              month={month}
              setMonth={setMonth}
              refresh={refresh}
              notify={notify}
            />
          )}
          {state.user.role === "owner" && (
            <OwnerViews
              tab={tab}
              setTab={setTab}
              state={state}
              month={month}
              setMonth={setMonth}
              refresh={refresh}
              notify={notify}
            />
          )}
          {state.user.role === "admin" && (
            <AdminViews
              tab={tab}
              setTab={setTab}
              state={state}
              refresh={refresh}
              notify={notify}
            />
          )}
        </main>
      </div>

      {showNotifs && (
        <aside className="notif-drawer" aria-label="Notifications">
          <div className="card-header">
            <strong style={{ fontSize: "15px" }}>Notifications ({unreadCount} unread)</strong>
            <div style={{ display: "flex", gap: "6px" }}>
              {unreadCount > 0 && (
                <button type="button" className="btn secondary sm" onClick={markAllRead}>
                  <CheckCheck size={14} /> Mark all
                </button>
              )}
              <button type="button" className="icon-btn" onClick={() => setShowNotifs(false)}>
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="list-stack">
            {alerts.length === 0 ? (
              <p className="muted">No notifications yet.</p>
            ) : (
              alerts.map((a) => (
                <div
                  key={a.id}
                  className="list-item"
                  onClick={() => !a.read_at && markRead(a.id)}
                  style={{
                    cursor: a.read_at ? "default" : "pointer",
                    borderColor: a.read_at ? "var(--border)" : "var(--primary)",
                  }}
                >
                  <div className="list-item-main">
                    <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                      <strong>{a.title}</strong>
                      {!a.read_at && <span className="badge">New</span>}
                    </div>
                    <span>{a.detail}</span>
                    <span style={{ fontSize: "11px" }}>{formatClock(a.created_at)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {toast && (
        <div className={`toast ${toast.isError ? "error" : ""}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}
