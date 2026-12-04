import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, Check, Eye, EyeOff, AlertCircle } from "lucide-react";
import DashboardLayout from "../compoents/layout/DashboardLayout";
import VintageButton from "../compoents/common/VintageButton";
import { supabase } from "../supabaseClient";
import { useAdminProfile, setAdminProfile } from "../compoents/layout/useAdminProfile";
import sunImg from "../assets/imgs/sun.png";
import "./Profile.css";
import '../genarel.css';

const MAX_IMAGE = 4 * 1024 * 1024;

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  return `${date} · ${time}`;
}

function PasswordField({ id, label, value, onChange, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="prof-field">
      <label className="prof-label" htmlFor={id}>
        {label}
      </label>
      <div className="prof-input-wrap">
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="prof-eye"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff size="1.2em" /> : <Eye size="1.2em" />}
        </button>
      </div>
    </div>
  );
}

function Profile() {
  const profile = useAdminProfile();
  const fileRef = useRef(null);
  const toastTimer = useRef(null);

  const [form, setForm] = useState({ full_name: "", email: "" });
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [pwd, setPwd] = useState({ current: "", next: "", confirm: "" });
  const [pwdSaving, setPwdSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const city = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone.split("/").pop().replace(/_/g, " ");
    } catch (e) {
      return "";
    }
  }, []);

  useEffect(() => {
    if (!profile) return;
    setForm({ full_name: profile.full_name || "", email: profile.email || "" });
  }, [profile && profile.user_id]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const notify = (type, title, text) => {
    clearTimeout(toastTimer.current);
    setToast({ type, title, text });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  };

  const press = (fn) => (e) => {
    e.preventDefault();
    fn();
  };

  const onPickImage = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      notify("error", "Unsupported file", "Please choose a PNG or JPG image.");
      return;
    }
    if (file.size > MAX_IMAGE) {
      notify("error", "File too large", "The image must be 4 MB or smaller.");
      return;
    }
    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const saveProfile = async () => {
    if (saving) return;
    if (!profile) {
      notify("error", "Not signed in", "Log in to edit the profile.");
      return;
    }
    const name = form.full_name.trim();
    const email = form.email.trim();
    if (!name) {
      notify("error", "Name required", "Please enter your full name.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      notify("error", "Invalid email", "Please enter a valid email address.");
      return;
    }
    setSaving(true);
    try {
      let avatarUrl = profile.avatar_url || "";
      if (imageFile) {
        const ext = imageFile.type === "image/png" ? "png" : "jpg";
        const path = `${profile.user_id}/avatar-${Date.now()}.${ext}`;
        const { error: upError } = await supabase.storage
          .from("avatars")
          .upload(path, imageFile, { contentType: imageFile.type });
        if (upError) throw upError;
        avatarUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }

      const { error: dbError } = await supabase.from("admin_profile").upsert({
        user_id: profile.user_id,
        full_name: name,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      });
      if (dbError) throw dbError;

      let emailNote = "Your latest changes are in the archive.";
      if (email !== profile.email) {
        const { error: mailError } = await supabase.auth.updateUser({ email });
        if (mailError) throw mailError;
        emailNote = "Confirm the new email from the link we sent you.";
      }

      setAdminProfile({ full_name: name, avatar_url: avatarUrl });
      setImageFile(null);
      setPreview("");
      notify("success", "Saved successfully", emailNote);
    } catch (err) {
      notify("error", "Could not save", err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const updatePassword = async () => {
    if (pwdSaving) return;
    if (!profile) {
      notify("error", "Not signed in", "Log in to change the password.");
      return;
    }
    if (!pwd.current || !pwd.next || !pwd.confirm) {
      notify("error", "Missing fields", "Fill in all three password fields.");
      return;
    }
    if (pwd.next.length < 8) {
      notify("error", "Password too short", "Use at least 8 characters.");
      return;
    }
    if (pwd.next !== pwd.confirm) {
      notify("error", "Passwords do not match", "The confirmation must match the new password.");
      return;
    }
    if (pwd.next === pwd.current) {
      notify("error", "Same password", "Choose a password different from the current one.");
      return;
    }
    setPwdSaving(true);
    try {
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: profile.email,
        password: pwd.current,
      });
      if (verifyError) {
        notify("error", "Wrong password", "The current password is incorrect.");
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: pwd.next });
      if (error) throw error;
      setPwd({ current: "", next: "", confirm: "" });
      notify("success", "Password updated", "Use your new password next time you log in.");
    } catch (err) {
      notify("error", "Could not update", err.message || "Something went wrong.");
    } finally {
      setPwdSaving(false);
    }
  };

  const avatar = preview || (profile && profile.avatar_url) || sunImg;

  return (
    <DashboardLayout>
      <div className="prof">
        <header className="prof-head">
          <div>
            <span className="prof-eyebrow">Curator Administration</span>
            <h1 className="prof-title">Admin Profile &amp; Account Settings</h1>
            <p className="prof-sub">Manage curator credentials and access permissions.</p>
          </div>
          <div className={`prof-btn${saving ? " is-busy" : ""}`} onClick={press(saveProfile)}>
            <VintageButton>{saving ? "Saving..." : "Save Profile"}</VintageButton>
          </div>
        </header>

        <section className="prof-card">
          <span className="prof-eyebrow">Identity Record</span>
          <h2 className="prof-card-title">Personal Information</h2>

          <div className="prof-identity">
            <div className="prof-portrait">
              <button type="button" className="prof-portrait-img" onClick={() => fileRef.current.click()}>
                <img src={avatar} alt="Curator portrait" />
              </button>
              <h3>Curator Portrait</h3>
              <small>PNG or JPG · Maximum 4 MB</small>
              <div className="prof-btn" onClick={press(() => fileRef.current.click())}>
                <VintageButton>Upload Image</VintageButton>
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={onPickImage} />
            </div>

            <div className="prof-fields">
              <div className="prof-field">
                <label className="prof-label" htmlFor="prof-name">
                  Full Name
                </label>
                <div className="prof-input-wrap">
                  <input
                    id="prof-name"
                    type="text"
                    value={form.full_name}
                    autoComplete="name"
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  />
                </div>
              </div>

              <div className="prof-field">
                <span className="prof-label">Role &amp; Access Level</span>
                <div className="prof-input-wrap prof-readonly">
                  <span className="prof-chip">
                    {(profile && profile.role) || "Lead Curator"} · {(profile && profile.admin_label) || "Admin #1"}
                  </span>
                </div>
              </div>

              <div className="prof-field">
                <label className="prof-label" htmlFor="prof-email">
                  Contact Email
                </label>
                <div className="prof-input-wrap">
                  <input
                    id="prof-email"
                    type="email"
                    value={form.email}
                    autoComplete="email"
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="prof-row">
          <section className="prof-card">
            <span className="prof-eyebrow">Protected Credentials</span>
            <h2 className="prof-card-title">Security &amp; Authentication</h2>

            <div className="prof-stack">
              <PasswordField
                id="pwd-current"
                label="Current Password"
                autoComplete="current-password"
                value={pwd.current}
                onChange={(v) => setPwd({ ...pwd, current: v })}
              />
              <PasswordField
                id="pwd-new"
                label="New Password"
                autoComplete="new-password"
                value={pwd.next}
                onChange={(v) => setPwd({ ...pwd, next: v })}
              />
              <PasswordField
                id="pwd-confirm"
                label="Confirm New Password"
                autoComplete="new-password"
                value={pwd.confirm}
                onChange={(v) => setPwd({ ...pwd, confirm: v })}
              />
            </div>

            <div className="prof-card-foot">
              <div className={`prof-btn${pwdSaving ? " is-busy" : ""}`} onClick={press(updatePassword)}>
                <VintageButton>{pwdSaving ? "Updating..." : "Update Password"}</VintageButton>
              </div>
            </div>
          </section>

          <section className="prof-card">
            <span className="prof-eyebrow">Account Oversight</span>
            <h2 className="prof-card-title">Active Sessions &amp; Activity Log</h2>

            <div className="prof-stack">
              <div className="prof-session">
                <span className="prof-session-icon">
                  <Check size="1.2em" />
                </span>
                <div className="prof-session-body">
                  <strong>Active Now{city ? ` — ${city}` : ""}</strong>
                  <small>Current browser session · Curator workspace</small>
                </div>
                <span className="prof-status">Active</span>
              </div>

              <div className="prof-session is-soft">
                <span className="prof-session-icon">
                  <Archive size="1.2em" />
                </span>
                <div className="prof-session-body">
                  <strong>Last login</strong>
                  <small>{formatDate(profile && profile.last_sign_in_at)}</small>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {toast && (
        <div className={`prof-toast is-${toast.type}`} role="status">
          <span className="prof-toast-icon">
            {toast.type === "success" ? <Check size="1.1em" /> : <AlertCircle size="1.1em" />}
          </span>
          <div>
            <strong>{toast.title}</strong>
            <small>{toast.text}</small>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export default Profile;