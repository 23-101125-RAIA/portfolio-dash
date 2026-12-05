import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Layers, Wrench, Mail, Pencil, Trash2, Plus } from "lucide-react";
import DashboardLayout from "../compoents/layout/DashboardLayout";
import VintageButton from "../compoents/common/VintageButton";
import VintageButtonFill from "../compoents/common/VintageButtonFill";
import { supabase } from "../supabaseClient";
import { useAdminProfile } from "../compoents/layout/useAdminProfile";
import { useUnreadCount } from "../compoents/layout/useUnreadCount";
import "./Dashboard.css";

const T = {
  projects: "projects",
  categories: "categories",
  projectCategories: "project_categories",
  tools: "tools",
  projectDetailTools: "project_detail_tools",
  activity: "activity_log",
};

const ROUTES = {
  addProject: "/content",
  categories: "/content",
  tools: "/content",
  inbox: "/messages",
};

const ACTIONS = {
  create: { verb: "Added", icon: Plus, tone: "green" },
  update: { verb: "Updated", icon: Pencil, tone: "green" },
  delete: { verb: "Deleted", icon: Trash2, tone: "red" },
};

const EMPTY = {
  projects: null,
  tools: null,
  edits: null,
  series: [],
  topTool: null,
  log: [],
  syncedAt: null,
};

