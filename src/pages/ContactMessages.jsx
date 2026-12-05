import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import DashboardLayout from "../compoents/layout/DashboardLayout";
import VintageButton from "../compoents/common/VintageButton";
import VintageButtonSecondary from "../compoents/common/VintageButtonSecondary";
import { supabase } from "../supabaseClient";
import { logActivity } from "../lib/logActivity"
import { emitMessagesChanged } from "../compoents/layout/useUnreadCount";
import "./ContactMessages.css";
import "../genarel.css";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  { value: "read", label: "Read" },
  { value: "archived", label: "Archived" },
];

const STATUS_OPTIONS = [
  { value: "new", label: "Unread" },
  { value: "read", label: "Read" },
  { value: "archived", label: "Archived" },
];

const EMPTY_FORM = {
  sender_name: "",
  sender_email: "",
  subject: "",
  message_body: "",
  status: "new",
  assigned_admin_id: "",
};

const EMAIL_RE = /^\S+@\S+\.\S+$/;

const adminId = (a) => (a.admin_id !== undefined ? a.admin_id : a.id);
const adminLabel = (a) => {
  const name = a.full_name || a.name || a.email || `Admin #${adminId(a)}`;
  return a.role ? `${name} - ${a.role}` : name;
};

const dateOf = (m) => m.created_at || m.sent_at || m.received_at || null;

const toId = (v) => (v === "" ? null : /^\d+$/.test(v) ? Number(v) : v);

function statusKey(m) {
  const s = String(m.status || "new").toLowerCase().trim();
  if (s === "archived") return "archived";
  if (s === "new" || s === "unread") return "unread";
  return "read";
}

const STATUS_LABEL = { unread: "Unread", read: "Read", archived: "Archived" };

function initials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || "?").slice(0, 2);
  return letters.toUpperCase();
}

function fmtDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const record = (action, title, detail) => {
  logActivity({ action, entity: "message", title, detail });
  emitMessagesChanged();
};

function ButtonLabel({ icon: Icon, children }) {
  return (
    <span className="msg-btn-label">
      <Icon size="1.1em" />
      <span>{children}</span>
    </span>
  );
}

