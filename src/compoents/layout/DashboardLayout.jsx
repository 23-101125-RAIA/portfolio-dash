import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Search, LayoutGrid, Mail, Layers, LogOut } from "lucide-react";
import { useAdminProfile, clearAdminProfile } from "./useAdminProfile";
import { supabase } from "../../supabaseClient";
import VintageButtonFill from "../common/VintageButtonFill";
import clipImg from "../../assets/imgs/clip.png";
import dividerImg from "../../assets/imgs/divider.png";
import sunImg from "../../assets/imgs/sun.png";
import "./DashboardLayout.css";

const ROUTES = {
  profile: "/profile",
  login: "/login",
};

const NAV_ITEMS = [
  { id: "overview", to: "/dashboard", label: "Dashboard Overview", icon: LayoutGrid, end: true },
  { id: "messages", to: "/messages", label: "Contact Messages", icon: Mail, badgeKey: "messages" },
  { id: "content", to: "/content", label: "Site Content Manager", icon: Layers },
];

const DEFAULT_USER = {
  name: "Raia Yakout",
  role: "Lead Curator",
  id: "Admin ID #1",
  avatar: sunImg,
};

let introDone = false;

function DashboardLayout({ children, badges = {}, current }) {
  const profile = useAdminProfile();
  const user = profile
    ? {
        name: profile.full_name,
        role: profile.role,
        id: profile.admin_label,
        avatar: profile.avatar_url || DEFAULT_USER.avatar,
      }
    : DEFAULT_USER;

  const initials = (user.name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const navigate = useNavigate();
  const location = useLocation();
  const searchRef = useRef(null);
  const paperRef = useRef(null);
  const rangesRef = useRef([]);
  const [query, setQuery] = useState("");
  const [total, setTotal] = useState(0);
  const [active, setActive] = useState(0);
  const [intro] = useState(() => !introDone);
  const [veil, setVeil] = useState(intro);

  useEffect(() => {
    introDone = true;
  }, []);

  const isMac = useMemo(() => /Mac|iPhone|iPad/.test(navigator.platform), []);

  const paint = useCallback((index) => {
    if (!window.CSS || !CSS.highlights) return;
    const ranges = rangesRef.current;
    CSS.highlights.delete("search-active");
    if (!ranges.length) return;
    const current = ranges[index];
    CSS.highlights.set("search-active", new window.Highlight(current));
    const el = current.startContainer.parentElement;
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);

  const runSearch = useCallback(
    (value, keepIndex = false) => {
      if (!window.CSS || !CSS.highlights) return;
      CSS.highlights.delete("search-hit");
      CSS.highlights.delete("search-active");
      rangesRef.current = [];
      const term = value.trim().toLowerCase();
      if (!term || !paperRef.current) {
        setTotal(0);
        setActive(0);
        return;
      }
      const walker = document.createTreeWalker(paperRef.current, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
          const tag = node.parentElement && node.parentElement.tagName;
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA") return NodeFilter.FILTER_REJECT;
          return node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      const ranges = [];
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const text = node.nodeValue.toLowerCase();
        let from = 0;
        let at = text.indexOf(term, from);
        while (at !== -1) {
          const range = new Range();
          range.setStart(node, at);
          range.setEnd(node, at + term.length);
          ranges.push(range);
          from = at + term.length;
          at = text.indexOf(term, from);
        }
      }
      rangesRef.current = ranges;
      if (ranges.length) CSS.highlights.set("search-hit", new window.Highlight(...ranges));
      setTotal(ranges.length);
      const next = keepIndex ? Math.min(active, Math.max(ranges.length - 1, 0)) : 0;
      setActive(next);
      if (!keepIndex) paint(next);
      else if (ranges.length) CSS.highlights.set("search-active", new window.Highlight(ranges[next]));
    },
    [active, paint]
  );

  useEffect(() => {
    runSearch(query);
  }, [query, location.pathname]);

  useEffect(() => {
    if (!paperRef.current) return;
    let timer;
    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => runSearch(query, true), 150);
    });
    observer.observe(paperRef.current, { childList: true, subtree: true, characterData: true });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [query, runSearch]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current && searchRef.current.focus();
        searchRef.current && searchRef.current.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (window.CSS && CSS.highlights) {
        CSS.highlights.delete("search-hit");
        CSS.highlights.delete("search-active");
      }
    };
  }, []);

  const logout = async () => {
    await supabase.auth.signOut();
    clearAdminProfile();
    navigate(ROUTES.login, { replace: true });
  };

  const onSearchKey = (e) => {
    if (e.key === "Escape") {
      setQuery("");
      e.target.blur();
    }
    if (e.key === "Enter" && total > 0) {
      e.preventDefault();
      const next = e.shiftKey ? (active - 1 + total) % total : (active + 1) % total;
      setActive(next);
      paint(next);
    }
  };

  return (
    <div className={`dash${intro ? " is-intro" : ""}`}>
      {veil && (
        <div className="dash-veil" aria-hidden="true">
          <div className="dash-veil-half is-top" />
          <div
            className="dash-veil-half is-bottom"
            onAnimationEnd={(e) => e.target === e.currentTarget && setVeil(false)}
          />
        </div>
      )}

      <aside className="dash-side">
        <div className="dash-brand">
          <h1 className="dash-brand-name">
            <span className="dash-brand-full">{user.name}</span>
            <span className="dash-brand-short">{initials}</span>
          </h1>
          <span className="dash-brand-sub">/ Curatorial Studio</span>
        </div>

        <img className="dash-divider" src={dividerImg} alt="" />

        <span className="dash-section-label">Workspace</span>

        <nav className="dash-nav">
          {NAV_ITEMS.map(({ id, to, label, icon: Icon, end, badgeKey }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              aria-label={label}
              title={label}
              className={({ isActive }) =>
                `dash-link vintage-btn-fill${(current ? current === id : isActive) ? " is-active" : ""}`
              }
            >
              <span className="dash-link__wave is-dark" aria-hidden="true" />
              <span className="dash-link__wave is-cream" aria-hidden="true" />
              <span className="vintage-btn-fill__rise vintage-btn-fill__rise--dark" aria-hidden="true" />
              <span className="vintage-btn-fill__rise vintage-btn-fill__rise--cream" aria-hidden="true" />
              <span className="vintage-btn-fill__label">
                <Icon size="1.1em" strokeWidth={1.8} />
                <span className="dash-link-text">{label}</span>
                {badgeKey && badges[badgeKey] > 0 && <span className="dash-badge">{badges[badgeKey]}</span>}
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="dash-logout-wrap">
          <VintageButtonFill onClick={logout}>
            <LogOut size="1.1em" strokeWidth={1.8} />
            <span className="dash-logout-text">Logout</span>
          </VintageButtonFill>
        </div>
      </aside>

      <header className="dash-head">
        <label className="dash-search">
          <Search size="1.1em" strokeWidth={1.8} />
          <input
            ref={searchRef}
            type="text"
            value={query}
            placeholder="Quick search..."
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
          />
          {query.trim() ? (
            <span className="dash-search-key">{total ? `${active + 1}/${total}` : "0"}</span>
          ) : (
            <span className="dash-search-key">{isMac ? "⌘ K" : "Ctrl K"}</span>
          )}
        </label>

        <button type="button" className="dash-user" onClick={() => navigate(ROUTES.profile)}>
          <img src={user.avatar} alt="" />
          <span className="dash-user-info">
            <strong>
              {user.name} - {user.role}
            </strong>
            <small>{user.id}</small>
          </span>
        </button>
      </header>

      <main className="dash-main">
        <img className="dash-clip" src={clipImg} alt="" />
        <div className="dash-paper bkk" ref={paperRef}>
          <div className="dash-content">{children}</div>
        </div>
      </main>

      <div className="dash-frame" aria-hidden="true">
        <span className="is-bottom" />
        <span className="is-right" />
        <span className="is-tl" />
        <span className="is-tr" />
        <span className="is-bl" />
        <span className="is-br" />
      </div>
    </div>
  );
}

export default DashboardLayout;