import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, Check, ChevronDown, ImagePlus, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import DashboardLayout from "../compoents/layout/DashboardLayout";
import VintageButton from "../compoents/common/VintageButton";
import VintageButtonSecondary from "../compoents/common/VintageButtonSecondary";
import { supabase } from "../supabaseClient";
import { logActivity } from "../lib/logActivity";
import "./SiteContent.css";
import "../genarel.css";

const TABS = [
  { id: "header", label: "01 Header & Footer" },
  { id: "gallery", label: "02 Gallery Page" },
  { id: "projects", label: "03 Categories & Projects pages" },
  { id: "details", label: "04 Project Details page" },
  { id: "pages", label: "05 General Site Pages" },
];

const TABLES = {
  header: { table: "header_navigation", pk: "link_id", title: "Header Links", noun: "header link" },
  footer: { table: "footer_links", pk: "link_id", title: "Footer Links", noun: "footer link" },
};

const SETTINGS = { table: "footer_settings", pk: "setting_id" };

const SETTING_FIELDS = [
  { key: "contact_email", label: "Contact Email", type: "email" },
  { key: "linkedin_url", label: "LinkedIn URL", type: "text" },
  { key: "behance_url", label: "Behance URL", type: "text" },
  { key: "github_url", label: "GitHub URL", type: "text" },
  { key: "copyright_text", label: "Copyright Text", type: "text" },
  { key: "logo_url", label: "Logo URL", type: "text" },
];

const GALLERY = { table: "gallery", pk: "gallery_id" };

const BUCKET = "gallery";
const EMPTY_PIECE = { title: "", category: "", description: "", image_url: "", display_order: "" };

const CATEGORIES = { table: "categories", pk: "category_id" };
const PROJECTS = { table: "projects", pk: "project_id" };
const LINKS = { table: "project_categories", projectCol: "project_id", categoryCol: "category_id" };
const PROJECT_BUCKET = "project-assets";
const IMAGE_KEYS = ["thumbnail_url", "thumbnail", "image_url", "cover_image", "cover_url", "cover", "image", "thumb_url", "main_image"];

const findImageKey = (row) =>
  IMAGE_KEYS.find((k) => k in row) || Object.keys(row).find((k) => /thumb|image|img|cover|photo|picture/i.test(k)) || null;

const imgSrc = (value) => {
  if (!value) return "";
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  return supabase.storage.from(PROJECT_BUCKET).getPublicUrl(String(value).replace(/^\/+/, "")).data.publicUrl;
};
const STATUS_OPTIONS = [
  { value: "published", label: "Published" },
  { value: "draft", label: "Draft" },
];
const EMPTY_CATEGORY = { category_name: "", slug: "", description: "" };
const EMPTY_PROJECT = { title: "", slug: "", description: "", thumbnail_url: "", status: "published", categoryIds: [] };

