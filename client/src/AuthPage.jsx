import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";

export default function AuthPage() {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login, signup } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    // Client-side validation
    if (!email || !email.includes("@")) {
      setError("Please provide a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (mode === "signup" && !name.trim()) {
      setError("Please provide a name.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await signup(name, email, password);
      }
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.error || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.card} className="resp-card">
        <div style={styles.brand}>
          <span style={styles.brandMark}>&sect;</span>
          <span style={styles.brandName}>Collab Docs</span>
        </div>

        <h1 style={styles.heading}>{mode === "login" ? "Welcome back" : "Start writing together"}</h1>
        <p style={styles.subheading}>
          {mode === "login"
            ? "Log in to pick up where you left off."
            : "Create an account to open your first room."}
        </p>

        <form onSubmit={handleSubmit} style={styles.form}>
          {mode === "signup" && (
            <label style={styles.label}>
              Name
              <input
                style={styles.input}
                value={name}
                onChange={(e) => { setName(e.target.value); setError(""); }}
                required
                autoFocus
              />
            </label>
          )}
          <label style={styles.label}>
            Email
            <input
              style={styles.input}
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }}
              required
            />
          </label>
          <label style={styles.label}>
            Password
            <input
              style={styles.input}
              type="password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              required
              minLength={6}
            />
          </label>

          {error && (
            <div style={styles.errorBanner}>
              <span style={{ marginRight: 6 }}>⚠️</span> {error}
            </div>
          )}

          <button type="submit" className="interactive-btn" style={styles.submitBtn} disabled={loading}>
            {loading ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>

        <p style={styles.switchLine}>
          {mode === "login" ? "New here?" : "Already have an account?"}{" "}
          <button
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError("");
            }}
            style={styles.switchBtn}
          >
            {mode === "login" ? "Create an account" : "Log in instead"}
          </button>
        </p>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "2rem",
    background: "var(--paper)",
  },
  card: {
    width: "100%",
    maxWidth: 400,
    background: "var(--surface)",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-lg)",
    padding: "3rem 2.5rem",
    boxShadow: "0 10px 25px rgba(28,28,30,0.05)",
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    marginBottom: "2.5rem",
  },
  brandMark: {
    fontFamily: "var(--font-display)",
    fontSize: 26,
    color: "var(--accent)",
    background: "var(--accent-soft)",
    width: 40,
    height: 40,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "var(--radius-sm)",
  },
  brandName: {
    fontFamily: "var(--font-mono)",
    fontSize: 14,
    letterSpacing: "0.05em",
    color: "var(--ink)",
    fontWeight: 600,
    textTransform: "uppercase",
  },
  heading: {
    fontSize: 28,
    marginBottom: 8,
    color: "var(--ink)",
  },
  subheading: {
    color: "var(--ink-soft)",
    fontSize: 15,
    marginTop: 0,
    marginBottom: "2rem",
    lineHeight: 1.5,
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  label: {
    fontSize: 14,
    color: "var(--ink)",
    fontWeight: 500,
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  input: {
    fontSize: 15,
    padding: "12px 16px",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-sm)",
    background: "var(--surface)",
    color: "var(--ink)",
    transition: "all 0.2s ease",
  },
  error: {
    color: "var(--danger)",
    background: "var(--danger-soft)",
    fontSize: 14,
    padding: "10px 12px",
    borderRadius: "var(--radius-sm)",
    margin: 0,
    fontWeight: 500,
  },
  errorBanner: {
    background: "#fee2e2",
    color: "#b91c1c",
    padding: "12px 16px",
    borderRadius: "var(--radius-sm)",
    fontSize: 14,
    marginBottom: "1.5rem",
    border: "1px solid #fca5a5",
    display: "flex",
    alignItems: "center",
  },
  submitBtn: {
    marginTop: 8,
    padding: "12px 0",
    background: "var(--accent)",
    color: "#fff",
    border: "none",
    borderRadius: "var(--radius-sm)",
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 0.15s ease-out",
  },
  switchLine: {
    marginTop: "2rem",
    fontSize: 14,
    color: "var(--ink-soft)",
    textAlign: "center",
  },
  switchBtn: {
    background: "none",
    border: "none",
    color: "var(--accent)",
    fontSize: 14,
    fontWeight: 600,
    padding: 0,
    cursor: "pointer",
    transition: "color 0.2s ease",
  },
};