async function fetchAll() {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [projects, edits, cats, links, toolLinks, toolRows, log] = await Promise.all([
    supabase.from(T.projects).select("*", { count: "exact", head: true }),
    supabase.from(T.activity).select("*", { count: "exact", head: true }).gte("created_at", since),
    supabase.from(T.categories).select("*"),
    supabase.from(T.projectCategories).select("*"),
    supabase.from(T.projectDetailTools).select("tool_id"),
    supabase.from(T.tools).select("tool_id, tool_name"),
    supabase.from(T.activity).select("*").order("created_at", { ascending: false }).limit(10),
  ]);

  const rows = (r) => (r.error || !r.data ? [] : r.data);

  const perCategory = {};
  rows(links).forEach((l) => {
    perCategory[l.category_id] = (perCategory[l.category_id] || 0) + 1;
  });

  const series = rows(cats)
    .map((c) => {
      const id = c.category_id ?? c.id;
      return {
        id,
        name: c.category_name ?? c.name ?? c.title ?? c.label ?? "Untitled",
        count: perCategory[id] || 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  const usage = {};
  rows(toolLinks).forEach((r) => {
    usage[r.tool_id] = (usage[r.tool_id] || 0) + 1;
  });
  let topTool = null;
  rows(toolRows).forEach((t) => {
    const n = usage[t.tool_id] || 0;
    if (n > 0 && (!topTool || n > topTool.count)) topTool = { name: t.tool_name, count: n };
  });

  return {
    projects: projects.error ? null : projects.count,
    tools: toolRows.error ? null : toolRows.data.length,
    edits: edits.error ? null : edits.count,
    series,
    topTool,
    log: rows(log),
    syncedAt: new Date(),
  };
}

function formatWhen(value) {
  const d = new Date(value);
  const now = new Date();
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
  if (d.toDateString() === new Date(now.getTime() - 86400000).toDateString()) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time}`;
}

function Count({ value, delay = 0, pad = false }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    if (typeof value !== "number") return undefined;
    let raf;
    let t0;
    const startVal = from.current;
    const timer = setTimeout(() => {
      const step = (ts) => {
        if (!t0) t0 = ts;
        const p = Math.min((ts - t0) / 900, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        const v = Math.round(startVal + (value - startVal) * eased);
        from.current = v;
        setShown(v);
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value, delay]);

  if (typeof value !== "number") return <>—</>;
  return <>{pad && shown < 100 ? String(shown).padStart(2, "0") : shown}</>;
}

function Dashboard() {
  const profile = useAdminProfile();
  const unread = useUnreadCount();
  const [data, setData] = useState(EMPTY);
  const [lead, setLead] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const alive = useRef(true);
  const logRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const next = await fetchAll();
      if (alive.current) setData(next);
    } catch (e) {}
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  useEffect(() => {
    let timer;
    const suffix = Math.random().toString(36).slice(2);
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    const channels = Object.values(T).map((table) =>
      supabase
        .channel(`dashboard-${table}-${suffix}`)
        .on("postgres_changes", { event: "*", schema: "public", table }, refresh)
        .subscribe()
    );
    window.addEventListener("focus", load);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", load);
      channels.forEach((ch) => supabase.removeChannel(ch));
    };
  }, [load]);

  useEffect(() => {
    if (document.querySelector(".dash.is-intro")) setLead(1900);
  }, []);

  const press = (fn) => (e) => {
    e.preventDefault();
    fn();
  };

  const firstName = profile && profile.full_name ? profile.full_name.split(" ")[0] : "Curator";
  const adminName = profile && profile.full_name ? profile.full_name : "Admin";
  const today = new Date()
    .toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
    .toUpperCase();
  const year = new Date().getFullYear();
  const top = data.series[0];
  const activeCategories = data.series.filter((s) => s.count > 0).length;
  const maxCount = Math.max(1, ...data.series.map((s) => s.count));
  const visibleLog = showAll ? data.log : data.log.slice(0, 4);
  const unreadCount = typeof unread === "number" ? unread : 0;
  const synced = data.syncedAt
    ? data.syncedAt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
    : "—";

  const stats = [
    { label: "Categories Active", value: data.syncedAt ? activeCategories : null, note: "Portfolio disciplines", icon: Layers, to: ROUTES.categories },
    { label: "Tools Catalogued", value: data.tools, note: "Software in your toolkit", icon: Wrench, to: ROUTES.tools },
    { label: "Unread Messages", value: unread, note: "Visitor inquiries", icon: Mail, to: ROUTES.inbox },
    { label: "Edits This Month", value: data.edits, note: "Changes in the last 30 days", icon: Pencil },
  ];

  const scrollToLog = () => {
    if (logRef.current) logRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <DashboardLayout>
      <div className="dsh">
        <header className="dsh-head">
          <div>
            <span className="dsh-eyebrow">Portfolio Administration · {today}</span>
            <h1 className="dsh-title">Welcome, {firstName}</h1>
            <p className="dsh-sub">
              {unreadCount > 0
                ? `You have ${unreadCount} unread ${unreadCount === 1 ? "inquiry" : "inquiries"} waiting.`
                : "Portfolio archive is organized and up to date."}
            </p>
          </div>
          <div className="dsh-btn" onClick={press(() => window.location.assign(ROUTES.addProject))}>
            <VintageButton>Add New Project</VintageButton>
          </div>
        </header>

        <section className="dsh-card dsh-ledger">
          <div className="dsh-ledger-top">
            <div>
              <span className="dsh-eyebrow">Antique Curatorial Ledger · {year}</span>
              <h2 className="dsh-card-title">Portfolio Archive &amp; Discipline Ledger</h2>
            </div>
            <span className="dsh-pill">Synced {synced}</span>
          </div>

          <div className="dsh-rule" />

          <div className="dsh-mini-row">
            <div className="dsh-mini">
              <span className="dsh-mini-label">Total Projects</span>
              <strong className="dsh-mini-value">
                <Count value={data.projects} delay={lead + 300} />
              </strong>
            </div>
            <div className="dsh-mini is-wide">
              <span className="dsh-mini-label">Most Used Tool</span>
              <strong className="dsh-mini-value is-text">
                {data.topTool
                  ? `${data.topTool.name} · ${data.topTool.count} ${data.topTool.count === 1 ? "project" : "projects"}`
                  : "—"}
              </strong>
            </div>
            <div className="dsh-mini is-wide">
              <span className="dsh-mini-label">Top Discipline</span>
              <strong className="dsh-mini-value is-text">
                {top && top.count > 0 ? `${top.name} · ${top.count} ${top.count === 1 ? "project" : "projects"}` : "—"}
              </strong>
            </div>
          </div>

          <div className="dsh-chart">
            {data.series.length === 0 ? (
              <p className="dsh-empty">
                {data.syncedAt ? "No categories yet. Add some to see the chart." : "Opening the ledger..."}
              </p>
            ) : (
              data.series.map((s, i) => (
                <div className="dsh-col" key={s.id ?? i} style={{ "--i": i }} title={`${s.name}: ${s.count}`}>
                  <div className="dsh-col-track">
                    <span className="dsh-col-val">{s.count}</span>
                    <span
                      className="dsh-col-fill"
                      style={{ height: `${s.count === 0 ? 3 : Math.max((s.count / maxCount) * 86, 6)}%` }}
                    />
                  </div>
                  <span className="dsh-col-label">{s.name}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <div className="dsh-stats">
          {stats.map(({ label, value, note, icon: Icon, to }, i) => {
            const inner = (
              <>
                <span className="dsh-stat-fill is-dark" aria-hidden="true" />
                <span className="dsh-stat-fill is-red" aria-hidden="true" />
                <span className="dsh-stat-icon">
                  <Icon size="1.2em" />
                </span>
                <span className="dsh-mini-label">{label}</span>
                <strong className="dsh-stat-value">
                  <Count value={value} delay={lead + 500 + i * 80} pad />
                </strong>
                <small>{note}</small>
              </>
            );
            return to ? (
              <Link key={label} to={to} className="dsh-stat" style={{ "--i": i }}>
                {inner}
              </Link>
            ) : (
              <button key={label} type="button" className="dsh-stat" style={{ "--i": i }} onClick={scrollToLog}>
                {inner}
              </button>
            );
          })}
        </div>

        <div className="dsh-bottom">
          <section className="dsh-card dsh-quick">
            <span className="dsh-eyebrow">Shortcuts</span>
            <h2 className="dsh-card-title">Quick actions</h2>

            <div className="dsh-qa-list">
              <VintageButtonFill to={ROUTES.addProject} className="is-block is-left">
                <span className="dsh-qa-text">
                  <span className="dsh-qa-title">Add New Project</span>
                  <span className="dsh-qa-sub">Create a new portfolio case study</span>
                </span>
              </VintageButtonFill>
              <VintageButtonFill to={ROUTES.categories} className="is-block is-left">
                <span className="dsh-qa-text">
                  <span className="dsh-qa-title">Manage Categories</span>
                  <span className="dsh-qa-sub">Organize your creative archive</span>
                </span>
              </VintageButtonFill>
              <VintageButtonFill to={ROUTES.inbox} className="is-block is-left">
                <span className="dsh-qa-text">
                  <span className="dsh-qa-title">Review Inquiries</span>
                  <span className="dsh-qa-sub">
                    {unreadCount > 0
                      ? `${unreadCount} ${unreadCount === 1 ? "inquiry needs" : "inquiries need"} your attention`
                      : "Your inbox is clear"}
                  </span>
                </span>
              </VintageButtonFill>
            </div>
          </section>

          <section className="dsh-card dsh-activity" ref={logRef}>
            <div className="dsh-ledger-top">
              <div>
                <span className="dsh-eyebrow">Audit Log</span>
                <h2 className="dsh-card-title">Recent activity</h2>
              </div>
              {data.log.length > 4 && (
                <div className="dsh-btn is-small" onClick={press(() => setShowAll((s) => !s))}>
                  <VintageButton>{showAll ? "Show less" : "View all"}</VintageButton>
                </div>
              )}
            </div>

            {visibleLog.length === 0 ? (
              <p className="dsh-empty">
                {data.syncedAt
                  ? "No activity yet. Changes you make in the dashboard will appear here."
                  : "Reading the log..."}
              </p>
            ) : (
              <ul className="dsh-log">
                {visibleLog.map((row, i) => {
                  const meta = ACTIONS[row.action] || ACTIONS.update;
                  const Icon = meta.icon;
                  return (
                    <li key={row.id} style={{ "--i": i }}>
                      <span className={`dsh-log-icon is-${meta.tone}`}>
                        <Icon size="1.1em" />
                      </span>
                      <div className="dsh-log-body">
                        <strong>
                          {meta.verb} '{row.title || row.entity || "item"}'
                        </strong>
                        {row.detail && <span>{row.detail}</span>}
                        <small>
                          {formatWhen(row.created_at)} · {adminName}
                        </small>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default Dashboard;