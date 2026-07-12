import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import axios from "axios";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import { useAuth, API_URL } from "./AuthContext";
import ConfirmModal from "./ConfirmModal";

// A small fixed palette so each person's presence dot gets a stable-ish
// color drawn from the same family as the app accent, not random rainbow.
const DOT_COLORS = ["#3D5A80", "#9C6644", "#5B7553", "#7A5C7E"];
function colorForUser(userId) {
  let hash = 0;
  for (let i = 0; i < (userId || "").length; i++) hash = (hash + userId.charCodeAt(i)) % DOT_COLORS.length;
  return DOT_COLORS[hash];
}

const QUILL_MODULES = {
  toolbar: [
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    ["clean"],
  ],
};

export default function Editor() {
  const { id: documentId } = useParams();
  const { token, user } = useAuth();
  const navigate = useNavigate();

  const [content, setContent] = useState("");
  const [localContent, setLocalContent] = useState("");
  const [title, setTitle] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [presentUsers, setPresentUsers] = useState([]);
  const [saveStatus, setSaveStatus] = useState("saved");
  const [typingUsers, setTypingUsers] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const [collaboratorsList, setCollaboratorsList] = useState([]);
  const [collabDropdownOpen, setCollabDropdownOpen] = useState(false);
  const [joinToasts, setJoinToasts] = useState([]);
  const [accessLevels, setAccessLevels] = useState({});
  const [myAccessLevel, setMyAccessLevel] = useState("read-write");

  // New features state
  const [snapshotsPanelOpen, setSnapshotsPanelOpen] = useState(false);
  const [snapshots, setSnapshots] = useState([]);
  const [snapshotTitle, setSnapshotTitle] = useState("");
  const [lastEditInfo, setLastEditInfo] = useState(null);
  
  // Confirm Modal state
  const [confirmRestore, setConfirmRestore] = useState({ isOpen: false, versionId: null });

  const socketRef = useRef(null);
  const debounceTimer = useRef(null);
  const reactQuillRef = useRef(null);
  const hasReceivedInitialPresence = useRef(false);
  const recentlyLeft = useRef({});
  const collabDropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (collabDropdownRef.current && !collabDropdownRef.current.contains(event.target)) {
        setCollabDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [isOwner, setIsOwner] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [requestsPanelOpen, setRequestsPanelOpen] = useState(false);
  const [pendingRequestsList, setPendingRequestsList] = useState([]);

  const fetchRequestsList = async () => {
    try {
      const res = await axios.get(`${API_URL}/documents/${documentId}/requests`, { headers: { Authorization: `Bearer ${token}` } });
      setPendingRequestsList(res.data);
      setPendingRequestsCount(res.data.length);
    } catch (err) {
      console.error("Failed to fetch requests", err);
    }
  };

  const respondToRequest = async (userId, action, accessLevel = "read-write") => {
    try {
      await axios.post(`${API_URL}/documents/${documentId}/requests/${userId}/${action}`, { accessLevel }, { headers: { Authorization: `Bearer ${token}` } });
      if (action === "approve") {
        setAccessLevels((prev) => ({ ...prev, [userId]: accessLevel }));
        const approvedUser = pendingRequestsList.find((r) => r.user._id === userId)?.user;
        if (approvedUser) {
          setCollaboratorsList((prev) => [...prev, approvedUser]);
        }
      }
      setPendingRequestsList((prev) => prev.filter((r) => r.user._id !== userId));
      setPendingRequestsCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error(`Failed to ${action} request`, err);
    }
  };

  const changeAccessLevel = async (userId, newAccess) => {
    try {
      await axios.put(`${API_URL}/documents/${documentId}/collaborators/${userId}/access`, { accessLevel: newAccess }, { headers: { Authorization: `Bearer ${token}` } });
      setAccessLevels((prev) => ({ ...prev, [userId]: newAccess }));
    } catch (err) {
      console.error("Failed to update access level", err);
    }
  };

  useEffect(() => {
    axios
      .get(`${API_URL}/documents/${documentId}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        setTitle(res.data.title);
        setRoomCode(res.data.roomCode);

        let initialContent = res.data.content || "";
        try {
          const parsed = JSON.parse(initialContent);
          if (parsed && parsed.ops) {
            initialContent = parsed;
          }
        } catch (e) {
          // Not a Delta JSON, use raw HTML
        }

        setContent(initialContent);
        setLocalContent(res.data.content || "");
        setSnapshots(res.data.snapshots || []);
        const isUserOwner = res.data.owner?._id === user?.id;
        setIsOwner(isUserOwner);
        setOwnerName(res.data.owner?.name || "");
        
        const ownerObj = res.data.owner ? { ...res.data.owner, isOwnerRole: true } : null;
        const collabs = res.data.collaborators || [];
        setCollaboratorsList(ownerObj ? [ownerObj, ...collabs] : collabs);

        const aLevels = res.data.accessLevels || {};
        setAccessLevels(aLevels);
        setMyAccessLevel(isUserOwner ? "read-write" : (aLevels[user?.id] || "read-write"));

        setPendingRequestsCount(res.data.pendingRequests?.length || 0);
        setIsLoaded(true);
      })
      .catch(() => navigate("/dashboard"));

    const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5001";
    const socket = io(SOCKET_URL, { auth: { token } });
    socketRef.current = socket;

    socket.on("connect_error", () => navigate("/"));

    socket.emit("join-document", { documentId, userName: user?.name });

    socket.on("receive-changes", (payload) => {
      const incomingFull = typeof payload === "string" ? payload : payload.content;
      const incomingDelta = typeof payload === "string" ? null : payload.delta;

      if (reactQuillRef.current) {
        const editor = reactQuillRef.current.getEditor();
        if (incomingDelta) {
          editor.updateContents(incomingDelta);
        } else {
          try {
            const parsed = JSON.parse(incomingFull);
            editor.setContents(parsed, "silent");
          } catch (e) {
            if (editor.root.innerHTML !== incomingFull) {
              const selection = editor.getSelection();
              editor.clipboard.dangerouslyPasteHTML(incomingFull);
              if (selection) {
                setTimeout(() => {
                  try { editor.setSelection(selection); } catch (e) { }
                }, 0);
              }
            }
          }
        }
        setLocalContent(editor.root.innerHTML);
      }
    });
    socket.on("presence-update", (users) => {
      setPresentUsers((prev) => {
        const now = Date.now();
        // Track who left
        const leftUsers = prev.filter(p => !users.find(u => u.userId === p.userId));
        leftUsers.forEach(u => {
          recentlyLeft.current[u.userId] = now;
        });

        if (hasReceivedInitialPresence.current) {
          // Find users who are in 'users' but were not in 'prev'
          const newUsers = users.filter((u) => u.userId !== user?.id && !prev.find((p) => p.userId === u.userId));
          if (newUsers.length > 0) {
            newUsers.forEach(u => {
              // Ignore users who recently left (e.g. within the last 10 seconds due to a page refresh)
              const lastLeft = recentlyLeft.current[u.userId] || 0;
              if (now - lastLeft > 10000) {
                const toastId = Date.now() + Math.random();
                setJoinToasts(pt => [...pt, { id: toastId, name: u.userName || "Anonymous" }]);
                setTimeout(() => {
                  setJoinToasts(pt => pt.filter(t => t.id !== toastId));
                }, 4000);
              }
            });
          }
        } else {
          hasReceivedInitialPresence.current = true;
        }
        return users;
      });
    });
    
    socket.on("access-updated", ({ userId, accessLevel }) => {
      setAccessLevels((prev) => ({ ...prev, [userId]: accessLevel }));
      if (user?.id === userId) {
        setMyAccessLevel(accessLevel);
      }
    });
    socket.on("user-typing", ({ userId, userName }) => {
      setTypingUsers((prev) => {
        if (!prev.find((u) => u.userId === userId)) {
          return [...prev, { userId, userName }];
        }
        return prev;
      });
    });
    socket.on("stopped-typing", ({ userId }) => {
      setTypingUsers((prev) => prev.filter((u) => u.userId !== userId));
    });
    socket.on("title-updated", (newTitle) => {
      setTitle(newTitle);
    });
    socket.on("dashboard-update", () => {
      // Re-fetch to update pending requests count
      axios.get(`${API_URL}/documents/${documentId}`, { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => {
          setPendingRequestsCount(res.data.pendingRequests?.length || 0);
          if (requestsPanelOpen) fetchRequestsList();
        })
        .catch(() => {});
    });

    socket.on("last-edit-update", (edit) => {
      setLastEditInfo(edit);
    });

    socket.on("document-restored", (restoredContent) => {
      if (reactQuillRef.current) {
        const editor = reactQuillRef.current.getEditor();
        try {
          const parsed = JSON.parse(restoredContent);
          editor.setContents(parsed, "silent");
        } catch (e) {
          editor.root.innerHTML = restoredContent;
        }
      }
      setLocalContent(restoredContent);
      setLastEditInfo(null);
      
      const toastId = Date.now();
      setJoinToasts(pt => [...pt, { id: toastId, name: "Document restored by owner!", isAlert: true }]);
      setTimeout(() => setJoinToasts(pt => pt.filter(t => t.id !== toastId)), 4000);
    });
    // Safety net: the REST check above already blocks most unauthorized
    // visits before the editor even mounts, but if access is revoked in
    // between, or someone reaches this page some other way, the server
    // will refuse to let the socket actually join the room.
    socket.on("join-denied", () => navigate("/dashboard"));

    return () => socket.disconnect();
  }, [documentId]);

  const handleChange = (value, delta, source, editor) => {
    setLocalContent(value);

    if (source === "user") {
      setSaveStatus("saving");

      const fullDeltaString = JSON.stringify(editor.getContents());

      socketRef.current.emit("typing", { documentId });
      socketRef.current.emit("send-changes", { documentId, content: fullDeltaString, delta });

      // Track Last Edit
      let action = "edited the document";
      if (delta && delta.ops) {
        for (let op of delta.ops) {
          if (op.insert) {
            action = `added text`;
            if (typeof op.insert === "string" && op.insert.trim()) {
              const snippet = op.insert.trim().substring(0, 15);
              action = `added "${snippet}..."`;
            }
            break;
          } else if (op.delete) {
            action = `deleted content`;
            break;
          } else if (op.attributes) {
            action = `formatted text`;
            break;
          }
        }
      }
      socketRef.current.emit("new-edit", { documentId, userName: user?.name, action });

      clearTimeout(debounceTimer.current);
      debounceTimer.current = setTimeout(() => {
        socketRef.current.emit("save-document", { documentId, content: fullDeltaString });
        setSaveStatus("saved");
      }, 1000);
    }
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (!e.shiftKey) {
        socketRef.current?.emit("undo-edit", { documentId });
      } else {
        socketRef.current?.emit("redo-edit", { documentId });
      }
    }
  };

  const takeSnapshot = async (e) => {
    e.preventDefault();
    if (!snapshotTitle.trim()) return;
    try {
      const res = await axios.post(`${API_URL}/documents/${documentId}/snapshots`, { title: snapshotTitle }, { headers: { Authorization: `Bearer ${token}` } });
      setSnapshots(res.data);
      setSnapshotTitle("");
    } catch (err) {
      console.error("Failed to take snapshot", err);
    }
  };

  const handleRestoreVersion = (versionId) => {
    setConfirmRestore({ isOpen: true, versionId });
  };

  const confirmRestoreVersion = async () => {
    const vId = confirmRestore.versionId;
    setConfirmRestore({ isOpen: false, versionId: null });
    if (!vId) return;

    try {
      await axios.post(`${API_URL}/documents/${documentId}/snapshots/${vId}/restore`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setSnapshotsPanelOpen(false);
    } catch (err) {
      console.error("Failed to restore snapshot", err);
    }
  };

  const handleTitleChange = (e) => {
    const newTitle = e.target.value;
    setTitle(newTitle);   
    socketRef.current.emit("title-updated", { documentId, title: newTitle });
  };

  const handleTitleBlur = () => {
    axios.patch(`${API_URL}/documents/${documentId}`, { title }, { headers: { Authorization: `Bearer ${token}` } });
  };

  const plainText = localContent.replace(/<[^>]*>/g, "");
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const charCount = plainText.length;

  return (
    <div style={styles.page}>
      {/* Evening Dusk Leaves Background */}
      <div className="dusk-bg">
        {Array.from({ length: 25 }).map((_, i) => (
          <div
            key={i}
            className="leaf"
            style={{
              top: `${Math.random() * -50}%`,
              left: `${Math.random() * 100}%`,
              width: `${Math.random() * 20 + 15}px`,
              height: `${Math.random() * 20 + 15}px`,
              animationDelay: `${Math.random() * 15}s`,
              animationDuration: `${Math.random() * 10 + 10}s`,
            }}
          />
        ))}
      </div>

      <header style={styles.header} className="resp-padding resp-header">
        <div style={styles.headerLeft}>
          <button onClick={() => navigate("/dashboard")} className="interactive-btn" style={styles.backBtn}>
            ← Dashboard
          </button>
          {roomCode && (
            <span style={styles.roomCodeBadge}>
              Code: <strong>{roomCode}</strong>
            </span>
          )}
          {ownerName && (
            <span style={styles.ownerBadge}>
              Owner: <strong>{ownerName}</strong>
            </span>
          )}
        </div>
        <div style={styles.headerRight}>
          {isOwner && (
            <button
              onClick={() => setSnapshotsPanelOpen(true)}
              style={styles.headerRequestsBtn}
            >
              Version History
            </button>
          )}
          {isOwner && pendingRequestsCount > 0 && (
            <button
              onClick={() => setRequestsPanelOpen(true) || fetchRequestsList()}
              style={styles.headerRequestsBtn}
            >
              Requests ({pendingRequestsCount})
            </button>
          )}
        </div>

        <div style={styles.presenceRow}>
          {typingUsers.length > 0 && (
            <span style={styles.typingIndicator}>
              {typingUsers.map(u => u.userName || "Anonymous").join(", ")} {typingUsers.length === 1 ? "is" : "are"} typing...
            </span>
          )}
          <div style={{ position: "relative" }} ref={collabDropdownRef}>
            <button
              style={styles.collabDropdownBtn}
              onClick={() => setCollabDropdownOpen(!collabDropdownOpen)}
            >
              Collaborators ({presentUsers.length} Active) ▾
            </button>
            {collabDropdownOpen && (
                <div style={styles.collabDropdownMenu} className="resp-dropdown">
                {collaboratorsList.length === 0 ? (
                  <div style={styles.collabDropdownItem}>No collaborators yet</div>
                ) : (
                  collaboratorsList.map((c) => {
                    const isPresent = presentUsers.some((pu) => pu.userId === c._id);
                    return (
                      <div key={c._id} style={{ ...styles.collabDropdownItem, display: "flex", justifyContent: "space-between", gap: 16 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{
                            width: 8, height: 8, borderRadius: "50%",
                            background: isPresent ? "var(--success, #22c55e)" : "var(--ink-soft)",
                            boxShadow: isPresent ? "0 0 8px var(--success, #22c55e)" : "none"
                          }} />
                          <span style={{ color: "var(--ink)", fontWeight: 500 }}>
                            {c.name} {c.isOwnerRole && <span style={{ color: "var(--ink-soft)", fontSize: 12, fontWeight: 400 }}>(Owner)</span>}
                          </span>
                        </div>
                        {!c.isOwnerRole && isOwner && (
                          <select 
                            value={accessLevels[c._id] || "read-write"}
                            onChange={(e) => changeAccessLevel(c._id, e.target.value)}
                            style={styles.accessSelect}
                          >
                            <option value="read-write">Read-Write</option>
                            <option value="read-only">Read-Only</option>
                          </select>
                        )}
                        {!c.isOwnerRole && !isOwner && (
                          <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>
                            ({accessLevels[c._id] || "read-write"})
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main style={styles.main}>
        <div style={styles.titleRow}>
          <input 
            value={title} 
            onChange={handleTitleChange} 
            onBlur={handleTitleBlur}
            style={styles.titleInput} 
            className="resp-title"
            disabled={!isOwner}
          />
          <span style={styles.saveStatus}>{saveStatus === "saving" ? "saving..." : "saved"}</span>
        </div>

        <div style={styles.editorWrapper} onKeyDown={handleKeyDown}>
          {isLoaded ? (
            <ReactQuill 
              ref={reactQuillRef}
              theme="snow"
              defaultValue={content}
              onChange={handleChange}
              modules={QUILL_MODULES}
              readOnly={myAccessLevel === "read-only"}
              className={myAccessLevel === "read-only" ? "read-only-editor" : ""}
              style={styles.quill}
            />
          ) : (
            <div style={{ padding: "1.5rem", color: "var(--ink-soft)" }}>Loading editor...</div>
          )}
        </div>

        <div style={styles.metaRow}>
          <div style={styles.wordCount}>
            {wordCount} words • {charCount} characters
          </div>
          {lastEditInfo && (
            <div style={{ ...styles.wordCount, color: "var(--accent-soft)", fontStyle: "italic", marginLeft: 16 }}>
              Last edited by {lastEditInfo.userName}: {lastEditInfo.action}
            </div>
          )}
        </div>
      </main>

      {requestsPanelOpen && (
        <div style={styles.modalOverlay} onClick={() => setRequestsPanelOpen(false)}>
          <div style={styles.modal} className="resp-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>Requests to join &ldquo;{title}&rdquo;</h3>
            {pendingRequestsList.length === 0 ? (
              <p style={styles.modalEmpty}>No pending requests.</p>
            ) : (
              <ul style={styles.requestList}>
                {pendingRequestsList.map((r) => (
                  <li key={r.user._id} style={styles.requestRow}>
                    <div>
                      <p style={styles.requestName}>{r.user.name}</p>
                      <p style={styles.requestEmail}>{r.user.email}</p>
                    </div>
                    <div style={styles.requestActions}>
                      <button
                        style={{ ...styles.approveBtn, background: "var(--success, #22c55e)" }}
                        onClick={() => respondToRequest(r.user._id, "approve", "read-write")}
                      >
                        Approve (Write)
                      </button>
                      <button
                        style={styles.approveBtn}
                        onClick={() => respondToRequest(r.user._id, "approve", "read-only")}
                      >
                        Approve (Read)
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
            <button style={styles.closeModalBtn} onClick={() => setRequestsPanelOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}

      {snapshotsPanelOpen && (
        <div style={styles.modalOverlay} onClick={() => setSnapshotsPanelOpen(false)}>
          <div style={{ ...styles.modal, width: 600, maxWidth: "90%" }} className="resp-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>Version History</h3>
            
            <form onSubmit={takeSnapshot} style={{ marginBottom: "2rem", display: "flex", gap: 8 }}>
              <input 
                style={{ ...styles.titleInput, flex: 1, border: "1px solid var(--paper-shadow)" }}
                placeholder="Snapshot Name (e.g. V1 Final)"
                value={snapshotTitle}
                onChange={(e) => setSnapshotTitle(e.target.value)}
              />
              <button type="submit" style={styles.approveBtn}>Take Snapshot</button>
            </form>

            <h4 style={{ margin: "0 0 1rem", color: "var(--ink)", fontWeight: 500 }}>Saved Snapshots</h4>
            {snapshots.length === 0 ? (
              <p style={styles.modalEmpty}>No snapshots taken yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12, maxHeight: 300, overflowY: "auto" }}>
                {[...snapshots].reverse().map((snap) => (
                  <div key={snap._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--paper)", padding: "12px", borderRadius: "var(--radius-md)" }}>
                    <div>
                      <h4 style={{ margin: 0, fontWeight: 500 }}>{snap.title}</h4>
                      <p style={{ margin: 0, fontSize: 12, color: "var(--ink-soft)" }}>{new Date(snap.createdAt).toLocaleString()}</p>
                    </div>
                    <button 
                      onClick={() => handleRestoreVersion(snap._id)}
                      style={{ ...styles.approveBtn, background: "var(--ink)" }}
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button style={{ ...styles.closeModalBtn, marginTop: "1.5rem" }} onClick={() => setSnapshotsPanelOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      <div style={styles.toastContainer}>
        {joinToasts.map((toast) => (
          <div key={toast.id} style={{ ...styles.toast, background: toast.isAlert ? "var(--accent)" : "var(--ink)" }}>
            {toast.isAlert ? (
              <strong>{toast.name}</strong>
            ) : (
              <><strong>{toast.name}</strong> joined the editor 🎉</>
            )}
          </div>
        ))}
      </div>

      <ConfirmModal
        isOpen={confirmRestore.isOpen}
        title="Restore Version"
        message="Are you sure you want to restore this version? This will instantly overwrite the live document for everyone."
        confirmText="Restore"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={confirmRestoreVersion}
        onCancel={() => setConfirmRestore({ isOpen: false, versionId: null })}
      />
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    position: "relative",
    // Background handled by .dusk-bg
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "1rem 2rem",
    borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
    background: "rgba(10, 20, 15, 0.6)", // Transparent dark green
    backdropFilter: "blur(12px)",
    WebkitBackdropFilter: "blur(12px)",
    position: "relative",
    zIndex: 20,
    flexWrap: "wrap",
    gap: "10px",
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 16,
  },
  backBtn: {
    background: "none",
    border: "none",
    fontSize: 14,
    color: "rgba(255, 255, 255, 0.7)",
    padding: 0,
    cursor: "pointer",
    transition: "color 0.15s ease",
  },
  roomCodeBadge: {
    fontSize: 12,
    color: "var(--accent)",
    background: "var(--accent-soft)",
    padding: "4px 8px",
    borderRadius: "var(--radius-sm)",
    fontFamily: "var(--font-mono)",
  },
  presenceRow: {
    display: "flex",
    gap: 14,
    alignItems: "center",
  },
  presenceDot: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: 13,
    color: "var(--ink-soft)",
  },
  typingIndicator: {
    fontSize: 12,
    color: "var(--ink-soft)",
    fontStyle: "italic",
    marginRight: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: "50%",
    display: "inline-block",
  },
  aloneNote: {
    fontSize: 13,
    color: "var(--ink-soft)",
    fontStyle: "italic",
  },
  main: {
    maxWidth: 720,
    margin: "0 auto",
    padding: "2.5rem 2rem",
    position: "relative",
    zIndex: 10,
  },
  titleRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: "1.25rem",
  },
  titleInput: {
    fontSize: 28,
    fontFamily: "var(--font-display)",
    fontWeight: 600,
    border: "1px solid transparent",
    background: "transparent",
    padding: "4px 8px",
    color: "#fff",
    textShadow: "0 2px 4px rgba(0, 0, 0, 0.5)",
    width: "70%",
    transition: "all 0.15s ease",
    borderRadius: "var(--radius-sm)",
  },
  saveStatus: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.6)",
    fontFamily: "var(--font-body)",
  },
  editorWrapper: {
    background: "var(--surface)",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-md)",
    overflow: "auto",
    boxShadow: "0 4px 12px rgba(28,28,30,0.05)",
    position: "relative",
    zIndex: 10,
    resize: "vertical",
    minHeight: "55vh",
    display: "flex",
    flexDirection: "column",
  },
  quill: {
    fontFamily: "var(--font-body)",
    fontSize: 17,
    flex: 1,
    display: "flex",
    flexDirection: "column",
  },
  footer: {
    display: "flex",
    gap: 10,
    fontSize: 12,
    color: "var(--ink-soft)",
    marginTop: 16,
    alignItems: "center",
  },
  wordCount: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.6)",
    fontFamily: "var(--font-body)",
  },
  headerRequestsBtn: {
    background: "var(--accent)",
    color: "#fff",
    border: "none",
    padding: "8px 14px",
    borderRadius: "var(--radius-sm)",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
    boxShadow: "0 2px 4px rgba(28,28,30,0.08)",
  },
  modalOverlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: "rgba(0,0,0,0.4)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "2rem",
    zIndex: 1000,
    backdropFilter: "blur(4px)",
  },

  ownerBadge: {
    background: "var(--paper)",
    padding: "4px 10px",
    borderRadius: "16px",
    fontSize: 13,
    color: "var(--ink-soft)",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
  },
  modal: {
    background: "#fff",
    padding: "2rem",
    borderRadius: "var(--radius-lg)",
    width: "100%",
    maxWidth: 480,
    boxShadow: "0 24px 48px rgba(0,0,0,0.1)",
  },
  modalTitle: {
    margin: "0 0 1.5rem",
    fontSize: 20,
    fontFamily: "var(--font-display)",
    color: "var(--ink)",
  },
  modalEmpty: {
    color: "var(--ink-soft)",
    fontStyle: "italic",
    marginBottom: "1.5rem",
  },
  requestList: {
    listStyle: "none",
    padding: 0,
    margin: "0 0 1.5rem",
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  requestRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "12px 16px",
    background: "var(--paper)",
    borderRadius: "var(--radius-md)",
  },
  requestName: { margin: 0, fontWeight: 500, color: "var(--ink)" },
  requestEmail: { margin: 0, fontSize: 13, color: "var(--ink-soft)" },
  requestActions: { display: "flex", gap: 8 },
  approveBtn: {
    background: "var(--accent)",
    color: "#fff",
    border: "none",
    padding: "6px 14px",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
    fontSize: 13,
  },
  denyBtn: {
    background: "var(--danger-soft)",
    color: "var(--danger)",
    border: "none",
    padding: "6px 14px",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
    fontSize: 13,
  },
  closeModalBtn: {
    width: "100%",
    padding: "10px",
    background: "transparent",
    border: "1px solid var(--paper-shadow)",
    borderRadius: "var(--radius-md)",
    cursor: "pointer",
    color: "var(--ink-soft)",
    fontWeight: 500,
  },
  collabDropdownBtn: {
    background: "var(--paper)",
    border: "1px solid var(--paper-shadow)",
    padding: "6px 12px",
    borderRadius: "20px",
    fontSize: 13,
    fontWeight: 500,
    color: "var(--ink)",
    cursor: "pointer",
  },
  collabDropdownMenu: {
    position: "absolute",
    top: "100%",
    right: 0,
    marginTop: 8,
    background: "#fff",
    border: "1px solid var(--paper-shadow)",
    zIndex: 1000,
    borderRadius: "var(--radius-md)",
    boxShadow: "0 8px 24px rgba(0,0,0,0.1)",
    padding: "8px 0",
    minWidth: 200,
  },
  collabDropdownItem: {
    padding: "8px 16px",
    fontSize: 14,
    whiteSpace: "nowrap",
    color: "var(--ink)",
  },
  toastContainer: {
    position: "fixed",
    top: 72,
    right: 32,
    display: "flex",
    flexDirection: "column",
    gap: 12,
    zIndex: 2000,
  },
  toast: {
    background: "var(--ink)",
    color: "#fff",
    padding: "12px 20px",
    borderRadius: "var(--radius-md)",
    fontSize: 14,
    boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
    animation: "fadeInUp 0.3s ease forwards",
  },
  accessSelect: {
    fontSize: 12,
    padding: "2px 6px",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--paper-shadow)",
    background: "var(--paper)",
    color: "var(--ink)",
    cursor: "pointer",
  },
};
