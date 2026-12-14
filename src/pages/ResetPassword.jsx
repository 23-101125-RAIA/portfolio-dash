import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import VintageButton from "../compoents/common/VintageButton";
import { supabase } from "../supabaseClient";
import frameImg from "../assets/imgs/frame.webp";
import dividerImg from "../assets/imgs/divider.png";
import "./Login.css";

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "success", text: "Checking your reset link..." });

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const hashError = hash.get("error_description");
    if (hashError) {
      setMsg({ type: "error", text: "This reset link is invalid or has expired. Request a new one." });
      return undefined;
    }

    const open = () => {
      setReady(true);
      setMsg(null);
    };

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") open();
    });

    supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) open();
    });

    const timer = setTimeout(() => {
      setMsg((m) =>
        m && m.text === "Checking your reset link..."
          ? { type: "error", text: "This reset link is invalid or has expired. Request a new one." }
          : m
      );
    }, 4000);

    return () => {
      clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, []);

  const save = async () => {
    if (busy || !ready) return;
    if (password.length < 6) {
      setMsg({ type: "error", text: "Use at least 6 characters." });
      return;
    }
    if (password !== confirm) {
      setMsg({ type: "error", text: "The two passwords do not match." });
      return;
    }
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setMsg({ type: "error", text: error.message });
      setBusy(false);
      return;
    }
    setMsg({ type: "success", text: "Password updated. Returning to sign in..." });
    await supabase.auth.signOut();
    setTimeout(() => navigate("/login", { replace: true }), 1500);
  };

  const onKey = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      save();
    }
  };

  const press = (fn) => (e) => {
    e.preventDefault();
    fn();
  };

  return (
    <div className="login">
      <div className="login-stage" style={{ "--frame": `url("${frameImg}")` }}>
        <img className="login-frame" src={frameImg} alt="" />
        <span className="login-shine" aria-hidden="true" />

        <section className="login-panel">
          <form className="login-form" onSubmit={(e) => e.preventDefault()} noValidate>
            <header className="login-head" style={{ "--i": 0 }}>
              <span className="login-eyebrow">Portfolio Curator CMS</span>
              <h1 className="login-title">Set a New Password</h1>
              <img className="login-divider" src={dividerImg} alt="" />
            </header>

            <div className="login-field" style={{ "--i": 1 }}>
              <label className="login-label" htmlFor="reset-password">
                New Password
              </label>
              <label className="login-input-wrap">
                <input
                  id="reset-password"
                  type={show ? "text" : "password"}
                  value={password}
                  autoComplete="new-password"
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={onKey}
                />
                <button
                  type="button"
                  className="login-eye"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff size="1.2em" /> : <Eye size="1.2em" />}
                </button>
              </label>
            </div>

            <div className="login-field" style={{ "--i": 2 }}>
              <label className="login-label" htmlFor="reset-confirm">
                Confirm Password
              </label>
              <label className="login-input-wrap">
                <input
                  id="reset-confirm"
                  type={show ? "text" : "password"}
                  value={confirm}
                  autoComplete="new-password"
                  onChange={(e) => setConfirm(e.target.value)}
                  onKeyDown={onKey}
                />
              </label>
            </div>

            <p className={`login-msg${msg ? ` is-${msg.type}` : ""}`} role="alert" style={{ "--i": 3 }}>
              {msg ? msg.text : "\u00a0"}
            </p>

            <div className={`login-btn${busy || !ready ? " is-busy" : ""}`} style={{ "--i": 4 }} onClick={press(save)}>
              <VintageButton>{busy ? "Saving..." : "Save New Password"}</VintageButton>
            </div>

            <footer className="login-foot" style={{ "--i": 5 }}>
              <button type="button" className="login-forgot" onClick={() => navigate("/login")}>
                Back to sign in
              </button>
            </footer>
          </form>
        </section>
      </div>
    </div>
  );
}

export default ResetPassword;