import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Eye, EyeOff } from "lucide-react";
import VintageButton from "../compoents/common/VintageButton";
import { supabase } from "../supabaseClient";
import frameImg from "../assets/imgs/frame.webp";
import dividerImg from "../assets/imgs/divider.png";
import "./Login.css";

const EMAIL_RE = /^\S+@\S+\.\S+$/;

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("curator-email");
      if (saved) setEmail(saved);
    } catch (e) {}

    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const desc = hash.get("error_description");
    if (desc) {
      setMsg({
        type: "error",
        text: /expired|invalid/i.test(desc) ? "That reset link is invalid or has expired. Request a new one." : desc,
      });
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const signIn = async () => {
    if (busy) return;
    setMsg(null);
    const mail = email.trim();
    if (!mail && !password) {
      setMsg({ type: "error", text: "Enter your email and password." });
      return;
    }
    if (!EMAIL_RE.test(mail)) {
      setMsg({ type: "error", text: "Enter a valid curator email." });
      return;
    }
    if (!password) {
      setMsg({ type: "error", text: "Enter your password." });
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
      if (error) {
        setMsg({
          type: "error",
          text: /invalid login credentials/i.test(error.message)
            ? "Invalid email or password."
            : /fetch|network/i.test(error.message)
              ? "Could not reach the archive. Try again."
              : error.message,
        });
        setBusy(false);
        return;
      }
      try {
        localStorage.setItem("curator-remember", remember ? "1" : "0");
        if (remember) localStorage.setItem("curator-email", mail);
        else localStorage.removeItem("curator-email");
        sessionStorage.setItem("curator-live", "1");
      } catch (e) {}
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setMsg({ type: "error", text: "Could not reach the archive. Try again." });
      setBusy(false);
    }
  };

  const forgot = async () => {
    const mail = email.trim();
    if (!EMAIL_RE.test(mail)) {
      setMsg({ type: "error", text: "Type your email first, then press Forgot Password." });
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(mail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setMsg(
      error
        ? { type: "error", text: error.message }
        : { type: "success", text: "A reset link was sent to your email." }
    );
  };

  const onKey = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      signIn();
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
              <h1 className="login-title">Archive Access Gateway</h1>
              <img className="login-divider" src={dividerImg} alt="" />
            </header>

            <div className="login-field" style={{ "--i": 1 }}>
              <label className="login-label" htmlFor="login-email">
                Curator Email
              </label>
              <label className="login-input-wrap">
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  autoComplete="username"
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={onKey}
                />
              </label>
            </div>

            <div className="login-field" style={{ "--i": 2 }}>
              <label className="login-label" htmlFor="login-password">
                Password
              </label>
              <label className="login-input-wrap">
                <input
                  id="login-password"
                  type={show ? "text" : "password"}
                  value={password}
                  autoComplete="current-password"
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

            <div className="login-row" style={{ "--i": 3 }}>
              <label className="login-check">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                <span className="login-box">
                  <Check size="1em" strokeWidth={3} />
                </span>
                <span>Remember this session</span>
              </label>
              <button type="button" className="login-forgot" onClick={forgot}>
                Forgot Password?
              </button>
            </div>

            <p className={`login-msg${msg ? ` is-${msg.type}` : ""}`} role="alert" style={{ "--i": 4 }}>
              {msg ? msg.text : "\u00a0"}
            </p>

            <div className={`login-btn${busy ? " is-busy" : ""}`} style={{ "--i": 5 }} onClick={press(signIn)}>
              <VintageButton>{busy ? "Opening the archive..." : "Enter Curatorial Archive"}</VintageButton>
            </div>

            <footer className="login-foot" style={{ "--i": 6 }}>
              Authorized curator access only • Restricted system
            </footer>
          </form>
        </section>
      </div>
    </div>
  );
}

export default Login;