const slugify = (v) =>
  String(v || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const toNum = (v) => (/^\d+$/.test(String(v)) ? Number(v) : v);

const STATUS_KEYS = ["is_published", "published", "status", "is_visible", "visible"];

const statusOf = (row) => {
  for (const k of STATUS_KEYS) {
    const v = row[k];
    if (v === undefined || v === null || v === "") continue;
    if (typeof v === "boolean") return v ? "published" : "draft";
    return ["published", "live", "active", "true"].includes(String(v).toLowerCase().trim()) ? "published" : "draft";
  }
  return "published";
};

const statusPayload = (key, sample, value) => {
  if (!key) return {};
  if (key !== "status") return { [key]: value === "published" };
  const cap = typeof sample === "string" && /^[A-Z]/.test(sample);
  return { [key]: cap ? (value === "published" ? "Published" : "Draft") : value };
};

const fmtUpdated = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const DETAILS = { table: "project_details", pk: "detail_id", projectCol: "project_id" };
const TOOLS_TABLE = "tools";
const DETAIL_TOOLS_TABLE = "project_detail_tools";
const KNOWN_COLS = ["executive_summary", "objectives", "intended_audience", "student_role", "duration", "team_type"];
const BIG_COLS = ["executive_summary", "objectives", "intended_audience"];
const COL_LABELS = { team_type: "Output" };
const LIST_KINDS = ["images", "colors", "links"];
const IMG_RE = /image|img|photo|thumbnail|cover|gallery|banner/i;
const COLOR_RE = /colou?r|palette/i;
const LINK_RE = /link|url|website|behance|github|demo|live/i;
const PLURAL_RE = /images|imgs|photos|links|urls|gallery|list/i;

const isHiddenCol = (k) => /_id$/.test(k) || k === "id" || k === "created_at" || k === "updated_at";

const labelOf = (key) =>
  COL_LABELS[key] ||
  key
    .replace(/_url$/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());

const hasObject = (arr) => arr.some((x) => x !== null && typeof x === "object");

const inferMeta = (key, samples) => {
  const v = samples.find((x) => x !== null && x !== undefined && x !== "");
  const img = IMG_RE.test(key);
  const color = COLOR_RE.test(key);
  const link = !img && LINK_RE.test(key);
  const listKind = img ? "images" : color ? "colors" : "links";
  if (Array.isArray(v)) return hasObject(v) ? { kind: "json" } : { kind: listKind };
  if (v !== undefined && typeof v === "object") return { kind: "json" };
  if (typeof v === "boolean") return { kind: "bool" };
  if (typeof v === "number") return { kind: "number" };
  if (typeof v === "string") {
    const t = v.trim();
    if (t.startsWith("[")) {
      try {
        const arr = JSON.parse(t);
        if (Array.isArray(arr) && !hasObject(arr)) return { kind: listKind, asText: true };
      } catch (e) {
        return { kind: "text" };
      }
    }
    if (img) return { kind: "image" };
    if (color) return { kind: "colors", csv: true };
    if (link) return { kind: "link" };
    return { kind: BIG_COLS.includes(key) || t.length > 90 ? "area" : "text" };
  }
  if (color) return { kind: "colors", csv: true };
  if (img) return { kind: PLURAL_RE.test(key) ? "images" : "image" };
  if (link) return { kind: PLURAL_RE.test(key) ? "links" : "link" };
  return { kind: BIG_COLS.includes(key) ? "area" : "text" };
};

const toList = (v, meta) => {
  if (Array.isArray(v)) return v.map((x) => String(x === null || x === undefined ? "" : x));
  if (typeof v === "string" && v.trim()) {
    if (meta.asText) {
      try {
        const arr = JSON.parse(v);
        if (Array.isArray(arr)) return arr.map(String);
      } catch (e) {
        return [v];
      }
    }
    if (meta.csv) return v.split(/[,;\s]+/).filter(Boolean);
    return [v];
  }
  return [];
};

const fromList = (list, meta) => {
  const arr = list.map((x) => x.trim()).filter(Boolean);
  if (meta.csv) return arr.join(", ");
  if (meta.asText) return JSON.stringify(arr);
  return arr;
};

const toHex6 = (c) => {
  const v = String(c || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return "#000000";
};

const EMPTY_LINK = { label: "", url_path: "", display_order: "" };
const EMPTY_SETTINGS = SETTING_FIELDS.reduce((acc, f) => ({ ...acc, [f.key]: "" }), {});
const EMAIL_RE = /^\S+@\S+\.\S+$/;

const byOrder = (a, b) => Number(a.display_order || 0) - Number(b.display_order || 0);

const keyOf = (cfg, row) => {
  if (row[cfg.pk] !== undefined) return { col: cfg.pk, val: row[cfg.pk] };
  const col = Object.keys(row).find((k) => k === "id" || (k.endsWith("_id") && k !== "user_id")) || "id";
  return { col, val: row[col] };
};

const sortByKey = (cfg, list) =>
  [...list].sort((a, b) => {
    const x = keyOf(cfg, a).val;
    const y = keyOf(cfg, b).val;
    return x > y ? 1 : x < y ? -1 : 0;
  });

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const pad = (n) => String(n === null || n === undefined ? "" : n).padStart(2, "0");

const record = (action, title, detail) => {
  logActivity({ action, entity: "site_content", title, detail });
};

function ButtonLabel({ icon: Icon, children }) {
  return (
    <span className="sc-btn-label">
      <Icon size="1.1em" />
      <span>{children}</span>
    </span>
  );
}

function LinksSection({ kind, rows, loading, error, busyId, onAdd, onEdit, onDelete }) {
  const cfg = TABLES[kind];
  return (
    <section className="sc-panel">
      <div className="sc-panel-head">
        <h2 className="sc-panel-title">{cfg.title}</h2>
        <div className="sc-vb">
          <VintageButton onClick={() => onAdd(kind)}>
            <ButtonLabel icon={Plus}>Add Link</ButtonLabel>
          </VintageButton>
        </div>
      </div>

      <div className="sc-table" role="table">
        <div className="sc-row is-head" role="row">
          <span role="columnheader">Label</span>
          <span role="columnheader">URL Path</span>
          <span role="columnheader">Display Order</span>
          <span role="columnheader">Actions</span>
        </div>

        {loading && <p className="sc-empty">Opening the archive...</p>}
        {!loading && error && <p className="sc-empty is-error">{error}</p>}
        {!loading && !error && rows.length === 0 && <p className="sc-empty">No links here yet. Add the first one.</p>}

        {!loading &&
          !error &&
          rows.map((row, i) => {
            const { val } = keyOf(cfg, row);
            return (
              <div className="sc-row" role="row" key={val} style={{ "--i": Math.min(i, 10) }}>
                <strong>{row.label}</strong>
                <span>{row.url_path}</span>
                <span>{pad(row.display_order)}</span>
                <div className="sc-actions">
                  <div className={`sc-vb is-sm${busyId === `${kind}-${val}` ? " is-busy" : ""}`}>
                    <VintageButton onClick={() => onEdit(kind, row)}>
                      <ButtonLabel icon={Pencil}>Edit</ButtonLabel>
                    </VintageButton>
                  </div>
                  <div className={`sc-vb is-sm${busyId === `${kind}-${val}` ? " is-busy" : ""}`}>
                    <VintageButtonSecondary onClick={() => onDelete(kind, row)}>
                      <ButtonLabel icon={Trash2}>Delete</ButtonLabel>
                    </VintageButtonSecondary>
                  </div>
                </div>
              </div>
            );
          })}
      </div>
    </section>
  );
}

function GalleryTab({ notify, onSaved }) {
  const fileRef = useRef(null);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_PIECE);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true);
    const { data, error: err } = await supabase.from(GALLERY.table).select("*").order("display_order", { ascending: true });
    if (err) {
      setError(err.message);
    } else {
      setError("");
      setItems(data || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel("gallery-live")
      .on("postgres_changes", { event: "*", schema: "public", table: GALLERY.table }, () => load(true))
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  useEffect(() => {
    if (!modal && !confirm) return undefined;
    const onEsc = (e) => {
      if (e.key === "Escape") {
        setModal(null);
        setConfirm(null);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [modal, confirm]);

  const openAdd = () => {
    const next = items.length ? Math.max(...items.map((r) => Number(r.display_order) || 0)) + 1 : 1;
    setForm({ ...EMPTY_PIECE, display_order: String(next) });
    setModal({ mode: "create" });
  };

  const openEdit = (row) => {
    setForm({
      title: row.title || "",
      category: row.category || "",
      description: row.description || "",
      image_url: row.image_url || "",
      display_order: row.display_order === null || row.display_order === undefined ? "" : String(row.display_order),
    });
    setModal({ mode: "edit", row });
  };

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const onPickFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("error", "Invalid file", "Please choose an image file.");
      return;
    }
    setUploading(true);
    const path = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
    const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false });
    if (upErr) {
      setUploading(false);
      notify("error", "Upload failed", upErr.message);
      return;
    }
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    setForm((f) => ({ ...f, image_url: data.publicUrl }));
    setUploading(false);
    notify("success", "Image uploaded", "The image is ready to save.");
  };

  const savePiece = async () => {
    if (saving || uploading || !modal) return;
    const order = form.display_order.trim() === "" ? NaN : Number(form.display_order);
    const payload = {
      title: form.title.trim(),
      category: form.category.trim(),
      description: form.description.trim(),
      image_url: form.image_url.trim(),
      display_order: order,
    };
    if (!payload.title) {
      notify("error", "Title required", "Please enter the piece title.");
      return;
    }
    if (!payload.category) {
      notify("error", "Category required", "Please enter the category.");
      return;
    }
    if (!payload.image_url) {
      notify("error", "Image required", "Please add an image URL or upload one.");
      return;
    }
    if (!Number.isInteger(payload.display_order) || payload.display_order < 0) {
      notify("error", "Invalid order", "Display order must be a whole number.");
      return;
    }
    setSaving(true);
    try {
      if (modal.mode === "create") {
        const { data, error: err } = await supabase.from(GALLERY.table).insert(payload).select().single();
        if (err) throw err;
        setItems((list) => [...list, data].sort(byOrder));
        record("create", payload.title, "Added a gallery piece");
        notify("success", "Piece added", "The new piece is in the gallery.");
      } else {
        const { col, val } = keyOf(GALLERY, modal.row);
        const { data, error: err } = await supabase.from(GALLERY.table).update(payload).eq(col, val).select().single();
        if (err) throw err;
        setItems((list) => list.map((x) => (keyOf(GALLERY, x).val === val ? data : x)).sort(byOrder));
        record("update", payload.title, "Edited a gallery piece");
        notify("success", "Saved successfully", "Your latest changes are in the archive.");
      }
      onSaved();
      setModal(null);
    } catch (err) {
      notify("error", "Could not save", err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const removePiece = async () => {
    if (deleting || !confirm) return;
    const { col, val } = keyOf(GALLERY, confirm);
    setDeleting(true);
    const { error: err } = await supabase.from(GALLERY.table).delete().eq(col, val);
    setDeleting(false);
    if (err) {
      notify("error", "Could not delete", err.message);
      return;
    }
    setItems((list) => list.filter((x) => keyOf(GALLERY, x).val !== val));
    record("delete", confirm.title, "Removed a gallery piece");
    onSaved();
    setConfirm(null);
    notify("success", "Piece deleted", "It has been removed from the gallery.");
  };

  return (
    <>
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">{items.length} Published Pieces</span>
            <h2 className="sc-panel-title">Gallery Grid</h2>
          </div>
          <div className="sc-vb">
            <VintageButton onClick={openAdd}>
              <ButtonLabel icon={Plus}>Create New Piece</ButtonLabel>
            </VintageButton>
          </div>
        </div>

        {loading && <p className="sc-empty">Opening the archive...</p>}
        {!loading && error && <p className="sc-empty is-error">{error}</p>}
        {!loading && !error && items.length === 0 && <p className="sc-empty">No pieces yet. Create the first one.</p>}

        {!loading && !error && items.length > 0 && (
          <div className="sc-grid">
            {items.map((row, i) => (
              <article className="sc-card" key={keyOf(GALLERY, row).val} style={{ "--i": Math.min(i, 10) }}>
                <div className="sc-card-img">
                  {row.image_url ? <img src={row.image_url} alt="" loading="lazy" /> : null}
                  <span className="sc-card-badge">
                    <ImagePlus size="1em" />
                  </span>
                </div>
                <div className="sc-card-body">
                  <small className="sc-card-order">Display order: {pad(row.display_order)}</small>
                  <h3 className="sc-card-title">
                    {pad(row.display_order)} / {row.title}
                  </h3>
                  <p className="sc-card-desc">{row.description}</p>
                  <div className="sc-actions">
                    <div className="sc-vb is-sm">
                      <VintageButton onClick={() => openEdit(row)}>
                        <ButtonLabel icon={Pencil}>Edit</ButtonLabel>
                      </VintageButton>
                    </div>
                    <div className="sc-vb is-sm">
                      <VintageButtonSecondary onClick={() => setConfirm(row)}>
                        <ButtonLabel icon={Trash2}>Delete</ButtonLabel>
                      </VintageButtonSecondary>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {modal && (
        <div className="sc-overlay" onMouseDown={() => !saving && setModal(null)}>
          <div className="sc-modal is-wide" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <span className="sc-eyebrow">{modal.mode === "create" ? "New Record" : "Edit Record"}</span>
            <h2 className="sc-modal-title">{modal.mode === "create" ? "Create New Piece" : "Edit Piece"}</h2>

            <div className="sc-modal-fields">
              <div className="sc-field">
                <label className="sc-label" htmlFor="g-title">
                  Title
                </label>
                <div className="sc-input-wrap">
                  <input id="g-title" type="text" value={form.title} onChange={setField("title")} />
                </div>
              </div>

              <div className="sc-two">
                <div className="sc-field">
                  <label className="sc-label" htmlFor="g-category">
                    Category
                  </label>
                  <div className="sc-input-wrap">
                    <input id="g-category" type="text" value={form.category} onChange={setField("category")} />
                  </div>
                </div>

                <div className="sc-field">
                  <label className="sc-label" htmlFor="g-order">
                    Display Order
                  </label>
                  <div className="sc-input-wrap">
                    <input id="g-order" type="number" min="0" step="1" value={form.display_order} onChange={setField("display_order")} />
                  </div>
                </div>
              </div>

              <div className="sc-field">
                <label className="sc-label" htmlFor="g-desc">
                  Description
                </label>
                <div className="sc-input-wrap is-area">
                  <textarea id="g-desc" value={form.description} onChange={setField("description")} />
                </div>
              </div>

              <div className="sc-field">
                <label className="sc-label" htmlFor="g-image">
                  Image URL
                </label>
                <div className="sc-input-wrap">
                  <input id="g-image" type="text" value={form.image_url} onChange={setField("image_url")} />
                </div>
                <div className="sc-upload">
                  <span className="sc-preview">
                    {form.image_url ? <img src={form.image_url} alt="" /> : <ImagePlus size="1.6em" />}
                  </span>
                  <div className={`sc-vb is-sm${uploading ? " is-busy" : ""}`}>
                    <VintageButtonSecondary onClick={() => fileRef.current && fileRef.current.click()}>
                      <ButtonLabel icon={Upload}>{uploading ? "Uploading..." : "Upload Image"}</ButtonLabel>
                    </VintageButtonSecondary>
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickFile} />
                </div>
              </div>
            </div>

            <div className="sc-modal-foot">
              <div className={`sc-vb${saving ? " is-busy" : ""}`}>
                <VintageButtonSecondary onClick={() => setModal(null)}>Cancel</VintageButtonSecondary>
              </div>
              <div className={`sc-vb${saving || uploading ? " is-busy" : ""}`}>
                <VintageButton onClick={savePiece}>{saving ? "Saving..." : "Save Piece"}</VintageButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirm && (
        <div className="sc-overlay" onMouseDown={() => !deleting && setConfirm(null)}>
          <div className="sc-modal is-small" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <span className="sc-eyebrow">Confirm Removal</span>
            <h2 className="sc-modal-title">Delete this piece?</h2>
            <p className="sc-modal-text">
              &ldquo;{confirm.title}&rdquo; will be removed from the home gallery for good.
            </p>
            <div className="sc-modal-foot">
              <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                <VintageButtonSecondary onClick={() => setConfirm(null)}>Keep It</VintageButtonSecondary>
              </div>
              <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                <VintageButton onClick={removePiece}>
                  <ButtonLabel icon={Trash2}>{deleting ? "Deleting..." : "Delete Piece"}</ButtonLabel>
                </VintageButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function CategoriesTab({ notify, onSaved }) {
  const fileRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [projects, setProjects] = useState([]);
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({ categories: "", projects: "", links: "" });
  const [modal, setModal] = useState(null);
  const [catForm, setCatForm] = useState(EMPTY_CATEGORY);
  const [projForm, setProjForm] = useState(EMPTY_PROJECT);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true);
    const [c, p, l] = await Promise.all([
      supabase.from(CATEGORIES.table).select("*"),
      supabase.from(PROJECTS.table).select("*"),
      supabase.from(LINKS.table).select("*"),
    ]);
    setErrors({
      categories: c.error ? c.error.message : "",
      projects: p.error ? p.error.message : "",
      links: l.error ? l.error.message : "",
    });
    setCategories(sortByKey(CATEGORIES, c.data || []));
    setProjects(sortByKey(PROJECTS, p.data || []));
    setLinks(l.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel("categories-projects-live")
      .on("postgres_changes", { event: "*", schema: "public", table: CATEGORIES.table }, () => load(true))
      .on("postgres_changes", { event: "*", schema: "public", table: PROJECTS.table }, () => load(true))
      .on("postgres_changes", { event: "*", schema: "public", table: LINKS.table }, () => load(true))
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  useEffect(() => {
    if (!modal && !confirm) return undefined;
    const onEsc = (e) => {
      if (e.key === "Escape") {
        setModal(null);
        setConfirm(null);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [modal, confirm]);

  const hasDescription = projects.length ? "description" in projects[0] : true;
  const hasSlug = projects.length ? "slug" in projects[0] : true;
  const imageKey = projects.length ? findImageKey(projects[0]) : "thumbnail_url";
  const statusKey = projects.length ? STATUS_KEYS.find((k) => k in projects[0]) || null : "status";
  const statusSample = projects.length && statusKey ? projects[0][statusKey] : undefined;

  const nameById = categories.reduce((acc, c) => ({ ...acc, [String(keyOf(CATEGORIES, c).val)]: c.category_name }), {});

  const linkedIds = (projectId) =>
    links.filter((l) => String(l[LINKS.projectCol]) === String(projectId)).map((l) => String(l[LINKS.categoryCol]));

  const countFor = (categoryId) => links.filter((l) => String(l[LINKS.categoryCol]) === String(categoryId)).length;

  const openCategory = (mode, row) => {
    setCatForm(
      row
        ? { category_name: row.category_name || "", slug: row.slug || "", description: row.description || "" }
        : EMPTY_CATEGORY
    );
    setModal({ kind: "category", mode, row });
  };

  const openProject = (mode, row) => {
    setProjForm(
      row
        ? {
            title: row.title || "",
            slug: row.slug || "",
            description: row.description || "",
            thumbnail_url: imageKey && row[imageKey] ? row[imageKey] : "",
            status: statusOf(row),
            categoryIds: linkedIds(keyOf(PROJECTS, row).val),
          }
        : EMPTY_PROJECT
    );
    setModal({ kind: "project", mode, row });
  };

  const toggleCategory = (id) => {
    setProjForm((f) => ({
      ...f,
      categoryIds: f.categoryIds.includes(id) ? f.categoryIds.filter((x) => x !== id) : [...f.categoryIds, id],
    }));
  };

  const onPickFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("error", "Invalid file", "Please choose an image file.");
      return;
    }
    setUploading(true);
    const path = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
    const { error: upErr } = await supabase.storage.from(PROJECT_BUCKET).upload(path, file, { upsert: false });
    if (upErr) {
      setUploading(false);
      notify("error", "Upload failed", upErr.message);
      return;
    }
    const signed = await supabase.storage.from(PROJECT_BUCKET).createSignedUrl(path, 315360000);
    const url =
      signed.data && signed.data.signedUrl
        ? signed.data.signedUrl
        : supabase.storage.from(PROJECT_BUCKET).getPublicUrl(path).data.publicUrl;
    setProjForm((f) => ({ ...f, thumbnail_url: url }));
    setUploading(false);
    notify("success", "Image uploaded", "The thumbnail is ready to save.");
  };

  const saveCategory = async () => {
    const name = catForm.category_name.trim();
    const payload = {
      category_name: name,
      slug: slugify(catForm.slug || name),
      description: catForm.description.trim(),
    };
    if (!payload.category_name) {
      notify("error", "Name required", "Please enter the category name.");
      return;
    }
    if (!payload.slug) {
      notify("error", "Slug required", "Please enter a valid slug.");
      return;
    }
    if (modal.mode === "create") {
      const { error } = await supabase.from(CATEGORIES.table).insert(payload);
      if (error) throw error;
      record("create", payload.category_name, "Added a category");
      notify("success", "Category added", "The new category is in the archive.");
    } else {
      const { col, val } = keyOf(CATEGORIES, modal.row);
      const { error } = await supabase.from(CATEGORIES.table).update(payload).eq(col, val);
      if (error) throw error;
      record("update", payload.category_name, "Edited a category");
      notify("success", "Saved successfully", "Your latest changes are in the archive.");
    }
  };

  const saveProject = async () => {
    const payload = {
      title: projForm.title.trim(),
      ...(hasSlug ? { slug: slugify(projForm.slug || projForm.title) } : {}),
      ...(hasDescription ? { description: projForm.description.trim() } : {}),
      ...(imageKey ? { [imageKey]: projForm.thumbnail_url.trim() } : {}),
      ...statusPayload(statusKey, statusSample, projForm.status),
    };
    if (!payload.title) {
      notify("error", "Title required", "Please enter the project title.");
      return;
    }
    let projectId;
    let current = [];
    if (modal.mode === "create") {
      const { data, error } = await supabase.from(PROJECTS.table).insert(payload).select().single();
      if (error) throw error;
      projectId = keyOf(PROJECTS, data).val;
    } else {
      const { col, val } = keyOf(PROJECTS, modal.row);
      const { error } = await supabase.from(PROJECTS.table).update(payload).eq(col, val);
      if (error) throw error;
      projectId = val;
      current = linkedIds(val);
    }
    const remove = current.filter((id) => !projForm.categoryIds.includes(id));
    const add = projForm.categoryIds.filter((id) => !current.includes(id));
    if (remove.length) {
      const { error } = await supabase
        .from(LINKS.table)
        .delete()
        .eq(LINKS.projectCol, projectId)
        .in(LINKS.categoryCol, remove.map(toNum));
      if (error) throw error;
    }
    if (add.length) {
      const { error } = await supabase
        .from(LINKS.table)
        .insert(add.map((id) => ({ [LINKS.projectCol]: projectId, [LINKS.categoryCol]: toNum(id) })));
      if (error) throw error;
    }
    if (modal.mode === "create") {
      record("create", payload.title, "Added a project");
      notify("success", "Project added", "The new project is in the inventory.");
    } else {
      record("update", payload.title, "Edited a project");
      notify("success", "Saved successfully", "Your latest changes are in the archive.");
    }
  };

  const save = async () => {
    if (saving || uploading || !modal) return;
    setSaving(true);
    try {
      if (modal.kind === "category") await saveCategory();
      else await saveProject();
      await load(true);
      onSaved();
      setModal(null);
    } catch (err) {
      notify("error", "Could not save", err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const removeEntry = async () => {
    if (deleting || !confirm) return;
    const isCategory = confirm.kind === "category";
    const cfg = isCategory ? CATEGORIES : PROJECTS;
    const { col, val } = keyOf(cfg, confirm.row);
    setDeleting(true);
    try {
      const linkRes = await supabase
        .from(LINKS.table)
        .delete()
        .eq(isCategory ? LINKS.categoryCol : LINKS.projectCol, val);
      if (linkRes.error) throw linkRes.error;
      const { error } = await supabase.from(cfg.table).delete().eq(col, val);
      if (error) throw error;
      const title = isCategory ? confirm.row.category_name : confirm.row.title;
      record("delete", title, isCategory ? "Removed a category" : "Removed a project");
      await load(true);
      onSaved();
      setConfirm(null);
      notify("success", isCategory ? "Category deleted" : "Project deleted", "It has been removed from the archive.");
    } catch (err) {
      notify("error", "Could not delete", err.message || "Something went wrong.");
    } finally {
      setDeleting(false);
    }
  };

  const confirmTitle = confirm ? (confirm.kind === "category" ? confirm.row.category_name : confirm.row.title) : "";

  return (
    <>
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">Portfolio Structure</span>
            <h2 className="sc-panel-title">Portfolio Categories</h2>
          </div>
          <div className="sc-vb">
            <VintageButton onClick={() => openCategory("create", null)}>
              <ButtonLabel icon={Plus}>Add Category</ButtonLabel>
            </VintageButton>
          </div>
        </div>

        <div className="sc-table" role="table">
          <div className="sc-row is-cats is-head" role="row">
            <span role="columnheader">Category Name</span>
            <span role="columnheader">Slug</span>
            <span role="columnheader">Description</span>
            <span role="columnheader">Projects</span>
            <span role="columnheader">Actions</span>
          </div>

          {loading && <p className="sc-empty">Opening the archive...</p>}
          {!loading && errors.categories && <p className="sc-empty is-error">{errors.categories}</p>}
          {!loading && !errors.categories && categories.length === 0 && (
            <p className="sc-empty">No categories yet. Add the first one.</p>
          )}

          {!loading &&
            !errors.categories &&
            categories.map((row, i) => {
              const { val } = keyOf(CATEGORIES, row);
              return (
                <div className="sc-row is-cats" role="row" key={val} style={{ "--i": Math.min(i, 10) }}>
                  <strong>{row.category_name}</strong>
                  <span>/{row.slug}</span>
                  <span>{row.description}</span>
                  <span>
                    <span className="sc-chip">{countFor(val)} Projects</span>
                  </span>
                  <div className="sc-actions">
                    <div className="sc-vb is-sm">
                      <VintageButton onClick={() => openCategory("edit", row)}>
                        <ButtonLabel icon={Pencil}>Edit</ButtonLabel>
                      </VintageButton>
                    </div>
                    <div className="sc-vb is-sm">
                      <VintageButtonSecondary onClick={() => setConfirm({ kind: "category", row })}>
                        <ButtonLabel icon={Trash2}>Delete</ButtonLabel>
                      </VintageButtonSecondary>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </section>

      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">Project Database</span>
            <h2 className="sc-panel-title">Project Inventory</h2>
          </div>
          <div className="sc-vb">
            <VintageButton onClick={() => openProject("create", null)}>
              <ButtonLabel icon={Plus}>Add New Project</ButtonLabel>
            </VintageButton>
          </div>
        </div>

        <div className="sc-table" role="table">
          <div className="sc-row is-projects is-head" role="row">
            <span role="columnheader">Thumbnail</span>
            <span role="columnheader">Title</span>
            <span role="columnheader">Category Name (FK)</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">Actions</span>
          </div>

          {loading && <p className="sc-empty">Opening the archive...</p>}
          {!loading && errors.projects && <p className="sc-empty is-error">{errors.projects}</p>}
          {!loading && !errors.projects && projects.length === 0 && (
            <p className="sc-empty">No projects yet. Add the first one.</p>
          )}

          {!loading &&
            !errors.projects &&
            projects.map((row, i) => {
              const { val } = keyOf(PROJECTS, row);
              const status = statusOf(row);
              const updated = fmtUpdated(row.updated_at || row.created_at);
              return (
                <div className="sc-row is-projects" role="row" key={val} style={{ "--i": Math.min(i, 10) }}>
                  <span className="sc-thumb">{imageKey && row[imageKey] ? <img src={imgSrc(row[imageKey])} alt="" loading="lazy" /> : null}</span>
                  <span className="sc-cell-stack">
                    <strong>{row.title}</strong>
                    {updated && <small>Updated {updated}</small>}
                  </span>
                  <span className="sc-chips">
                    {linkedIds(val).map((id) => (
                      <span className="sc-chip" key={id}>
                        {nameById[id] || id}
                      </span>
                    ))}
                  </span>
                  <span>
                    <span className={`sc-pill is-${status}`}>{status === "published" ? "Published" : "Draft"}</span>
                  </span>
                  <div className="sc-actions">
                    <div className="sc-vb is-sm">
                      <VintageButton onClick={() => openProject("edit", row)}>
                        <ButtonLabel icon={Pencil}>Edit</ButtonLabel>
                      </VintageButton>
                    </div>
                    <div className="sc-vb is-sm">
                      <VintageButtonSecondary onClick={() => setConfirm({ kind: "project", row })}>
                        <ButtonLabel icon={Trash2}>Delete</ButtonLabel>
                      </VintageButtonSecondary>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </section>

      {modal && modal.kind === "category" && (
        <div className="sc-overlay" onMouseDown={() => !saving && setModal(null)}>
          <div className="sc-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <span className="sc-eyebrow">{modal.mode === "create" ? "New Record" : "Edit Record"}</span>
            <h2 className="sc-modal-title">{modal.mode === "create" ? "Add Category" : "Edit Category"}</h2>

            <div className="sc-modal-fields">
              <div className="sc-field">
                <label className="sc-label" htmlFor="c-name">
                  Category Name
                </label>
                <div className="sc-input-wrap">
                  <input
                    id="c-name"
                    type="text"
                    value={catForm.category_name}
                    onChange={(e) => setCatForm({ ...catForm, category_name: e.target.value })}
                  />
                </div>
              </div>

              <div className="sc-field">
                <label className="sc-label" htmlFor="c-slug">
                  Slug
                </label>
                <div className="sc-input-wrap">
                  <input
                    id="c-slug"
                    type="text"
                    placeholder="Generated from the name if left empty"
                    value={catForm.slug}
                    onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })}
                  />
                </div>
              </div>

              <div className="sc-field">
                <label className="sc-label" htmlFor="c-desc">
                  Description
                </label>
                <div className="sc-input-wrap is-area">
                  <textarea
                    id="c-desc"
                    value={catForm.description}
                    onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="sc-modal-foot">
              <div className={`sc-vb${saving ? " is-busy" : ""}`}>
                <VintageButtonSecondary onClick={() => setModal(null)}>Cancel</VintageButtonSecondary>
              </div>
              <div className={`sc-vb${saving ? " is-busy" : ""}`}>
                <VintageButton onClick={save}>{saving ? "Saving..." : "Save Category"}</VintageButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {modal && modal.kind === "project" && (
        <div className="sc-overlay" onMouseDown={() => !saving && setModal(null)}>
          <div className="sc-modal is-wide" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <span className="sc-eyebrow">{modal.mode === "create" ? "New Record" : "Edit Record"}</span>
            <h2 className="sc-modal-title">{modal.mode === "create" ? "Add New Project" : "Edit Project"}</h2>

            <div className="sc-modal-fields">
              <div className="sc-two">
                <div className="sc-field">
                  <label className="sc-label" htmlFor="p-title">
                    Title
                  </label>
                  <div className="sc-input-wrap">
                    <input
                      id="p-title"
                      type="text"
                      value={projForm.title}
                      onChange={(e) => setProjForm({ ...projForm, title: e.target.value })}
                    />
                  </div>
                </div>

                {statusKey && (
                <div className="sc-field">
                  <label className="sc-label" htmlFor="p-status">
                    Status
                  </label>
                  <div className="sc-select-wrap">
                    <select
                      id="p-status"
                      className="sc-select"
                      value={projForm.status}
                      onChange={(e) => setProjForm({ ...projForm, status: e.target.value })}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size="1em" />
                  </div>
                </div>
                )}
              </div>

              {hasSlug && (
                <div className="sc-field">
                  <label className="sc-label" htmlFor="p-slug">
                    Slug
                  </label>
                  <div className="sc-input-wrap">
                    <input
                      id="p-slug"
                      type="text"
                      placeholder="Generated from the title if left empty"
                      value={projForm.slug}
                      onChange={(e) => setProjForm({ ...projForm, slug: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {hasDescription && (
                <div className="sc-field">
                  <label className="sc-label" htmlFor="p-desc">
                    Description
                  </label>
                  <div className="sc-input-wrap is-area">
                    <textarea
                      id="p-desc"
                      value={projForm.description}
                      onChange={(e) => setProjForm({ ...projForm, description: e.target.value })}
                    />
                  </div>
                </div>
              )}

              <div className="sc-field">
                <span className="sc-label">Categories</span>
                <div className="sc-chips is-picker">
                  {categories.length === 0 && <span className="sc-hint">Add a category first.</span>}
                  {categories.map((c) => {
                    const id = String(keyOf(CATEGORIES, c).val);
                    const on = projForm.categoryIds.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`sc-chip-btn${on ? " is-active" : ""}`}
                        aria-pressed={on}
                        onClick={() => toggleCategory(id)}
                      >
                        {c.category_name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {imageKey && (
              <div className="sc-field">
                <label className="sc-label" htmlFor="p-thumb">
                  Thumbnail URL
                </label>
                <div className="sc-input-wrap">
                  <input
                    id="p-thumb"
                    type="text"
                    value={projForm.thumbnail_url}
                    onChange={(e) => setProjForm({ ...projForm, thumbnail_url: e.target.value })}
                  />
                </div>
                <div className="sc-upload">
                  <span className="sc-preview">
                    {projForm.thumbnail_url ? <img src={imgSrc(projForm.thumbnail_url)} alt="" /> : <ImagePlus size="1.6em" />}
                  </span>
                  <div className={`sc-vb is-sm${uploading ? " is-busy" : ""}`}>
                    <VintageButtonSecondary onClick={() => fileRef.current && fileRef.current.click()}>
                      <ButtonLabel icon={Upload}>{uploading ? "Uploading..." : "Upload Image"}</ButtonLabel>
                    </VintageButtonSecondary>
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickFile} />
                </div>
              </div>
              )}
            </div>

            <div className="sc-modal-foot">
              <div className={`sc-vb${saving ? " is-busy" : ""}`}>
                <VintageButtonSecondary onClick={() => setModal(null)}>Cancel</VintageButtonSecondary>
              </div>
              <div className={`sc-vb${saving || uploading ? " is-busy" : ""}`}>
                <VintageButton onClick={save}>{saving ? "Saving..." : "Save Project"}</VintageButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirm && (
        <div className="sc-overlay" onMouseDown={() => !deleting && setConfirm(null)}>
          <div className="sc-modal is-small" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <span className="sc-eyebrow">Confirm Removal</span>
            <h2 className="sc-modal-title">{confirm.kind === "category" ? "Delete this category?" : "Delete this project?"}</h2>
            <p className="sc-modal-text">
              &ldquo;{confirmTitle}&rdquo; and its category links will be removed from the archive for good.
            </p>
            <div className="sc-modal-foot">
              <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                <VintageButtonSecondary onClick={() => setConfirm(null)}>Keep It</VintageButtonSecondary>
              </div>
              <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                <VintageButton onClick={removeEntry}>
                  <ButtonLabel icon={Trash2}>{deleting ? "Deleting..." : "Delete"}</ButtonLabel>
                </VintageButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ProjectDetailsTab({ notify, onSaved }) {
  const fileRef = useRef(null);
  const pendingRef = useRef(null);

  const [projects, setProjects] = useState([]);
  const [details, setDetails] = useState([]);
  const [tools, setTools] = useState([]);
  const [toolLinks, setToolLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({ projects: "", details: "", tools: "", links: "" });
  const [selected, setSelected] = useState(null);
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState("");
  const [busyTool, setBusyTool] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true);
    const [p, d, t, l] = await Promise.all([
      supabase.from(PROJECTS.table).select("*"),
      supabase.from(DETAILS.table).select("*"),
      supabase.from(TOOLS_TABLE).select("*"),
      supabase.from(DETAIL_TOOLS_TABLE).select("*"),
    ]);
    setErrors({
      projects: p.error ? p.error.message : "",
      details: d.error ? d.error.message : "",
      tools: t.error ? t.error.message : "",
      links: l.error ? l.error.message : "",
    });
    setProjects(sortByKey(PROJECTS, p.data || []));
    setDetails(d.data || []);
    setTools(t.data || []);
    setToolLinks(l.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    if (!confirm) return undefined;
    const onEsc = (e) => {
      if (e.key === "Escape") setConfirm(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [confirm]);

  const columns = useMemo(() => {
    const seen = [];
    details.forEach((d) =>
      Object.keys(d).forEach((k) => {
        if (!isHiddenCol(k) && !seen.includes(k)) seen.push(k);
      })
    );
    const keys = seen.length ? seen : KNOWN_COLS;
    return [...KNOWN_COLS.filter((k) => keys.includes(k)), ...keys.filter((k) => !KNOWN_COLS.includes(k))];
  }, [details]);

  const metaMap = useMemo(
    () =>
      columns.reduce(
        (acc, k) => ({
          ...acc,
          [k]: inferMeta(
            k,
            details.map((d) => d[k])
          ),
        }),
        {}
      ),
    [columns, details]
  );

  const imageKey = projects.length ? findImageKey(projects[0]) : null;

  const detailFor = (pid) => details.find((d) => String(d[DETAILS.projectCol]) === String(pid));

  const project = selected === null ? null : projects.find((p) => String(keyOf(PROJECTS, p).val) === String(selected)) || null;
  const detail = selected === null ? null : detailFor(selected) || null;
  const projectTitle = project && project.title ? project.title : "Project";

  const toolNameKey = tools.length
    ? ["tool_name", "name", "title", "label"].find((k) => k in tools[0]) ||
      Object.keys(tools[0]).find((k) => typeof tools[0][k] === "string" && !/_id$|url|created|updated/.test(k))
    : "tool_name";
  const sampleLink = toolLinks[0];
  const toolCol = sampleLink ? Object.keys(sampleLink).find((k) => /tool/i.test(k) && /_id$/.test(k)) || "tool_id" : "tool_id";
  const ownerCol = sampleLink
    ? ["detail_id", "project_detail_id", "project_details_id"].find((k) => k in sampleLink) ||
      ("project_id" in sampleLink ? "project_id" : "detail_id")
    : "detail_id";
  const ownerVal = ownerCol === "project_id" ? selected : detail ? keyOf(DETAILS, detail).val : null;
  const linkedToolIds =
    ownerVal === null || ownerVal === undefined
      ? []
      : toolLinks.filter((l) => String(l[ownerCol]) === String(ownerVal)).map((l) => String(l[toolCol]));

  const initValues = (row) =>
    columns.reduce((acc, k) => {
      const m = metaMap[k];
      const v = row ? row[k] : undefined;
      let out;
      if (LIST_KINDS.includes(m.kind)) out = toList(v, m);
      else if (m.kind === "bool") out = !!v;
      else if (m.kind === "json") out = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v, null, 2);
      else out = v === null || v === undefined ? "" : String(v);
      return { ...acc, [k]: out };
    }, {});

  const openProject = (row) => {
    const pid = keyOf(PROJECTS, row).val;
    setValues(initValues(detailFor(pid)));
    setSelected(String(pid));
  };

  const setValue = (k, v) => setValues((cur) => ({ ...cur, [k]: v }));
  const setList = (k, fn) => setValues((cur) => ({ ...cur, [k]: fn(cur[k]) }));

  const startUpload = (col, index) => {
    pendingRef.current = { col, index };
    if (fileRef.current) fileRef.current.click();
  };

  const onPickFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    const target = pendingRef.current;
    if (!file || !target) return;
    if (!file.type.startsWith("image/")) {
      notify("error", "Invalid file", "Please choose an image file.");
      return;
    }
    setUploading(`${target.col}:${target.index}`);
    const path = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
    const { error: upErr } = await supabase.storage.from(PROJECT_BUCKET).upload(path, file, { upsert: false });
    if (upErr) {
      setUploading("");
      notify("error", "Upload failed", upErr.message);
      return;
    }
    const signed = await supabase.storage.from(PROJECT_BUCKET).createSignedUrl(path, 315360000);
    const url =
      signed.data && signed.data.signedUrl
        ? signed.data.signedUrl
        : supabase.storage.from(PROJECT_BUCKET).getPublicUrl(path).data.publicUrl;
    setUploading("");
    if (target.index === null) setValue(target.col, url);
    else setList(target.col, (l) => l.map((x, i) => (i === target.index ? url : x)));
    notify("success", "Image uploaded", "Press Update Details to keep it.");
  };

  const buildPayload = () => {
    const out = {};
    columns.forEach((k) => {
      const m = metaMap[k];
      const v = values[k];
      if (LIST_KINDS.includes(m.kind)) {
        out[k] = fromList(v, m);
      } else if (m.kind === "number") {
        out[k] = String(v).trim() === "" ? null : Number(v);
      } else if (m.kind === "bool") {
        out[k] = !!v;
      } else if (m.kind === "json") {
        const t = String(v).trim();
        if (!t) {
          out[k] = null;
        } else {
          try {
            out[k] = JSON.parse(t);
          } catch (err) {
            throw new Error(`${labelOf(k)} is not valid JSON.`);
          }
        }
      } else {
        out[k] = String(v).trim();
      }
    });
    return out;
  };

  const saveDetails = async () => {
    if (saving || selected === null) return;
    setSaving(true);
    try {
      const payload = buildPayload();
      if (detail) {
        const { col, val } = keyOf(DETAILS, detail);
        const { error } = await supabase.from(DETAILS.table).update(payload).eq(col, val);
        if (error) throw error;
        record("update", projectTitle, "Updated the project details");
        notify("success", "Saved successfully", "Your latest changes are in the archive.");
      } else {
        const { error } = await supabase
          .from(DETAILS.table)
          .insert({ ...payload, [DETAILS.projectCol]: toNum(selected) });
        if (error) throw error;
        record("create", projectTitle, "Created the project details");
        notify("success", "Details created", "The write-up is now in the archive.");
      }
      await load(true);
      onSaved();
    } catch (err) {
      notify("error", "Could not save", err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const removeDetails = async () => {
    if (deleting || !detail) return;
    const { col, val } = keyOf(DETAILS, detail);
    setDeleting(true);
    try {
      const linkRes = await supabase.from(DETAIL_TOOLS_TABLE).delete().eq(ownerCol, ownerVal);
      if (linkRes.error) throw linkRes.error;
      const { error } = await supabase.from(DETAILS.table).delete().eq(col, val);
      if (error) throw error;
      record("delete", projectTitle, "Removed the project details");
      await load(true);
      setValues(initValues(null));
      setConfirm(false);
      onSaved();
      notify("success", "Details deleted", "The write-up has been removed.");
    } catch (err) {
      notify("error", "Could not delete", err.message || "Something went wrong.");
    } finally {
      setDeleting(false);
    }
  };

  const toggleTool = async (toolId) => {
    if (busyTool) return;
    if (!detail) {
      notify("error", "Create the write-up first", "Press Create Details before choosing tools.");
      return;
    }
    const on = linkedToolIds.includes(String(toolId));
    setBusyTool(String(toolId));
    const res = on
      ? await supabase.from(DETAIL_TOOLS_TABLE).delete().eq(ownerCol, ownerVal).eq(toolCol, toNum(toolId))
      : await supabase.from(DETAIL_TOOLS_TABLE).insert({ [ownerCol]: ownerVal, [toolCol]: toNum(toolId) });
    setBusyTool("");
    if (res.error) {
      notify("error", "Could not update tools", res.error.message);
      return;
    }
    await load(true);
    record("update", projectTitle, on ? "Removed a tool" : "Added a tool");
    onSaved();
    notify("success", on ? "Tool removed" : "Tool added", "The tools list has been updated.");
  };

  const kindCols = (...kinds) => columns.filter((k) => kinds.includes(metaMap[k].kind));
  const scalarCols = kindCols("area", "text", "number", "bool", "json");
  const imageCols = kindCols("image", "images");
  const colorCols = kindCols("colors");
  const linkCols = kindCols("link", "links");

  const saveButton = (
    <div className={`sc-vb${saving ? " is-busy" : ""}`}>
      <VintageButton onClick={saveDetails}>
        <ButtonLabel icon={Check}>{saving ? "Saving..." : detail ? "Update Details" : "Create Details"}</ButtonLabel>
      </VintageButton>
    </div>
  );

  const slot = (id, label, number, url, onUrl, onUpload, onDelete, busy) => (
    <div className="sc-slot" key={id} style={{ "--i": Math.min(number, 10) }}>
      <div className="sc-slot-img">
        {url ? <img src={imgSrc(url)} alt="" loading="lazy" /> : null}
        <span className="sc-card-badge">{pad(number)}</span>
      </div>
      <div className="sc-slot-body">
        <span className="sc-label">{label}</span>
        <div className="sc-input-wrap">
          <input type="text" value={url} placeholder="Paste an image URL" onChange={(e) => onUrl(e.target.value)} />
        </div>
        <div className="sc-actions">
          <div className={`sc-vb is-sm${busy ? " is-busy" : ""}`}>
            <VintageButton onClick={onUpload}>
              <ButtonLabel icon={Pencil}>{busy ? "Uploading..." : "Replace"}</ButtonLabel>
            </VintageButton>
          </div>
          <div className="sc-vb is-sm">
            <VintageButtonSecondary onClick={onDelete}>
              <ButtonLabel icon={Trash2}>Delete</ButtonLabel>
            </VintageButtonSecondary>
          </div>
        </div>
      </div>
    </div>
  );

  const scalarField = (k) => {
    const m = metaMap[k];
    const area = m.kind === "area" || m.kind === "json";
    return (
      <div className={`sc-field${k === "executive_summary" || m.kind === "json" ? " is-full" : ""}`} key={k}>
        <label className="sc-label" htmlFor={`d-${k}`}>
          {labelOf(k)}
        </label>
        {m.kind === "bool" ? (
          <label className="sc-check">
            <input id={`d-${k}`} type="checkbox" checked={!!values[k]} onChange={(e) => setValue(k, e.target.checked)} />
            <span>{values[k] ? "Yes" : "No"}</span>
          </label>
        ) : (
          <div className={`sc-input-wrap${area ? " is-area" : ""}`}>
            {area ? (
              <textarea id={`d-${k}`} value={values[k] === undefined ? "" : values[k]} onChange={(e) => setValue(k, e.target.value)} />
            ) : (
              <input
                id={`d-${k}`}
                type={m.kind === "number" ? "number" : "text"}
                value={values[k] === undefined ? "" : values[k]}
                onChange={(e) => setValue(k, e.target.value)}
              />
            )}
          </div>
        )}
      </div>
    );
  };

  if (!project) {
    return (
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">{projects.length} Projects</span>
            <h2 className="sc-panel-title">Project Details</h2>
          </div>
        </div>

        <div className="sc-table" role="table">
          <div className="sc-row is-pd is-head" role="row">
            <span role="columnheader">Thumbnail</span>
            <span role="columnheader">Title</span>
            <span role="columnheader">Write-up</span>
            <span role="columnheader">Actions</span>
          </div>

          {loading && <p className="sc-empty">Opening the archive...</p>}
          {!loading && errors.projects && <p className="sc-empty is-error">{errors.projects}</p>}
          {!loading && !errors.projects && errors.details && <p className="sc-empty is-error">{errors.details}</p>}
          {!loading && !errors.projects && projects.length === 0 && <p className="sc-empty">No projects yet.</p>}

          {!loading &&
            !errors.projects &&
            projects.map((row, i) => {
              const pid = keyOf(PROJECTS, row).val;
              const written = !!detailFor(pid);
              return (
                <div className="sc-row is-pd" role="row" key={pid} style={{ "--i": Math.min(i, 10) }}>
                  <span className="sc-thumb">{imageKey && row[imageKey] ? <img src={imgSrc(row[imageKey])} alt="" loading="lazy" /> : null}</span>
                  <strong>{row.title}</strong>
                  <span>
                    <span className={`sc-pill ${written ? "is-published" : "is-draft"}`}>{written ? "Written" : "Empty"}</span>
                  </span>
                  <div className="sc-actions">
                    <div className="sc-vb is-sm">
                      <VintageButton onClick={() => openProject(row)}>
                        <ButtonLabel icon={Pencil}>{written ? "Open Details" : "Write Details"}</ButtonLabel>
                      </VintageButton>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="sc-back-row">
        <div className="sc-vb is-sm">
          <VintageButtonSecondary onClick={() => setSelected(null)}>
            <ButtonLabel icon={ArrowLeft}>All Projects</ButtonLabel>
          </VintageButtonSecondary>
        </div>
      </div>

      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">Selected Project · {projectTitle}</span>
            <h2 className="sc-panel-title">Project Detail Write-up</h2>
          </div>
          <div className="sc-head-actions">
            {detail && (
              <div className="sc-vb">
                <VintageButtonSecondary onClick={() => setConfirm(true)}>
                  <ButtonLabel icon={Trash2}>Delete Details</ButtonLabel>
                </VintageButtonSecondary>
              </div>
            )}
            {saveButton}
          </div>
        </div>

        {errors.details && <p className="sc-empty is-error">{errors.details}</p>}
        {!detail && <p className="sc-hint">This project has no write-up yet. Fill the fields and press Create Details.</p>}

        <div className="sc-form-grid">{scalarCols.map(scalarField)}</div>
      </section>

      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">Tech Stack</span>
            <h2 className="sc-panel-title">Tools Used</h2>
          </div>
        </div>
        {errors.tools && <p className="sc-empty is-error">{errors.tools}</p>}
        {errors.links && <p className="sc-empty is-error">{errors.links}</p>}
        {!detail && <p className="sc-hint">Create the write-up first, then choose its tools.</p>}
        <div className="sc-chips is-picker">
          {tools.length === 0 && !errors.tools && <span className="sc-hint">No tools yet. Add them in the last tab.</span>}
          {tools.map((t) => {
            const id = String(keyOf({ pk: "tool_id" }, t).val);
            const on = linkedToolIds.includes(id);
            return (
              <button
                key={id}
                type="button"
                className={`sc-chip-btn${on ? " is-active" : ""}`}
                aria-pressed={on}
                disabled={busyTool === id}
                onClick={() => toggleTool(id)}
              >
                {toolNameKey ? t[toolNameKey] : id}
              </button>
            );
          })}
        </div>
      </section>

      {colorCols.length > 0 && (
        <section className="sc-panel">
          <div className="sc-panel-head">
            <div>
              <span className="sc-eyebrow">Brand Colors</span>
              <h2 className="sc-panel-title">Color Palette</h2>
            </div>
            <div className="sc-head-actions">
              <div className="sc-vb">
                <VintageButton onClick={() => setList(colorCols[0], (l) => [...l, "#000000"])}>
                  <ButtonLabel icon={Plus}>Add Color</ButtonLabel>
                </VintageButton>
              </div>
              {saveButton}
            </div>
          </div>
          {colorCols.map((k) => (
            <div className="sc-stack" key={k}>
              <div className="sc-subhead">
                <span className="sc-label">{labelOf(k)}</span>
              </div>
              {(values[k] || []).length === 0 && <p className="sc-hint">No colors yet.</p>}
              <div className="sc-palette">
                {(values[k] || []).map((c, i) => (
                  <div className="sc-color" key={`${k}-${i}`}>
                    <input
                      type="color"
                      value={toHex6(c)}
                      aria-label="Pick a color"
                      onChange={(e) => setList(k, (l) => l.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                    <input
                      type="text"
                      value={c}
                      aria-label="Color value"
                      onChange={(e) => setList(k, (l) => l.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                    <button
                      type="button"
                      className="sc-icon-btn is-small"
                      aria-label="Remove color"
                      onClick={() => setList(k, (l) => l.filter((_, j) => j !== i))}
                    >
                      <X size="1em" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {linkCols.length > 0 && (
        <section className="sc-panel">
          <div className="sc-panel-head">
            <div>
              <span className="sc-eyebrow">References</span>
              <h2 className="sc-panel-title">Project Links</h2>
            </div>
            {saveButton}
          </div>
          {linkCols.map((k) =>
            metaMap[k].kind === "link" ? (
              <div className="sc-field" key={k}>
                <label className="sc-label" htmlFor={`d-${k}`}>
                  {labelOf(k)}
                </label>
                <div className="sc-input-wrap">
                  <input id={`d-${k}`} type="text" value={values[k] || ""} onChange={(e) => setValue(k, e.target.value)} />
                </div>
              </div>
            ) : (
              <div className="sc-stack" key={k}>
                <div className="sc-subhead">
                  <span className="sc-label">{labelOf(k)}</span>
                  <div className="sc-vb is-sm">
                    <VintageButton onClick={() => setList(k, (l) => [...l, ""])}>
                      <ButtonLabel icon={Plus}>Add Link</ButtonLabel>
                    </VintageButton>
                  </div>
                </div>
                {(values[k] || []).length === 0 && <p className="sc-hint">No links yet.</p>}
                {(values[k] || []).map((url, i) => (
                  <div className="sc-list-row" key={`${k}-${i}`}>
                    <div className="sc-input-wrap">
                      <input
                        type="text"
                        value={url}
                        onChange={(e) => setList(k, (l) => l.map((x, j) => (j === i ? e.target.value : x)))}
                      />
                    </div>
                    <button
                      type="button"
                      className="sc-icon-btn"
                      aria-label="Remove link"
                      onClick={() => setList(k, (l) => l.filter((_, j) => j !== i))}
                    >
                      <X size="1.1em" />
                    </button>
                  </div>
                ))}
              </div>
            )
          )}
        </section>
      )}

      {imageCols.length > 0 && (
        <section className="sc-panel">
          <div className="sc-panel-head">
            <div>
              <span className="sc-eyebrow">Visual Composition</span>
              <h2 className="sc-panel-title">Image Layout Cards</h2>
            </div>
            {saveButton}
          </div>

          {imageCols.map((k) => {
            const m = metaMap[k];
            if (m.kind === "image") {
              return (
                <div className="sc-slots" key={k}>
                  {slot(
                    k,
                    labelOf(k),
                    imageCols.indexOf(k) + 1,
                    values[k] || "",
                    (v) => setValue(k, v),
                    () => startUpload(k, null),
                    () => setValue(k, ""),
                    uploading === `${k}:null`
                  )}
                </div>
              );
            }
            const list = values[k] || [];
            return (
              <div className="sc-stack" key={k}>
                <div className="sc-subhead">
                  <span className="sc-label">
                    {labelOf(k)} · {list.length}
                  </span>
                  <div className="sc-vb is-sm">
                    <VintageButton onClick={() => setList(k, (l) => [...l, ""])}>
                      <ButtonLabel icon={Plus}>Create Image Slot</ButtonLabel>
                    </VintageButton>
                  </div>
                </div>
                {list.length === 0 && <p className="sc-hint">No images yet. Create the first slot.</p>}
                <div className="sc-slots">
                  {list.map((url, i) =>
                    slot(
                      `${k}-${i}`,
                      `${labelOf(k)} ${pad(i + 1)}`,
                      i + 1,
                      url,
                      (v) => setList(k, (l) => l.map((x, j) => (j === i ? v : x))),
                      () => startUpload(k, i),
                      () => setList(k, (l) => l.filter((_, j) => j !== i)),
                      uploading === `${k}:${i}`
                    )
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickFile} />

      {confirm && (
        <div className="sc-overlay" onMouseDown={() => !deleting && setConfirm(false)}>
          <div className="sc-modal is-small" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <span className="sc-eyebrow">Confirm Removal</span>
            <h2 className="sc-modal-title">Delete this write-up?</h2>
            <p className="sc-modal-text">
              The details and tools of &ldquo;{projectTitle}&rdquo; will be removed for good. The project itself stays.
            </p>
            <div className="sc-modal-foot">
              <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                <VintageButtonSecondary onClick={() => setConfirm(false)}>Keep It</VintageButtonSecondary>
              </div>
              <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                <VintageButton onClick={removeDetails}>
                  <ButtonLabel icon={Trash2}>{deleting ? "Deleting..." : "Delete Details"}</ButtonLabel>
                </VintageButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const TITLE_KEYS = ["title", "name", "tool_name", "question", "heading", "label", "page_title", "page_name"];
const DESC_KEYS = ["description", "answer", "content", "body", "summary", "bio", "text"];

const PAGE_GROUPS = [
  {
    id: "about",
    label: "About Page",
    sections: [
      {
        mode: "form",
        cfg: { table: "about_page", pk: "about_id", fallback: ["title", "subtitle", "description", "image_url"] },
        eyebrow: "About Page",
        title: "About Page Content",
        noun: "about page",
      },
      {
        mode: "list",
        cfg: {
          table: "about_cards",
          pk: "card_id",
          fallback: ["card_number", "title", "description", "display_order"],
          hide: ["icon_image_url"],
        },
        eyebrow: "About Page",
        title: "About Cards",
        noun: "card",
        addLabel: "Add Card",
      },
      {
        mode: "list",
        cfg: { table: "timeline", pk: "timeline_id", fallback: ["year", "title", "description", "display_order"] },
        eyebrow: "About Page",
        title: "Timeline",
        noun: "timeline entry",
        addLabel: "Add Entry",
      },
    ],
  },
  {
    id: "exhibitions",
    label: "Exhibitions",
    sections: [
      {
        mode: "list",
        cfg: {
          table: "exhibitions",
          pk: "exhibition_id",
          fallback: ["title", "location", "year", "description", "image_url", "display_order"],
        },
        eyebrow: "Exhibitions Page",
        title: "Exhibitions",
        noun: "exhibition",
        addLabel: "Add Exhibition",
      },
    ],
  },
  {
    id: "tools",
    label: "Tools Page",
    sections: [
      {
        mode: "list",
        cfg: {
          table: TOOLS_TABLE,
          pk: "tool_id",
          fallback: ["tool_name"],
          cascade: { table: DETAIL_TOOLS_TABLE, col: "tool_id" },
        },
        eyebrow: "Tools Page",
        title: "Tools",
        noun: "tool",
        addLabel: "Add Tool",
      },
    ],
  },
  {
    id: "faqs",
    label: "FAQs",
    sections: [
      {
        mode: "list",
        cfg: { table: "faqs", pk: "faq_id", fallback: ["question", "answer", "display_order"] },
        eyebrow: "FAQ Page",
        title: "Questions & Answers",
        noun: "question",
        addLabel: "Add Question",
      },
    ],
  },
  {
    id: "site",
    label: "Site Pages",
    sections: [
      {
        mode: "list",
        cfg: { table: "site_pages", pk: "page_id", fallback: ["page_name", "title", "description"] },
        eyebrow: "General Site Content",
        title: "Site Pages",
        noun: "page",
        addLabel: "Add Page",
      },
    ],
  },
];

const titleCase = (s) => String(s).replace(/\b\w/g, (m) => m.toUpperCase());

const sortRows = (cfg, list) =>
  list.some((r) => "display_order" in r) ? [...list].sort(byOrder) : sortByKey(cfg, list);

const pageColumns = (cfg, rows) => {
  const seen = [];
  rows.forEach((r) =>
    Object.keys(r).forEach((k) => {
      if (!isHiddenCol(k) && !seen.includes(k)) seen.push(k);
    })
  );
  const hidden = cfg.hide || [];
  const cols = (seen.length ? seen : cfg.fallback).filter((k) => !hidden.includes(k));
  return [...cols.filter((k) => k !== "display_order"), ...cols.filter((k) => k === "display_order")];
};

const VISIBLE_RE = /publish|visible|active|enabled|show|live/i;
const STATE_RE = /status|state|visibility/i;
const ICON_RE = /icon|logo/i;

const pageMeta = (key, samples) => {
  if (key === "display_order") return { kind: "number" };
  if (ICON_RE.test(key)) return { kind: "image" };
  return inferMeta(key, samples);
};

function TableSection({ section, notify, onSaved }) {
  const { cfg, mode, eyebrow, title, noun, addLabel } = section;
  const fileRef = useRef(null);
  const pendingRef = useRef(null);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent) => {
      if (!silent) setLoading(true);
      const { data, error: err } = await supabase.from(cfg.table).select("*");
      if (err) {
        setError(err.message);
      } else {
        setError("");
        setRows(sortRows(cfg, data || []));
      }
      setLoading(false);
    },
    [cfg]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel(`pages-${cfg.table}-live`)
      .on("postgres_changes", { event: "*", schema: "public", table: cfg.table }, () => load(true))
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [cfg, load]);

  useEffect(() => {
    if (!modal && !confirm) return undefined;
    const onEsc = (e) => {
      if (e.key === "Escape") {
        setModal(null);
        setConfirm(null);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [modal, confirm]);

  const columns = useMemo(() => pageColumns(cfg, rows), [cfg, rows]);

  const metaMap = useMemo(
    () =>
      columns.reduce(
        (acc, k) => ({
          ...acc,
          [k]: pageMeta(
            k,
            rows.map((r) => r[k])
          ),
        }),
        {}
      ),
    [columns, rows]
  );

  const titleKey = TITLE_KEYS.find((k) => columns.includes(k)) || null;
  const descKey = DESC_KEYS.find((k) => columns.includes(k)) || columns.find((k) => metaMap[k].kind === "area") || null;
  const imageCol = columns.find((k) => metaMap[k].kind === "image") || null;
  const hasOrder = columns.includes("display_order");
  const metaCols = columns.filter(
    (k) => k !== titleKey && k !== descKey && k !== imageCol && k !== "display_order" && ["text", "number"].includes(metaMap[k].kind)
  );
  const nextOrder = rows.length ? Math.max(...rows.map((r) => Number(r.display_order) || 0)) + 1 : 1;

  const initValues = (row) =>
    columns.reduce((acc, k) => {
      const m = metaMap[k];
      const v = row ? row[k] : undefined;
      let out;
      if (LIST_KINDS.includes(m.kind)) out = toList(v, m).join("\n");
      else if (m.kind === "bool") out = row ? !!v : VISIBLE_RE.test(k);
      else if (m.kind === "json") out = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v, null, 2);
      else if (!row && STATE_RE.test(k) && rows[0] && rows[0][k]) out = String(rows[0][k]);
      else out = v === null || v === undefined ? "" : String(v);
      return { ...acc, [k]: out };
    }, {});

  useEffect(() => {
    if (mode === "form") setValues(initValues(rows[0] || null));
  }, [rows]);

  const setValue = (k, v) => setValues((cur) => ({ ...cur, [k]: v }));

  const openAdd = () => {
    const base = initValues(null);
    if (hasOrder) base.display_order = String(nextOrder);
    if (columns.includes("card_number")) base.card_number = pad(nextOrder);
    setValues(base);
    setModal({ mode: "create" });
  };

  const openEdit = (row) => {
    setValues(initValues(row));
    setModal({ mode: "edit", row });
  };

  const startUpload = (col) => {
    pendingRef.current = col;
    if (fileRef.current) fileRef.current.click();
  };

  const onPickFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    const col = pendingRef.current;
    if (!file || !col) return;
    if (!file.type.startsWith("image/")) {
      notify("error", "Invalid file", "Please choose an image file.");
      return;
    }
    setUploading(col);
    const path = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
    const { error: upErr } = await supabase.storage.from(PROJECT_BUCKET).upload(path, file, { upsert: false });
    if (upErr) {
      setUploading("");
      notify("error", "Upload failed", upErr.message);
      return;
    }
    const signed = await supabase.storage.from(PROJECT_BUCKET).createSignedUrl(path, 315360000);
    const url =
      signed.data && signed.data.signedUrl
        ? signed.data.signedUrl
        : supabase.storage.from(PROJECT_BUCKET).getPublicUrl(path).data.publicUrl;
    setUploading("");
    setValue(col, url);
    notify("success", "Image uploaded", "Press save to keep it.");
  };

  const buildPayload = () => {
    const out = {};
    columns.forEach((k) => {
      const m = metaMap[k];
      const v = values[k];
      const nullable = rows.some((r) => r[k] === null);
      if (LIST_KINDS.includes(m.kind)) {
        out[k] = fromList(
          String(v || "")
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean),
          m
        );
      } else if (m.kind === "number") {
        if (String(v).trim() === "") {
          out[k] = null;
        } else {
          const n = Number(v);
          if (Number.isNaN(n)) throw new Error(`${labelOf(k)} must be a number.`);
          out[k] = n;
        }
      } else if (m.kind === "bool") {
        out[k] = !!v;
      } else if (m.kind === "json") {
        const t = String(v).trim();
        if (!t) {
          out[k] = null;
        } else {
          try {
            out[k] = JSON.parse(t);
          } catch (err) {
            throw new Error(`${labelOf(k)} is not valid JSON.`);
          }
        }
      } else {
        const t = String(v === undefined || v === null ? "" : v).trim();
        out[k] = t === "" && nullable ? null : t;
      }
    });
    return out;
  };

  const withOwner = async (payload) => {
    if (rows.length && "user_id" in rows[0]) {
      const { data } = await supabase.auth.getUser();
      if (data && data.user) return { ...payload, user_id: data.user.id };
    }
    return payload;
  };

  const save = async () => {
    if (saving || uploading) return;
    if (mode === "list" && !modal) return;
    let payload;
    try {
      payload = buildPayload();
    } catch (err) {
      notify("error", "Check the fields", err.message);
      return;
    }
    const mainValue = titleKey ? String(values[titleKey] || "").trim() : "";
    if (titleKey && !mainValue) {
      notify("error", "Field required", `Please fill in ${labelOf(titleKey)}.`);
      return;
    }
    const label = mainValue || title;
    setSaving(true);
    try {
      const target = mode === "form" ? rows[0] || null : modal.mode === "edit" ? modal.row : null;
      if (target) {
        const { col, val } = keyOf(cfg, target);
        const { error: err } = await supabase.from(cfg.table).update(payload).eq(col, val);
        if (err) throw err;
        record("update", label, `Edited ${noun}`);
        notify("success", "Saved successfully", "Your latest changes are in the archive.");
      } else {
        const full = await withOwner(payload);
        const { error: err } = await supabase.from(cfg.table).insert(full);
        if (err) throw err;
        record("create", label, `Added ${noun}`);
        notify("success", "Entry added", `The new ${noun} is in the archive.`);
      }
      await load(true);
      onSaved();
      setModal(null);
    } catch (err) {
      notify("error", "Could not save", err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const removeEntry = async () => {
    if (deleting || !confirm) return;
    const { col, val } = keyOf(cfg, confirm);
    setDeleting(true);
    try {
      if (cfg.cascade) {
        const linkRes = await supabase.from(cfg.cascade.table).delete().eq(cfg.cascade.col, val);
        if (linkRes.error) throw linkRes.error;
      }
      const { error: err } = await supabase.from(cfg.table).delete().eq(col, val);
      if (err) throw err;
      record("delete", titleKey ? confirm[titleKey] : title, `Removed ${noun}`);
      await load(true);
      onSaved();
      setConfirm(null);
      notify("success", "Entry deleted", "It has been removed from the archive.");
    } catch (err) {
      notify("error", "Could not delete", err.message || "Something went wrong.");
    } finally {
      setDeleting(false);
    }
  };

  const fieldNode = (k) => {
    const m = metaMap[k];
    const id = `${cfg.table}-${k}`;
    const v = values[k] === undefined ? "" : values[k];
    const isList = LIST_KINDS.includes(m.kind);
    const wide = m.kind === "area" || m.kind === "json" || m.kind === "image" || isList;
    let control;
    if (m.kind === "bool") {
      control = (
        <label className="sc-check">
          <input id={id} type="checkbox" checked={!!v} onChange={(e) => setValue(k, e.target.checked)} />
          <span>{v ? "Yes" : "No"}</span>
        </label>
      );
    } else if (m.kind === "area" || m.kind === "json" || isList) {
      control = (
        <div className="sc-input-wrap is-area">
          <textarea
            id={id}
            value={v}
            placeholder={isList ? "One item per line" : undefined}
            onChange={(e) => setValue(k, e.target.value)}
          />
        </div>
      );
    } else {
      control = (
        <div className="sc-input-wrap">
          <input id={id} type={m.kind === "number" ? "number" : "text"} value={v} onChange={(e) => setValue(k, e.target.value)} />
        </div>
      );
    }
    return (
      <div className={`sc-field${wide && mode === "form" ? " is-full" : ""}`} key={k}>
        <label className="sc-label" htmlFor={id}>
          {labelOf(k)}
        </label>
        {control}
        {m.kind === "image" && (
          <div className="sc-upload">
            <span className="sc-preview">{v ? <img src={imgSrc(v)} alt="" /> : <ImagePlus size="1.6em" />}</span>
            <div className={`sc-vb is-sm${uploading === k ? " is-busy" : ""}`}>
              <VintageButtonSecondary onClick={() => startUpload(k)}>
                <ButtonLabel icon={Upload}>{uploading === k ? "Uploading..." : "Upload Image"}</ButtonLabel>
              </VintageButtonSecondary>
            </div>
          </div>
        )}
      </div>
    );
  };

  const fileInput = <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickFile} />;

  if (mode === "form") {
    return (
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">{eyebrow}</span>
            <h2 className="sc-panel-title">{title}</h2>
          </div>
          <div className={`sc-vb${saving ? " is-busy" : ""}`}>
            <VintageButton onClick={save}>
              <ButtonLabel icon={Check}>{saving ? "Saving..." : rows.length ? "Save Changes" : "Create"}</ButtonLabel>
            </VintageButton>
          </div>
        </div>

        {loading && <p className="sc-empty">Opening the archive...</p>}
        {!loading && error && <p className="sc-empty is-error">{error}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="sc-hint">Nothing here yet. Fill the fields and press Create.</p>
        )}
        {!loading && !error && <div className="sc-form-grid">{columns.map(fieldNode)}</div>}
        {fileInput}
      </section>
    );
  }

  const confirmName = confirm && titleKey ? confirm[titleKey] : noun;

  return (
    <>
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">
              {eyebrow} · {rows.length}
            </span>
            <h2 className="sc-panel-title">{title}</h2>
          </div>
          <div className="sc-vb">
            <VintageButton onClick={openAdd}>
              <ButtonLabel icon={Plus}>{addLabel}</ButtonLabel>
            </VintageButton>
          </div>
        </div>

        {loading && <p className="sc-empty">Opening the archive...</p>}
        {!loading && error && <p className="sc-empty is-error">{error}</p>}
        {!loading && !error && rows.length === 0 && <p className="sc-empty">Nothing here yet. Add the first one.</p>}

        {!loading && !error && rows.length > 0 && (
          <div className="sc-grid">
            {rows.map((row, i) => {
              const { val } = keyOf(cfg, row);
              const metaLine = metaCols
                .map((k) => row[k])
                .filter((x) => x !== null && x !== undefined && x !== "")
                .join(" · ");
              return (
                <article className="sc-card" key={val} style={{ "--i": Math.min(i, 10) }}>
                  {imageCol && (
                    <div className={`sc-card-img${ICON_RE.test(imageCol) ? " is-icon" : ""}`}>
                      {row[imageCol] ? <img src={imgSrc(row[imageCol])} alt="" loading="lazy" /> : null}
                      <span className="sc-card-badge">
                        <ImagePlus size="1em" />
                      </span>
                    </div>
                  )}
                  <div className="sc-card-body">
                    {hasOrder && <small className="sc-card-order">Display order: {pad(row.display_order)}</small>}
                    <h3 className="sc-card-title">{titleKey ? row[titleKey] : `${titleCase(noun)} ${i + 1}`}</h3>
                    {metaLine && <small className="sc-card-order">{metaLine}</small>}
                    {descKey && <p className="sc-card-desc">{row[descKey]}</p>}
                    <div className="sc-actions">
                      <div className="sc-vb is-sm">
                        <VintageButton onClick={() => openEdit(row)}>
                          <ButtonLabel icon={Pencil}>Edit</ButtonLabel>
                        </VintageButton>
                      </div>
                      <div className="sc-vb is-sm">
                        <VintageButtonSecondary onClick={() => setConfirm(row)}>
                          <ButtonLabel icon={Trash2}>Delete</ButtonLabel>
                        </VintageButtonSecondary>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {fileInput}
      </section>

      {modal && (
        <div className="sc-overlay" onMouseDown={() => !saving && setModal(null)}>
          <div className="sc-modal is-wide" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <span className="sc-eyebrow">{modal.mode === "create" ? "New Record" : "Edit Record"}</span>
            <h2 className="sc-modal-title">
              {modal.mode === "create" ? "Add" : "Edit"} {titleCase(noun)}
            </h2>

            <div className="sc-modal-fields">{columns.map(fieldNode)}</div>

            <div className="sc-modal-foot">
              <div className={`sc-vb${saving ? " is-busy" : ""}`}>
                <VintageButtonSecondary onClick={() => setModal(null)}>Cancel</VintageButtonSecondary>
              </div>
              <div className={`sc-vb${saving || uploading ? " is-busy" : ""}`}>
                <VintageButton onClick={save}>{saving ? "Saving..." : `Save ${titleCase(noun)}`}</VintageButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirm && (
        <div className="sc-overlay" onMouseDown={() => !deleting && setConfirm(null)}>
          <div className="sc-modal is-small" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <span className="sc-eyebrow">Confirm Removal</span>
            <h2 className="sc-modal-title">Delete this {noun}?</h2>
            <p className="sc-modal-text">&ldquo;{confirmName}&rdquo; will be removed from the archive for good.</p>
            <div className="sc-modal-foot">
              <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                <VintageButtonSecondary onClick={() => setConfirm(null)}>Keep It</VintageButtonSecondary>
              </div>
              <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                <VintageButton onClick={removeEntry}>
                  <ButtonLabel icon={Trash2}>{deleting ? "Deleting..." : "Delete"}</ButtonLabel>
                </VintageButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PagesTab({ notify, onSaved }) {
  const [group, setGroup] = useState(PAGE_GROUPS[0].id);
  const current = PAGE_GROUPS.find((g) => g.id === group) || PAGE_GROUPS[0];

  return (
    <>
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <span className="sc-eyebrow">General Site Pages</span>
            <h2 className="sc-panel-title">Page Content</h2>
          </div>
        </div>
        <div className="sc-chips is-picker" role="tablist">
          {PAGE_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group === g.id}
              className={`sc-chip-btn${group === g.id ? " is-active" : ""}`}
              onClick={() => setGroup(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
      </section>

      {current.sections.map((s) => (
        <TableSection key={s.cfg.table} section={s} notify={notify} onSaved={onSaved} />
      ))}
    </>
  );
}

function SiteContent() {
  const toastTimer = useRef(null);

  const [tab, setTab] = useState("header");
  const [rows, setRows] = useState({ header: [], footer: [] });
  const [settings, setSettings] = useState(null);
  const [settingsForm, setSettingsForm] = useState(EMPTY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({ header: "", footer: "", settings: "" });
  const [busyId, setBusyId] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_LINK);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [lastSaved, setLastSaved] = useState(nowTime);
  const [toast, setToast] = useState(null);

  const notify = (type, title, text) => {
    clearTimeout(toastTimer.current);
    setToast({ type, title, text });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true);
    const [headerRes, footerRes, settingsRes] = await Promise.all([
      supabase.from(TABLES.header.table).select("*").order("display_order", { ascending: true }),
      supabase.from(TABLES.footer.table).select("*").order("display_order", { ascending: true }),
      supabase.from(SETTINGS.table).select("*").limit(1),
    ]);
    setErrors({
      header: headerRes.error ? headerRes.error.message : "",
      footer: footerRes.error ? footerRes.error.message : "",
      settings: settingsRes.error ? settingsRes.error.message : "",
    });
    setRows({
      header: headerRes.data || [],
      footer: footerRes.data || [],
    });
    const first = settingsRes.data && settingsRes.data.length ? settingsRes.data[0] : null;
    setSettings(first);
    setSettingsForm(
      SETTING_FIELDS.reduce((acc, f) => ({ ...acc, [f.key]: first && first[f.key] ? first[f.key] : "" }), {})
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel("site-content-live")
      .on("postgres_changes", { event: "*", schema: "public", table: TABLES.header.table }, () => load(true))
      .on("postgres_changes", { event: "*", schema: "public", table: TABLES.footer.table }, () => load(true))
      .on("postgres_changes", { event: "*", schema: "public", table: SETTINGS.table }, () => load(true))
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => {
    if (!modal && !confirm) return undefined;
    const onEsc = (e) => {
      if (e.key === "Escape") {
        setModal(null);
        setConfirm(null);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [modal, confirm]);

  const openAdd = (kind) => {
    const list = rows[kind];
    const next = list.length ? Math.max(...list.map((r) => Number(r.display_order) || 0)) + 1 : 1;
    setForm({ label: "", url_path: "", display_order: String(next) });
    setModal({ kind, mode: "create" });
  };

  const openEdit = (kind, row) => {
    setForm({
      label: row.label || "",
      url_path: row.url_path || "",
      display_order: row.display_order === null || row.display_order === undefined ? "" : String(row.display_order),
    });
    setModal({ kind, mode: "edit", row });
  };

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const saveLink = async () => {
    if (saving || !modal) return;
    const cfg = TABLES[modal.kind];
    const order = form.display_order.trim() === "" ? NaN : Number(form.display_order);
    const payload = {
      label: form.label.trim(),
      url_path: form.url_path.trim(),
      display_order: order,
    };
    if (!payload.label) {
      notify("error", "Label required", "Please enter the link label.");
      return;
    }
    if (!payload.url_path) {
      notify("error", "URL path required", "Please enter the URL path.");
      return;
    }
    if (!Number.isInteger(payload.display_order) || payload.display_order < 0) {
      notify("error", "Invalid order", "Display order must be a whole number.");
      return;
    }
    setSaving(true);
    try {
      if (modal.mode === "create") {
        const { data, error } = await supabase.from(cfg.table).insert(payload).select().single();
        if (error) throw error;
        setRows((r) => ({ ...r, [modal.kind]: [...r[modal.kind], data].sort(byOrder) }));
        record("create", payload.label, `Added a ${cfg.noun}`);
        notify("success", "Link added", `The new ${cfg.noun} is live.`);
      } else {
        const { col, val } = keyOf(cfg, modal.row);
        const { data, error } = await supabase.from(cfg.table).update(payload).eq(col, val).select().single();
        if (error) throw error;
        setRows((r) => ({
          ...r,
          [modal.kind]: r[modal.kind].map((x) => (keyOf(cfg, x).val === val ? data : x)).sort(byOrder),
        }));
        record("update", payload.label, `Edited a ${cfg.noun}`);
        notify("success", "Saved successfully", "Your latest changes are in the archive.");
      }
      setLastSaved(nowTime());
      setModal(null);
    } catch (err) {
      notify("error", "Could not save", err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const removeLink = async () => {
    if (deleting || !confirm) return;
    const cfg = TABLES[confirm.kind];
    const { col, val } = keyOf(cfg, confirm.row);
    setDeleting(true);
    setBusyId(`${confirm.kind}-${val}`);
    const { error } = await supabase.from(cfg.table).delete().eq(col, val);
    setDeleting(false);
    setBusyId(null);
    if (error) {
      notify("error", "Could not delete", error.message);
      return;
    }
    setRows((r) => ({ ...r, [confirm.kind]: r[confirm.kind].filter((x) => keyOf(cfg, x).val !== val) }));
    record("delete", confirm.row.label, `Removed a ${cfg.noun}`);
    setLastSaved(nowTime());
    setConfirm(null);
    notify("success", "Link deleted", "It has been removed from the archive.");
  };

  const setSettingField = (key) => (e) => setSettingsForm({ ...settingsForm, [key]: e.target.value });

  const saveSettings = async () => {
    if (savingSettings) return;
    const payload = SETTING_FIELDS.reduce((acc, f) => ({ ...acc, [f.key]: settingsForm[f.key].trim() }), {});
    if (payload.contact_email && !EMAIL_RE.test(payload.contact_email)) {
      notify("error", "Invalid email", "Please enter a valid contact email.");
      return;
    }
    setSavingSettings(true);
    try {
      let result;
      if (settings) {
        const { col, val } = keyOf(SETTINGS, settings);
        result = await supabase.from(SETTINGS.table).update(payload).eq(col, val).select().single();
      } else {
        result = await supabase.from(SETTINGS.table).insert(payload).select().single();
      }
      if (result.error) throw result.error;
      setSettings(result.data);
      record("update", "Footer settings", "Updated the global footer settings");
      setLastSaved(nowTime());
      notify("success", "Saved successfully", "Your latest changes are in the archive.");
    } catch (err) {
      notify("error", "Could not save", err.message || "Something went wrong.");
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <DashboardLayout current="content">
      <div className="sc">
        <header className="sc-head">
          <div>
            <span className="sc-eyebrow">Content Operations</span>
            <h1 className="sc-title">Site Content Manager</h1>
            <p className="sc-sub">Curate every surface of your public portfolio.</p>
          </div>
          <span className="sc-saved">Synced {lastSaved}</span>
        </header>

        <div className="sc-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`sc-tab${tab === t.id ? " is-active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "header" && (
          <>
            <LinksSection
              kind="header"
              rows={rows.header}
              loading={loading}
              error={errors.header}
              busyId={busyId}
              onAdd={openAdd}
              onEdit={openEdit}
              onDelete={(kind, row) => setConfirm({ kind, row })}
            />

            <LinksSection
              kind="footer"
              rows={rows.footer}
              loading={loading}
              error={errors.footer}
              busyId={busyId}
              onAdd={openAdd}
              onEdit={openEdit}
              onDelete={(kind, row) => setConfirm({ kind, row })}
            />

            <section className="sc-panel">
              <div className="sc-panel-head">
                <div>
                  <span className="sc-eyebrow">Global Settings</span>
                  <h2 className="sc-panel-title">Footer Settings</h2>
                </div>
                <div className={`sc-vb${savingSettings ? " is-busy" : ""}`}>
                  <VintageButton onClick={saveSettings}>
                    <ButtonLabel icon={Check}>{savingSettings ? "Saving..." : "Save Changes"}</ButtonLabel>
                  </VintageButton>
                </div>
              </div>

              {errors.settings && <p className="sc-empty is-error">{errors.settings}</p>}

              <div className="sc-settings">
                {SETTING_FIELDS.map((f) => (
                  <div className="sc-field" key={f.key}>
                    <label className="sc-label" htmlFor={`s-${f.key}`}>
                      {f.label}
                    </label>
                    <div className="sc-input-wrap">
                      <input
                        id={`s-${f.key}`}
                        type={f.type}
                        value={settingsForm[f.key]}
                        disabled={loading}
                        onChange={setSettingField(f.key)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === "gallery" && <GalleryTab notify={notify} onSaved={() => setLastSaved(nowTime())} />}

        {tab === "projects" && <CategoriesTab notify={notify} onSaved={() => setLastSaved(nowTime())} />}

        {tab === "details" && <ProjectDetailsTab notify={notify} onSaved={() => setLastSaved(nowTime())} />}

        {tab === "pages" && <PagesTab notify={notify} onSaved={() => setLastSaved(nowTime())} />}

        {modal && (
          <div className="sc-overlay" onMouseDown={() => !saving && setModal(null)}>
            <div className="sc-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
              <span className="sc-eyebrow">{modal.mode === "create" ? "New Record" : "Edit Record"}</span>
              <h2 className="sc-modal-title">
                {modal.mode === "create" ? "Add" : "Edit"} {TABLES[modal.kind].title.replace(" Links", " Link")}
              </h2>

              <div className="sc-modal-fields">
                <div className="sc-field">
                  <label className="sc-label" htmlFor="l-label">
                    Label
                  </label>
                  <div className="sc-input-wrap">
                    <input id="l-label" type="text" value={form.label} onChange={setField("label")} />
                  </div>
                </div>

                <div className="sc-field">
                  <label className="sc-label" htmlFor="l-url">
                    URL Path
                  </label>
                  <div className="sc-input-wrap">
                    <input id="l-url" type="text" value={form.url_path} onChange={setField("url_path")} />
                  </div>
                </div>

                <div className="sc-field">
                  <label className="sc-label" htmlFor="l-order">
                    Display Order
                  </label>
                  <div className="sc-input-wrap">
                    <input
                      id="l-order"
                      type="number"
                      min="0"
                      step="1"
                      value={form.display_order}
                      onChange={setField("display_order")}
                    />
                  </div>
                </div>
              </div>

              <div className="sc-modal-foot">
                <div className={`sc-vb${saving ? " is-busy" : ""}`}>
                  <VintageButtonSecondary onClick={() => setModal(null)}>Cancel</VintageButtonSecondary>
                </div>
                <div className={`sc-vb${saving ? " is-busy" : ""}`}>
                  <VintageButton onClick={saveLink}>{saving ? "Saving..." : "Save Link"}</VintageButton>
                </div>
              </div>
            </div>
          </div>
        )}

        {confirm && (
          <div className="sc-overlay" onMouseDown={() => !deleting && setConfirm(null)}>
            <div className="sc-modal is-small" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
              <span className="sc-eyebrow">Confirm Removal</span>
              <h2 className="sc-modal-title">Delete this link?</h2>
              <p className="sc-modal-text">
                &ldquo;{confirm.row.label}&rdquo; will be removed from the {TABLES[confirm.kind].noun}s for good.
              </p>
              <div className="sc-modal-foot">
                <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                  <VintageButtonSecondary onClick={() => setConfirm(null)}>Keep It</VintageButtonSecondary>
                </div>
                <div className={`sc-vb${deleting ? " is-busy" : ""}`}>
                  <VintageButton onClick={removeLink}>
                    <ButtonLabel icon={Trash2}>{deleting ? "Deleting..." : "Delete Link"}</ButtonLabel>
                  </VintageButton>
                </div>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className={`sc-toast is-${toast.type}`} role="status">
            <span className="sc-toast-icon">
              {toast.type === "success" ? <Check size="1.1em" /> : <AlertCircle size="1.1em" />}
            </span>
            <div>
              <strong>{toast.title}</strong>
              <small>{toast.text}</small>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default SiteContent;