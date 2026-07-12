import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { io } from "socket.io-client";
import { useAuth, API_URL } from "./AuthContext";
import ConfirmModal from "./ConfirmModal";

export default function Dashboard() {
  const [documents, setDocuments] = useState([]);
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [activeTab, setActiveTab] = useState(() => {
    return sessionStorage.getItem("dashboardTab") || "owned";
  });
  const { token, user, logout, updateUser } = useAuth();
  
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileName, setProfileName] = useState(user?.name || "");
  const [profileEmail, setProfileEmail] = useState(user?.email || "");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [confirmState, setConfirmState] = useState({ isOpen: false, actionType: null, docId: null });
  const navigate = useNavigate();

  const authHeaders = { headers: { Authorization: `Bearer ${token}` } };

  useEffect(() => {
    if (profileModalOpen) {
      setProfileError("");
      setProfileSuccess("");
      setPasswordError("");
      setPasswordSuccess("");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setProfileName(user?.name || "");
      setProfileEmail(user?.email || "");
    }
  }, [profileModalOpen]);

  useEffect(() => {
    if (profileModalOpen && user) {
      setProfileName(user.name || "");
      setProfileEmail(user.email || "");
    }
  }, [user]);

  useEffect(() => {
    sessionStorage.setItem("dashboardTab", activeTab);
  }, [activeTab]);

  useEffect(() => {
    fetchDocuments();

    const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5001";
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on("dashboard-update", () => {
      fetchDocuments();
    });

    return () => socket.disconnect();
  }, [token]);

  const fetchDocuments = async () => {
    try {
      const res = await axios.get(`${API_URL}/documents`, authHeaders);
      setDocuments(res.data);
    } catch (err) {
      setError("Failed to load documents");
    }
  };

  const createDocument = async () => {
    try {
      const res = await axios.post(`${API_URL}/documents`, { title: "Untitled Document" }, authHeaders);
      navigate(`/documents/${res.data._id}`);
    } catch (err) {
      setError("Failed to create document");
    }
  };

  const [info, setInfo] = useState("");

  const joinRoom = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    try {
      const res = await axios.post(`${API_URL}/documents/join`, { roomCode: roomCodeInput }, authHeaders);
      if (res.data.status === "approved") {
        navigate(`/documents/${res.data.document._id}`);
      } else {
        setInfo(`Request sent for "${res.data.document.title}". You'll see it on your dashboard once approved.`);
        setRoomCodeInput("");
        fetchDocuments();
      }
    } catch (err) {
      setError(err.response?.data?.error || "Failed to join room");
    }
  };

  const [requestsPanelDoc, setRequestsPanelDoc] = useState(null);
  const [pendingRequests, setPendingRequests] = useState([]);

  const openRequestsPanel = async (doc, e) => {
    e.stopPropagation();
    setRequestsPanelDoc(doc);
    try {
      const res = await axios.get(`${API_URL}/documents/${doc._id}/requests`, authHeaders);
      setPendingRequests(res.data);
    } catch (err) {
      setError("Failed to load requests");
    }
  };

  const dismissDeniedRequest = async (docId) => {
    try {
      await axios.delete(`${API_URL}/documents/${docId}/requests/dismiss`, authHeaders);
      fetchDocuments();
    } catch (err) {
      setError("Failed to dismiss request");
    }
  };

  const respondToRequest = async (userId, action, accessLevel = "read-write") => {
    try {
      await axios.post(
        `${API_URL}/documents/${requestsPanelDoc._id}/requests/${userId}/${action}`,
        { accessLevel },
        authHeaders
      );
      setPendingRequests((prev) => prev.filter((r) => r.user._id !== userId));
      fetchDocuments();
    } catch (err) {
      setError(`Failed to ${action} request`);
    }
  };

  const copyCode = (doc) => {
    navigator.clipboard.writeText(doc.roomCode);
    setCopiedId(doc._id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const startRename = (doc, e) => {
    e.stopPropagation();
    setRenamingId(doc._id);
    setRenameValue(doc.title);
  };

  const submitRename = async (docId) => {
    try {
      await axios.patch(`${API_URL}/documents/${docId}`, { title: renameValue }, authHeaders);
      setRenamingId(null);
      fetchDocuments();
    } catch (err) {
      setError("Failed to rename document");
    }
  };

  const confirmDelete = async () => {
    try {
      await axios.delete(`${API_URL}/documents/${confirmState.docId}`, authHeaders);
      setConfirmState({ isOpen: false, actionType: null, docId: null });
      fetchDocuments();
    } catch (err) {
      setError("Failed to delete document");
      setConfirmState({ isOpen: false, actionType: null, docId: null });
    }
  };

  const confirmLeave = async () => {
    try {
      await axios.delete(`${API_URL}/documents/${confirmState.docId}/collaborators/${user.id}`, authHeaders);
      setConfirmState({ isOpen: false, actionType: null, docId: null });
      fetchDocuments();
    } catch (err) {
      setError("Failed to leave document");
      setConfirmState({ isOpen: false, actionType: null, docId: null });
    }
  };

  const [collaboratorsPanelDoc, setCollaboratorsPanelDoc] = useState(null);

  const openCollaboratorsPanel = (doc, e) => {
    e.stopPropagation();
    setCollaboratorsPanelDoc(doc);
  };

  const removeCollaborator = async (userId) => {
    try {
      await axios.delete(`${API_URL}/documents/${collaboratorsPanelDoc._id}/collaborators/${userId}`, authHeaders);
      setCollaboratorsPanelDoc((prev) => ({
        ...prev,
        collaborators: prev.collaborators.filter(c => c._id !== userId)
      }));
      fetchDocuments();
    } catch (err) {
      setError("Failed to remove collaborator");
    }
  };

  const updateProfile = async (e) => {
    e.preventDefault();
    setProfileError("");
    setProfileSuccess("");
    try {
      const res = await axios.put(`${API_URL}/auth/profile`, { name: profileName, email: profileEmail }, authHeaders);
      updateUser(res.data);
      setProfileSuccess("Profile updated successfully!");
      setTimeout(() => setProfileSuccess(""), 4000);
    } catch (err) {
      setProfileError(err.response?.data?.error || "Failed to update profile");
      setTimeout(() => setProfileError(""), 4000);
    }
  };

  const updatePassword = async (e) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (newPassword !== confirmPassword) {
      return setPasswordError("New passwords do not match");
    }
    try {
      await axios.put(`${API_URL}/auth/password`, { oldPassword, newPassword }, authHeaders);
      setPasswordSuccess("Password updated successfully!");
      setTimeout(() => setPasswordSuccess(""), 4000);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordError(err.response?.data?.error || "Failed to update password");
      setTimeout(() => setPasswordError(""), 4000);
    }
  };

  const displayedDocs = activeTab === "owned"
    ? documents.filter((doc) => doc.owner?._id === user?.id)
    : activeTab === "joined"
    ? documents.filter((doc) => doc.owner?._id !== user?.id && doc.collaborators.some((c) => c._id === user?.id || c === user?.id))
    : documents.filter((doc) => doc.owner?._id !== user?.id && (
        doc.pendingRequests?.some((r) => r.user === user?.id || r.user?._id === user?.id) ||
        doc.deniedRequests?.some((r) => r.user === user?.id || r.user?._id === user?.id)
      ));

  const getRequestStatus = (doc) => {
    if (doc.collaborators.some((c) => c._id === user?.id || c === user?.id)) return "Accepted";
    if (doc.deniedRequests?.some((r) => r.user === user?.id || r.user?._id === user?.id)) return "Denied";
    if (doc.pendingRequests?.some((r) => r.user === user?.id || r.user?._id === user?.id)) return "Pending";
    return null;
  };

  const pendingRequestsCount = documents.filter((doc) => 
    doc.owner?._id !== user?.id && doc.pendingRequests?.some((r) => r.user === user?.id)
  ).length;

  return (
    <div style={styles.page}>
      <header style={styles.header} className="resp-padding resp-header">
        <div style={styles.brand}>
          <span style={styles.brandMark}>&sect;</span>
          <span style={styles.brandName}>Collab Docs</span>
        </div>
        <div style={styles.headerRight}>
          <button onClick={() => setProfileModalOpen(true)} className="interactive-btn" style={styles.greetingBtn}>
            {user?.name}
          </button>
          <button onClick={logout} className="interactive-btn" style={styles.logoutBtn}>
            Log out
          </button>
        </div>
      </header>

      <main style={styles.main} className="resp-padding">
        <div style={styles.toolbar} className="resp-stack">
          <button onClick={createDocument} className="interactive-btn" style={styles.primaryBtn}>
            + New document
          </button>
          <form onSubmit={joinRoom} style={styles.joinForm}>
            <input
              style={styles.joinInput}
              placeholder="Have a room code?"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value)}
            />
            <button type="submit" className="interactive-btn" style={styles.secondaryBtn}>
              Join
            </button>
          </form>
        </div>

        {error && <p style={styles.errorBanner}>{error}</p>}
        {info && (
          <div style={{...styles.infoBanner, display: "flex", justifyContent: "space-between", alignItems: "center"}}>
            <span>{info}</span>
            <button 
              onClick={() => setInfo("")} 
              style={{ background: "transparent", border: "none", cursor: "pointer", fontSize: 16, color: "var(--accent)", padding: "0 4px" }}
              title="Close"
            >
              ✕
            </button>
          </div>
        )}

        <div style={styles.tabs}>
          <button 
            style={{ ...styles.tabBtn, ...(activeTab === "owned" ? styles.tabBtnActive : {}) }} 
            onClick={() => setActiveTab("owned")}
          >
            My documents
          </button>
          <button 
            style={{ ...styles.tabBtn, ...(activeTab === "joined" ? styles.tabBtnActive : {}) }} 
            onClick={() => setActiveTab("joined")}
          >
            Joined rooms
          </button>
          <button 
            style={{ ...styles.tabBtn, ...(activeTab === "requests" ? styles.tabBtnActive : {}) }} 
            onClick={() => setActiveTab("requests")}
            className="interactive-btn"
          >
            My requests
            {pendingRequestsCount > 0 && (
              <span style={styles.pillBadge}>{pendingRequestsCount}</span>
            )}
          </button>
        </div>

        {displayedDocs.length === 0 ? (
          <div style={styles.empty}>
            <p style={styles.emptyTitle}>No documents yet</p>
            <p style={styles.emptyHint}>Create one to start writing, or join a room with a code.</p>
          </div>
        ) : (
          <div style={styles.grid}>
            {displayedDocs.map((doc) => {
              const status = activeTab === "requests" ? getRequestStatus(doc) : null;
              const isUnclickable = status === "Pending" || status === "Denied";
              const showPendingDot = doc.owner?._id === user?.id && doc.pendingRequests?.length > 0;
              const hasUnread = doc.lastViewed?.[user?.id] 
                ? (new Date(doc.updatedAt).getTime() - new Date(doc.lastViewed[user?.id]).getTime() > 1000) 
                : false;
              
              return (
              <div 
                key={doc._id} 
                className="interactive-btn"
                style={{
                  ...styles.card,
                  position: "relative",
                  cursor: isUnclickable ? "default" : "pointer",
                  opacity: status === "Denied" ? 0.6 : 1
                }} 
                onClick={() => {
                  if (!isUnclickable) navigate(`/documents/${doc._id}`);
                }}
              >
                <div style={styles.cardTop}>
                  {renamingId === doc._id ? (
                    <input
                      autoFocus
                      style={styles.renameInput}
                      value={renameValue}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={() => submitRename(doc._id)}
                      onKeyDown={(e) => e.key === "Enter" && submitRename(doc._id)}
                    />
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <h3 style={styles.cardTitle}>{doc.title}</h3>
                      {doc.owner?._id === user?.id && (
                        <button
                          style={styles.renameIconBtn}
                          title="Rename"
                          onClick={(e) => startRename(doc, e)}
                        >
                          ✎
                        </button>
                      )}
                      {showPendingDot && <div style={styles.pendingDot} title="Pending Requests" />}
                      {hasUnread && !showPendingDot && <div style={styles.unreadDot} title="Unread Edits" />}
                    </div>
                  )}
                  <div style={styles.cardActions}>
                    {activeTab === "requests" && status && (
                      <span style={{
                        ...styles.statusBadge,
                        backgroundColor: status === "Accepted" ? "var(--accent-soft)" : status === "Denied" ? "var(--danger-soft)" : "#f0f0f0",
                        color: status === "Accepted" ? "var(--accent)" : status === "Denied" ? "var(--danger)" : "var(--ink-soft)"
                      }}>
                        {status}
                      </span>
                    )}
                    {activeTab === "requests" && status === "Accepted" && (
                      <button
                        style={{ ...styles.iconBtn, color: "var(--accent)", fontWeight: 500 }}
                        title="Go to Room"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/documents/${doc._id}`);
                        }}
                      >
                        Go to Room
                      </button>
                    )}
                    {doc.owner?._id === user?.id && doc.pendingRequests?.length > 0 && (
                      <button
                        style={{ ...styles.iconBtn, color: "var(--accent)" }}
                        title="Pending requests"
                        onClick={(e) => openRequestsPanel(doc, e)}
                      >
                        Requests ({doc.pendingRequests.length})
                      </button>
                    )}
                    {doc.owner?._id === user?.id && (
                      <button
                        style={styles.iconBtn}
                        title="Collaborators"
                        onClick={(e) => openCollaboratorsPanel(doc, e)}
                      >
                        Collaborators
                      </button>
                    )}
                    {doc.owner?._id === user?.id && (
                      <button
                        style={styles.leaveBtn}
                        className="interactive-btn"
                        title="Delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmState({ isOpen: true, actionType: "delete", docId: doc._id });
                        }}
                      >
                        Delete
                      </button>
                    )}
                    {activeTab === "requests" && status === "Denied" && (
                      <button
                        style={styles.leaveBtn}
                        className="interactive-btn"
                        title="Dismiss"
                        onClick={(e) => {
                          e.stopPropagation();
                          dismissDeniedRequest(doc._id);
                        }}
                      >
                        ✕
                      </button>
                    )}
                    {doc.owner?._id !== user?.id && activeTab === "joined" && (
                      <button
                        style={styles.leaveBtn}
                        className="interactive-btn"
                        title="Leave"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmState({ isOpen: true, actionType: "leave", docId: doc._id });
                        }}
                      >
                        Leave
                      </button>
                    )}
                  </div>
                </div>

                <div style={styles.cardMeta}>
                  {doc.owner?._id !== user?.id && (
                    <p style={{ margin: "0 0 4px", fontWeight: 500, color: "var(--ink)" }}>
                      Created by: {doc.owner?.name}
                    </p>
                  )}
                  <p style={{ margin: 0, fontWeight: 400, fontSize: 12, color: "var(--ink-soft)" }}>
                    Updated {new Date(doc.updatedAt).toLocaleDateString()}
                  </p>
                </div>

                {doc.owner?._id === user?.id && (
                  <button
                    style={styles.stamp}
                    className="interactive-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyCode(doc);
                    }}
                    title="Click to copy"
                  >
                    <span style={styles.stampLabel}>room code</span>
                    <span style={styles.stampCode}>{doc.roomCode}</span>
                    <span style={styles.stampCopy}>{copiedId === doc._id ? "copied" : "copy"}</span>
                  </button>
                )}
              </div>
              );
            })}
          </div>
        )}
      </main>

      {collaboratorsPanelDoc && (
        <div style={styles.modalOverlay} onClick={() => setCollaboratorsPanelDoc(null)}>
          <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>Collaborators for &ldquo;{collaboratorsPanelDoc.title}&rdquo;</h3>
            {collaboratorsPanelDoc.collaborators && collaboratorsPanelDoc.collaborators.length === 0 ? (
              <p style={styles.modalEmpty}>No collaborators.</p>
            ) : (
              <ul style={styles.requestList}>
                {collaboratorsPanelDoc.collaborators.map((c) => (
                  <li key={c._id} style={styles.requestRow}>
                    <div>
                      <p style={styles.requestName}>{c.name}</p>
                      <p style={styles.requestEmail}>{c.email}</p>
                    </div>
                    <div style={styles.requestActions}>
                      <button
                        style={styles.denyBtn}
                        onClick={() => removeCollaborator(c._id)}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <button style={styles.closeModalBtn} onClick={() => setCollaboratorsPanelDoc(null)}>
              Close
            </button>
          </div>
        </div>
      )}

      {requestsPanelDoc && (
        <div style={styles.modalOverlay} onClick={() => setRequestsPanelDoc(null)}>
          <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>Requests to join &ldquo;{requestsPanelDoc.title}&rdquo;</h3>
            {pendingRequests.length === 0 ? (
              <p style={styles.modalEmpty}>No pending requests.</p>
            ) : (
              <ul style={styles.requestList}>
                {pendingRequests.map((r) => (
                  <li key={r.user._id} style={styles.requestRow}>
                    <div>
                      <p style={styles.requestName}>{r.user.name}</p>
                      <p style={styles.requestEmail}>{r.user.email}</p>
                    </div>
                    <div style={styles.requestActions}>
                      <button
                        style={styles.approveBtn}
                        onClick={() => respondToRequest(r.user._id, "approve", "read-write")}
                        title="Can edit document"
                      >
                        Approve (Edit)
                      </button>
                      <button
                        style={{ ...styles.approveBtn, background: "var(--ink-soft)" }}
                        onClick={() => respondToRequest(r.user._id, "approve", "read-only")}
                        title="Can view only"
                      >
                        Approve (View)
                      </button>
                      <button
                        style={styles.denyBtn}
                        onClick={() => respondToRequest(r.user._id, "deny")}
                      >
                        Deny
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <button style={styles.closeModalBtn} onClick={() => setRequestsPanelDoc(null)}>
              Close
            </button>
          </div>
        </div>
      )}

      {profileModalOpen && (
        <div style={styles.modalOverlay} onClick={() => setProfileModalOpen(false)}>
          <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>Profile Settings</h3>
            
            <form onSubmit={updateProfile} style={{ marginBottom: "2rem" }}>
              <h4 style={{ margin: "0 0 1rem", color: "var(--ink)", fontWeight: 500 }}>Update Information</h4>
              {profileError && <p style={styles.errorBanner}>{profileError}</p>}
              {profileSuccess && <p style={{ ...styles.successBanner, background: "var(--success, #22c55e)", color: "#fff", padding: "10px", borderRadius: "4px", marginBottom: "1rem", fontSize: 14 }}>{profileSuccess}</p>}
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: "1rem" }}>
                <input
                  style={styles.joinInput}
                  placeholder="Name"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  required
                />
                <input
                  style={styles.joinInput}
                  type="email"
                  placeholder="Email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  required
                />
              </div>
              <button type="submit" style={styles.primaryBtn}>Save Information</button>
            </form>

            <form onSubmit={updatePassword} style={{ marginBottom: "1.5rem" }}>
              <h4 style={{ margin: "0 0 1rem", color: "var(--ink)", fontWeight: 500 }}>Change Password</h4>
              {passwordError && <p style={styles.errorBanner}>{passwordError}</p>}
              {passwordSuccess && <p style={{ ...styles.successBanner, background: "var(--success, #22c55e)", color: "#fff", padding: "10px", borderRadius: "4px", marginBottom: "1rem", fontSize: 14 }}>{passwordSuccess}</p>}
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: "1rem" }}>
                <input
                  style={styles.joinInput}
                  type="password"
                  placeholder="Old Password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  required
                />
                <input
                  style={styles.joinInput}
                  type="password"
                  placeholder="New Password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                />
                <input
                  style={styles.joinInput}
                  type="password"
                  placeholder="Confirm New Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
              <button type="submit" style={styles.primaryBtn}>Change Password</button>
            </form>

            <button style={{ ...styles.closeModalBtn, marginTop: "1rem" }} onClick={() => setProfileModalOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.actionType === "delete" ? "Delete Document" : "Leave Room"}
        message={
          confirmState.actionType === "delete"
            ? "Are you sure you want to delete this document? This action cannot be undone."
            : "Are you sure you want to leave this room? You will need the owner's approval to rejoin."
        }
        confirmText={confirmState.actionType === "delete" ? "Delete" : "Leave"}
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={confirmState.actionType === "delete" ? confirmDelete : confirmLeave}
        onCancel={() => setConfirmState({ isOpen: false, actionType: null, docId: null })}
      />
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "1.5rem 2.5rem",
    borderBottom: "1px solid var(--paper-shadow)",
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  brandMark: {
    fontFamily: "var(--font-display)",
    fontSize: 22,
    color: "var(--accent)",
  },
  brandName: {
    fontFamily: "var(--font-mono)",
    fontSize: 13,
    letterSpacing: "0.04em",
    color: "var(--ink-soft)",
    textTransform: "uppercase",
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: 16,
  },
  greeting: {
    fontSize: 14,
    color: "var(--ink-soft)",
  },
  greetingBtn: {
    fontSize: 14,
    color: "var(--accent)",
    background: "var(--accent-soft)",
    border: "none",
    padding: "6px 12px",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
    fontWeight: 500,
  },
  logoutBtn: {
    background: "transparent",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-sm)",
    padding: "6px 12px",
    fontSize: 13,
    color: "var(--ink-soft)",
    transition: "all 0.15s ease",
  },
  main: {
    maxWidth: 900,
    margin: "0 auto",
    padding: "2.5rem 2rem",
  },
  tabs: {
    display: "flex",
    gap: 16,
    marginBottom: "1.5rem",
    borderBottom: "1px solid var(--paper-shadow)",
  },
  tabBtn: {
    background: "none",
    border: "none",
    borderBottom: "2px solid transparent",
    padding: "0 4px 12px",
    fontSize: 15,
    color: "var(--ink-soft)",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  tabBtnActive: {
    color: "var(--ink)",
    borderBottomColor: "var(--accent)",
    fontWeight: 500,
  },
  toolbar: {
    display: "flex",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: "2rem",
  },
  primaryBtn: {
    background: "var(--accent)",
    color: "#fff",
    border: "none",
    borderRadius: "var(--radius-sm)",
    padding: "12px 20px",
    fontSize: 14,
    fontWeight: 500,
    cursor: "pointer",
    transition: "all 0.15s ease",
    boxShadow: "0 2px 4px rgba(28,28,30,0.08)",
  },
  joinForm: {
    display: "flex",
    gap: 8,
  },
  joinInput: {
    padding: "10px 12px",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-sm)",
    fontSize: 14,
    fontFamily: "var(--font-mono)",
    width: 180,
    background: "#fff",
  },
  secondaryBtn: {
    background: "transparent",
    border: "1px solid var(--accent)",
    borderRadius: "var(--radius-sm)",
    padding: "10px 16px",
    fontSize: 14,
    color: "var(--accent)",
    transition: "all 0.15s ease",
    cursor: "pointer",
  },
  errorBanner: {
    color: "var(--danger)",
    background: "var(--danger-soft)",
    padding: "10px 14px",
    borderRadius: "var(--radius-sm)",
    fontSize: 13,
    marginBottom: "1.5rem",
  },
  infoBanner: {
    color: "var(--accent)",
    background: "var(--accent-soft)",
    padding: "10px 14px",
    borderRadius: "var(--radius-sm)",
    fontSize: 13,
    marginBottom: "1.5rem",
  },
  empty: {
    textAlign: "center",
    padding: "4rem 0",
    color: "var(--ink-soft)",
  },
  emptyTitle: {
    fontFamily: "var(--font-display)",
    fontSize: 20,
    color: "var(--ink)",
    margin: "0 0 6px",
  },
  emptyHint: {
    fontSize: 14,
    margin: 0,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
    gap: 16,
  },
  card: {
    background: "#fff",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-md)",
    padding: "1.5rem",
    cursor: "pointer",
    transition: "all 0.15s ease-out",
    boxShadow: "0 1px 3px rgba(28,28,30,0.06)",
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  cardTop: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 10,
  },
  cardTitle: {
    fontSize: 17,
    margin: 0,
    flex: 1,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  renameInput: {
    fontSize: 16,
    fontFamily: "var(--font-display)",
    border: "1px solid var(--accent)",
    borderRadius: "var(--radius-sm)",
    padding: "2px 6px",
    flex: 1,
    background: "var(--paper)",
  },
  cardActions: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
  },
  iconBtn: {
    background: "var(--paper)",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-sm)",
    fontSize: 12,
    color: "var(--ink-soft)",
    padding: "4px 8px",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  leaveBtn: {
    background: "var(--paper)",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-sm)",
    fontSize: 12,
    color: "var(--danger)",
    padding: "4px 8px",
    cursor: "pointer",
    transition: "background 0.15s ease",
  },
  renameIconBtn: {
    background: "transparent",
    border: "none",
    color: "var(--ink-soft)",
    cursor: "pointer",
    fontSize: 14,
    padding: "2px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  statusBadge: {
    padding: "4px 8px",
    borderRadius: "12px",
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  pillBadge: {
    background: "var(--accent)",
    color: "#fff",
    padding: "2px 6px",
    borderRadius: "10px",
    fontSize: 11,
    fontWeight: 600,
    marginLeft: 6,
  },
  pendingDot: {
    width: 8,
    height: 8,
    borderRadius: "50%",
    backgroundColor: "var(--danger)",
    flexShrink: 0,
    boxShadow: "0 0 4px var(--danger)",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: "50%",
    backgroundColor: "var(--accent)",
    flexShrink: 0,
    boxShadow: "0 0 4px var(--accent)",
  },
  cardMeta: {
    fontSize: 12,
    color: "var(--ink-soft)",
    margin: "6px 0 14px",
  },
  stamp: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "var(--accent-soft)",
    border: "1.5px dashed var(--accent)",
    borderRadius: "var(--radius-sm)",
    padding: "10px 12px",
    width: "100%",
  },
  stampLabel: {
    fontSize: 10,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: "var(--accent)",
  },
  stampCode: {
    fontFamily: "var(--font-mono)",
    fontSize: 14,
    fontWeight: 600,
    color: "var(--ink)",
    flex: 1,
    textAlign: "left",
    letterSpacing: "0.1em",
  },
  stampCopy: {
    fontSize: 11,
    color: "var(--accent)",
  },
  modalOverlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: "rgba(28, 28, 30, 0.4)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "2rem",
    zIndex: 1000,
  },
  modal: {
    background: "#fff",
    borderRadius: "var(--radius-md)",
    padding: "1.5rem",
    width: "100%",
    maxWidth: 420,
    maxHeight: "70vh",
    overflowY: "auto",
  },
  modalTitle: {
    fontSize: 18,
    marginBottom: "1rem",
  },
  modalEmpty: {
    fontSize: 14,
    color: "var(--ink-soft)",
  },
  requestList: {
    listStyle: "none",
    padding: 0,
    margin: 0,
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  requestRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "10px 0",
    borderBottom: "1px solid var(--paper-shadow)",
  },
  requestName: {
    fontSize: 14,
    fontWeight: 500,
    margin: 0,
  },
  requestEmail: {
    fontSize: 12,
    color: "var(--ink-soft)",
    margin: 0,
  },
  requestActions: {
    display: "flex",
    gap: 6,
  },
  approveBtn: {
    background: "var(--accent)",
    color: "#fff",
    border: "none",
    borderRadius: "var(--radius-sm)",
    padding: "6px 12px",
    fontSize: 12,
  },
  denyBtn: {
    background: "none",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-sm)",
    padding: "6px 12px",
    fontSize: 12,
    color: "var(--danger)",
  },
  closeModalBtn: {
    marginTop: "1.25rem",
    background: "none",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-sm)",
    padding: "8px 14px",
    fontSize: 13,
    width: "100%",
  },
};
