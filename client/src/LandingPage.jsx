import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";

export default function LandingPage() {
  const { token } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect authenticated users to the dashboard
    if (token) {
      navigate("/dashboard", { replace: true });
    }
  }, [token, navigate]);

  return (
    <div style={styles.page}>
      {/* Twinkling Stars Background */}
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
        {Array.from({ length: 50 }).map((_, i) => (
          <div
            key={i}
            className="star"
            style={{
              top: `${Math.random() * 100}%`,
              left: `${Math.random() * 100}%`,
              width: `${Math.random() * 3 + 1}px`,
              height: `${Math.random() * 3 + 1}px`,
              animationDelay: `${Math.random() * 4}s`,
            }}
          />
        ))}
      </div>

      <header style={styles.header} className="resp-padding resp-header">
        <div style={styles.brand}>
          <span style={styles.brandMark}>&sect;</span>
          <span style={styles.brandName}>Link-Ink</span>
        </div>
        <div>
          <button 
            style={styles.loginBtn}
            className="interactive-btn"
            onClick={() => navigate("/login")}
          >
            Log In
          </button>
        </div>
      </header>

      <main style={styles.main} className="resp-padding">
        <section style={styles.hero}>
          <h1 style={styles.headline} className="resp-font-display">Write together, in real time.</h1>
          <p style={styles.subheading}>
            A highly-polished, fast, and elegant collaborative document editor designed for modern teams.
          </p>
          <button 
            style={styles.primaryCta}
            className="interactive-btn"
            onClick={() => navigate("/login")}
          >
            Get Started
          </button>
        </section>

        <section style={styles.features}>
          <div style={styles.featureBlock}>
            <h3 style={styles.featureTitle}>Real-time Sync</h3>
            <p style={styles.featureText}>See edits as they happen, live as your team types.</p>
          </div>
          <div style={styles.featureBlock}>
            <h3 style={styles.featureTitle}>Controlled Access</h3>
            <p style={styles.featureText}>Create rooms, share codes, and approve who gets to edit or view.</p>
          </div>
          <div style={styles.featureBlock}>
            <h3 style={styles.featureTitle}>Live Presence</h3>
            <p style={styles.featureText}>Know exactly who is actively reading or writing in your document.</p>
          </div>
        </section>
      </main>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "linear-gradient(180deg, #0f172a 0%, #020617 100%)", // Deep space dark background
    display: "flex",
    flexDirection: "column",
    position: "relative",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "1.5rem 2.5rem",
    borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
    position: "relative",
    zIndex: 10,
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  brandMark: {
    fontSize: 24,
    color: "#60a5fa", // Lighter blue for dark bg
    fontFamily: "var(--font-display)",
    fontWeight: 600,
  },
  brandName: {
    fontSize: 18,
    fontWeight: 600,
    color: "#fff",
    letterSpacing: "-0.01em",
  },
  loginBtn: {
    background: "rgba(255, 255, 255, 0.1)",
    border: "1px solid rgba(255, 255, 255, 0.2)",
    color: "#fff",
    borderRadius: "var(--radius-sm)",
    padding: "8px 16px",
    fontSize: 14,
    fontWeight: 500,
    cursor: "pointer",
  },
  main: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "4rem 2rem",
    maxWidth: 900,
    margin: "0 auto",
    width: "100%",
    position: "relative",
    zIndex: 10,
  },
  hero: {
    textAlign: "center",
    marginBottom: "4rem",
    maxWidth: 600,
  },
  headline: {
    fontSize: "3.5rem",
    color: "#fff",
    lineHeight: 1.1,
    marginBottom: "1rem",
  },
  subheading: {
    fontSize: "1.25rem",
    color: "rgba(255, 255, 255, 0.7)",
    marginBottom: "2rem",
    lineHeight: 1.5,
  },
  primaryCta: {
    background: "var(--accent)",
    color: "#fff",
    border: "none",
    borderRadius: "var(--radius-sm)",
    padding: "14px 28px",
    fontSize: 16,
    fontWeight: 500,
    cursor: "pointer",
    boxShadow: "0 2px 4px rgba(28,28,30,0.08)",
  },
  features: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
    gap: "2rem",
    width: "100%",
    paddingTop: "3rem",
    borderTop: "1px solid rgba(255, 255, 255, 0.1)",
  },
  featureBlock: {
    background: "#fff",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-md)",
    padding: "2rem",
    boxShadow: "0 1px 3px rgba(28,28,30,0.06)",
  },
  featureTitle: {
    fontSize: "1.25rem",
    color: "var(--ink)",
    marginBottom: "0.5rem",
  },
  featureText: {
    color: "var(--ink-soft)",
    lineHeight: 1.5,
    margin: 0,
  },
};