function ContactMessages() {
  const toastTimer = useRef(null);

  const [messages, setMessages] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [who, setWho] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);

  const notify = (type, title, text) => {
    clearTimeout(toastTimer.current);
    setToast({ type, title, text });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true);
    const [msgRes, adminRes] = await Promise.all([
      supabase.from("contact_messages").select("*").order("message_id", { ascending: false }),
      supabase.from("admins").select("*"),
    ]);
    if (msgRes.error) {
      setLoadError(msgRes.error.message);
    } else {
      setLoadError("");
      setMessages(msgRes.data || []);
      if (!msgRes.data || msgRes.data.length === 0) {
        console.warn("contact_messages returned 0 rows. If the table has data, a row-level security select policy is blocking this read.");
      }
    }
    if (!adminRes.error) setAdmins(adminRes.data || []);
    const { data: sess } = await supabase.auth.getSession();
    const email = sess && sess.session ? sess.session.user.email : "";
    setWho(email);
    console.log("[contact_messages]", {
      rows: msgRes.data ? msgRes.data.length : null,
      error: msgRes.error ? msgRes.error.message : null,
      signedInAs: email || "NOT SIGNED IN (requests go out as anon)",
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel("contact-messages-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "contact_messages" }, () => load(true))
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

  const visible = useMemo(
    () => (filter === "all" ? messages : messages.filter((m) => statusKey(m) === filter)),
    [messages, filter]
  );

  useEffect(() => {
    if (!visible.some((m) => m.message_id === selectedId)) {
      setSelectedId(visible.length ? visible[0].message_id : null);
    }
  }, [visible, selectedId]);

  const selected = messages.find((m) => m.message_id === selectedId) || null;
  const busyNow = selected !== null && busyId === selected.message_id;
  const counts = useMemo(
    () => ({
      all: messages.length,
      unread: messages.filter((m) => statusKey(m) === "unread").length,
      read: messages.filter((m) => statusKey(m) === "read").length,
      archived: messages.filter((m) => statusKey(m) === "archived").length,
    }),
    [messages]
  );
  const filterLabel = filter === "all" ? "All messages" : `${FILTERS.find((f) => f.value === filter).label} messages`;

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
    notify("success", "Archive refreshed", "The latest messages are on your desk.");
  };

  const patch = async (msg, changes, title, text) => {
    if (busyId === msg.message_id) return;
    setBusyId(msg.message_id);
    const { data, error } = await supabase
      .from("contact_messages")
      .update(changes)
      .eq("message_id", msg.message_id)
      .select()
      .single();
    setBusyId(null);
    if (error) {
      notify("error", "Could not update", error.message);
      return;
    }
    setMessages((list) => list.map((x) => (x.message_id === msg.message_id ? data : x)));
    record("update", msg.subject, `${title} · ${msg.sender_name}`);
    notify("success", title, text);
  };

  const toggleRead = (msg) => {
    const unread = statusKey(msg) === "unread";
    patch(
      msg,
      { status: unread ? "read" : "new" },
      unread ? "Marked as read" : "Marked as unread",
      "The inbox has been updated."
    );
  };

  const toggleArchive = (msg) => {
    const archived = statusKey(msg) === "archived";
    patch(
      msg,
      { status: archived ? "read" : "archived" },
      archived ? "Restored to inbox" : "Message archived",
      archived ? "The message is back in the inbox." : "Filed away in the archive."
    );
  };

  const assign = (msg, value) => {
    patch(msg, { assigned_admin_id: toId(value) }, "Admin assigned", "The assignment has been saved.");
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModal({ mode: "create" });
  };

  const openEdit = (msg) => {
    setForm({
      sender_name: msg.sender_name || "",
      sender_email: msg.sender_email || "",
      subject: msg.subject || "",
      message_body: msg.message_body || "",
      status: statusKey(msg) === "unread" ? "new" : statusKey(msg),
      assigned_admin_id: msg.assigned_admin_id === null || msg.assigned_admin_id === undefined ? "" : String(msg.assigned_admin_id),
    });
    setModal({ mode: "edit", id: msg.message_id });
  };

  const saveEntry = async () => {
    if (saving) return;
    const payload = {
      sender_name: form.sender_name.trim(),
      sender_email: form.sender_email.trim(),
      subject: form.subject.trim(),
      message_body: form.message_body.trim(),
      status: form.status,
      assigned_admin_id: toId(form.assigned_admin_id),
    };
    if (!payload.sender_name) {
      notify("error", "Name required", "Please enter the sender's name.");
      return;
    }
    if (!EMAIL_RE.test(payload.sender_email)) {
      notify("error", "Invalid email", "Please enter a valid email address.");
      return;
    }
    if (!payload.subject) {
      notify("error", "Subject required", "Please enter a subject.");
      return;
    }
    if (!payload.message_body) {
      notify("error", "Message required", "Please write the message.");
      return;
    }
    setSaving(true);
    try {
      if (modal.mode === "create") {
        const { data, error } = await supabase.from("contact_messages").insert(payload).select().single();
        if (error) throw error;
        setMessages((list) => [data, ...list]);
        record("create", payload.subject, `New entry from ${payload.sender_name}`);
        setFilter("all");
        setSelectedId(data.message_id);
        notify("success", "Entry added", "The new message is in the archive.");
      } else {
        const { data, error } = await supabase
          .from("contact_messages")
          .update(payload)
          .eq("message_id", modal.id)
          .select()
          .single();
        if (error) throw error;
        setMessages((list) => list.map((x) => (x.message_id === modal.id ? data : x)));
        record("update", payload.subject, `Edited the message from ${payload.sender_name}`);
        notify("success", "Saved successfully", "Your latest changes are in the archive.");
      }
      setModal(null);
    } catch (err) {
      notify("error", "Could not save", err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const removeEntry = async () => {
    if (deleting || !confirm) return;
    setDeleting(true);
    const { error } = await supabase.from("contact_messages").delete().eq("message_id", confirm.message_id);
    setDeleting(false);
    if (error) {
      notify("error", "Could not delete", error.message);
      return;
    }
    setMessages((list) => list.filter((x) => x.message_id !== confirm.message_id));
    record("delete", confirm.subject, `Message from ${confirm.sender_name} removed`);
    setConfirm(null);
    notify("success", "Message deleted", "It has been removed from the archive.");
  };

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <DashboardLayout>
      <div className="msg">
        <header className="msg-head">
          <div>
            <span className="msg-eyebrow">Inbox Management</span>
            <h1 className="msg-title">Visitor Inquiries &amp; Contact Messages</h1>
            <p className="msg-sub">Read, assign and answer the inquiries sent from your portfolio.</p>
          </div>
          <div className="msg-vb">
            <VintageButton onClick={openCreate}>
              <ButtonLabel icon={Plus}>New Entry</ButtonLabel>
            </VintageButton>
          </div>
        </header>

        <div className="msg-grid">
          <section className="msg-panel msg-list">
            <div className="msg-panel-head">
              <h2 className="msg-panel-title">{filterLabel}</h2>
              <div className="msg-panel-meta">
                <span className="msg-eyebrow">{messages.length} total inquiries</span>
                <button type="button" className="msg-icon-btn" onClick={refresh} aria-label="Refresh messages" title="Refresh">
                  <RefreshCw size="1.1em" className={refreshing ? "is-spin" : ""} />
                </button>
              </div>
            </div>

            <div className="msg-tabs" role="tablist">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.value}
                  className={`msg-tab${filter === f.value ? " is-active" : ""}`}
                  onClick={() => setFilter(f.value)}
                >
                  {f.label}
                  <span>{counts[f.value]}</span>
                </button>
              ))}
            </div>

            <div className="msg-list-body">
              {loading && <p className="msg-empty">Opening the archive...</p>}
              {!loading && loadError && <p className="msg-empty is-error">{loadError}</p>}
              {!loading && !loadError && visible.length === 0 && (
                <p className="msg-empty">
                  {messages.length === 0
                    ? `No messages came back from Supabase. ${
                        who === null
                          ? ""
                          : who
                          ? `Signed in as ${who}, so a row-level security policy is hiding the rows.`
                          : "You are not signed in to Supabase, so the request goes out as anonymous. Log out and sign in again."
                      }`
                    : "Nothing in this tab yet."}
                </p>
              )}
              {!loading &&
                !loadError &&
                visible.map((m, i) => {
                  const key = statusKey(m);
                  return (
                    <button
                      key={m.message_id}
                      type="button"
                      className={`msg-item${m.message_id === selectedId ? " is-active" : ""}`}
                      style={{ "--i": Math.min(i, 10) }}
                      onClick={() => setSelectedId(m.message_id)}
                    >
                      <span className="msg-avatar">{initials(m.sender_name)}</span>
                      <span className="msg-item-main">
                        <strong>{m.sender_name}</strong>
                        <small>{m.sender_email}</small>
                        <em>{m.subject}</em>
                      </span>
                      <span className="msg-item-side">
                        <small>{fmtDate(dateOf(m))}</small>
                        <span className={`msg-pill is-${key}`}>{STATUS_LABEL[key]}</span>
                      </span>
                    </button>
                  );
                })}
            </div>
          </section>

          <section className="msg-panel msg-detail">
            {!selected && <p className="msg-empty">Select a message to read it.</p>}
            {selected && (
              <div className="msg-detail-in" key={selected.message_id}>
                <div className="msg-detail-top">
                  <span className="msg-eyebrow">Message #{String(selected.message_id).padStart(4, "0")}</span>
                  <span className={`msg-pill is-${statusKey(selected)}`}>{STATUS_LABEL[statusKey(selected)]}</span>
                </div>

                <h2 className="msg-detail-title">{selected.subject}</h2>
                <hr className="msg-rule" />

                <div className="msg-sender">
                  <span className="msg-avatar is-lg">{initials(selected.sender_name)}</span>
                  <div className="msg-sender-info">
                    <strong>{selected.sender_name}</strong>
                    <small>{selected.sender_email}</small>
                  </div>
                  <span className="msg-date">{fmtDate(dateOf(selected))}</span>
                </div>
                <hr className="msg-rule" />

                <span className="msg-label">Message</span>
                <div className="msg-body">{selected.message_body}</div>
                <hr className="msg-rule" />

                <div className="msg-field">
                  <label className="msg-label" htmlFor="msg-assign">
                    Assigned Admin (FK)
                  </label>
                  <div className="msg-select-wrap is-full">
                    <select
                      id="msg-assign"
                      className="msg-select"
                      value={selected.assigned_admin_id === null || selected.assigned_admin_id === undefined ? "" : String(selected.assigned_admin_id)}
                      disabled={busyId === selected.message_id}
                      onChange={(e) => assign(selected, e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {admins.map((a) => (
                        <option key={adminId(a)} value={String(adminId(a))}>
                          {adminLabel(a)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size="1em" />
                  </div>
                </div>

                <div className="msg-actions">
                  <div className={`msg-vb${busyNow ? " is-busy" : ""}`}>
                    <VintageButton onClick={() => toggleRead(selected)}>
                      <ButtonLabel icon={statusKey(selected) === "unread" ? Check : Mail}>
                        {statusKey(selected) === "unread" ? "Mark as Read" : "Mark as Unread"}
                      </ButtonLabel>
                    </VintageButton>
                  </div>
                  <div className="msg-vb">
                    <VintageButtonSecondary onClick={() => openEdit(selected)}>
                      <ButtonLabel icon={Pencil}>Edit</ButtonLabel>
                    </VintageButtonSecondary>
                  </div>
                  <div className={`msg-vb${busyNow ? " is-busy" : ""}`}>
                    <VintageButtonSecondary onClick={() => toggleArchive(selected)}>
                      <ButtonLabel icon={statusKey(selected) === "archived" ? ArchiveRestore : Archive}>
                        {statusKey(selected) === "archived" ? "Restore" : "Archive"}
                      </ButtonLabel>
                    </VintageButtonSecondary>
                  </div>
                  <div className="msg-vb">
                    <VintageButtonSecondary onClick={() => setConfirm(selected)}>
                      <ButtonLabel icon={Trash2}>Delete Message</ButtonLabel>
                    </VintageButtonSecondary>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {modal && (
          <div className="msg-overlay" onMouseDown={() => !saving && setModal(null)}>
            <div className="msg-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
              <span className="msg-eyebrow">{modal.mode === "create" ? "New Record" : "Edit Record"}</span>
              <h2 className="msg-modal-title">{modal.mode === "create" ? "Add a Message Entry" : "Edit Message Entry"}</h2>

              <div className="msg-modal-fields">
                <div className="msg-field">
                  <label className="msg-label" htmlFor="f-name">
                    Sender Name
                  </label>
                  <div className="msg-input-wrap">
                    <input id="f-name" type="text" value={form.sender_name} onChange={setField("sender_name")} />
                  </div>
                </div>

                <div className="msg-field">
                  <label className="msg-label" htmlFor="f-email">
                    Sender Email
                  </label>
                  <div className="msg-input-wrap">
                    <input id="f-email" type="email" value={form.sender_email} onChange={setField("sender_email")} />
                  </div>
                </div>

                <div className="msg-field">
                  <label className="msg-label" htmlFor="f-subject">
                    Subject
                  </label>
                  <div className="msg-input-wrap">
                    <input id="f-subject" type="text" value={form.subject} onChange={setField("subject")} />
                  </div>
                </div>

                <div className="msg-field">
                  <label className="msg-label" htmlFor="f-body">
                    Message
                  </label>
                  <div className="msg-input-wrap is-area">
                    <textarea id="f-body" value={form.message_body} onChange={setField("message_body")} />
                  </div>
                </div>

                <div className="msg-two">
                  <div className="msg-field">
                    <label className="msg-label" htmlFor="f-status">
                      Status
                    </label>
                    <div className="msg-select-wrap is-full">
                      <select id="f-status" className="msg-select" value={form.status} onChange={setField("status")}>
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size="1em" />
                    </div>
                  </div>

                  <div className="msg-field">
                    <label className="msg-label" htmlFor="f-admin">
                      Assigned Admin
                    </label>
                    <div className="msg-select-wrap is-full">
                      <select
                        id="f-admin"
                        className="msg-select"
                        value={form.assigned_admin_id}
                        onChange={setField("assigned_admin_id")}
                      >
                        <option value="">Unassigned</option>
                        {admins.map((a) => (
                          <option key={adminId(a)} value={String(adminId(a))}>
                            {adminLabel(a)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size="1em" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="msg-modal-foot">
                <div className={`msg-vb${saving ? " is-busy" : ""}`}>
                  <VintageButtonSecondary onClick={() => setModal(null)}>Cancel</VintageButtonSecondary>
                </div>
                <div className={`msg-vb${saving ? " is-busy" : ""}`}>
                  <VintageButton onClick={saveEntry}>{saving ? "Saving..." : "Save Entry"}</VintageButton>
                </div>
              </div>
            </div>
          </div>
        )}

        {confirm && (
          <div className="msg-overlay" onMouseDown={() => !deleting && setConfirm(null)}>
            <div className="msg-modal is-small" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
              <span className="msg-eyebrow">Confirm Removal</span>
              <h2 className="msg-modal-title">Delete this message?</h2>
              <p className="msg-modal-text">
                &ldquo;{confirm.subject}&rdquo; from {confirm.sender_name} will be removed from the archive for good.
              </p>
              <div className="msg-modal-foot">
                <div className={`msg-vb${deleting ? " is-busy" : ""}`}>
                  <VintageButtonSecondary onClick={() => setConfirm(null)}>Keep It</VintageButtonSecondary>
                </div>
                <div className={`msg-vb${deleting ? " is-busy" : ""}`}>
                  <VintageButton onClick={removeEntry}>
                    <ButtonLabel icon={Trash2}>{deleting ? "Deleting..." : "Delete Message"}</ButtonLabel>
                  </VintageButton>
                </div>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className={`msg-toast is-${toast.type}`} role="status">
            <span className="msg-toast-icon">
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

export default ContactMessages;