import { useEffect, useRef, useState } from "react";
import {
  FiUsers,
  FiMessageSquare,
  FiX,
  FiSend,
  FiShield,
} from "react-icons/fi";

export default function LiveSidebar({
  activePanel,
  onClose,
  participants = [],
  captions = [],
  chatMessages = [],
  onSendChat,
  className = "",
}) {
  // ✅ PURE JS REFS (NO TS)
  const captionsEndRef = useRef(null);
  const chatEndRef = useRef(null);
  const chatContainerRef = useRef(null);
  const inputRef = useRef(null);

  const [autoScrollChat, setAutoScrollChat] = useState(true);
  const [participantSearch, setParticipantSearch] = useState("");

  /* ================= CAPTIONS AUTOSCROLL ================= */

  useEffect(() => {
    if (activePanel === "captions") {
      const timer = setTimeout(() => {
        captionsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [captions, activePanel]);

  /* ================= CHAT AUTOSCROLL ================= */

  useEffect(() => {
    if (activePanel === "chat" && autoScrollChat) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, activePanel, autoScrollChat]);

  useEffect(() => {
    if (activePanel !== "chat") return;

    const el = chatContainerRef.current;
    if (!el) return;

    const handleScroll = () => {
      const nearBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      setAutoScrollChat(nearBottom);
    };

    el.addEventListener("scroll", handleScroll);
    return () => el.removeEventListener("scroll", handleScroll);
  }, [activePanel]);

  /* ================= RESET ON PANEL CHANGE ================= */

  useEffect(() => {
    setAutoScrollChat(true);
  }, [activePanel]);

  /* ================= GUARD ================= */

  if (!activePanel) return null;

  /* ================= RENDER ================= */

  return (
    <aside className={`meet-sidebar ${className}`} role="complementary">
      {/* HEADER */}
      <header className="sidebar-header">
        <h2 className="sidebar-title">
          {activePanel === "people" && "Participants"}
          {activePanel === "captions" && "Live Captions"}
          {activePanel === "chat" && "Chat"}
        </h2>

        <button className="btn-close-sidebar" onClick={onClose}>
          <FiX />
        </button>
      </header>

      {/* CONTENT */}
      <div className="sidebar-content">
        {/* ================= PEOPLE ================= */}
        {activePanel === "people" && (
          <div className="people-list">
            <div className="sidebar-search-wrapper">
              <input
                type="text"
                placeholder="Search participants..."
                value={participantSearch}
                onChange={(e) => setParticipantSearch(e.target.value)}
                className="sidebar-search-input"
              />
            </div>

            <div className="people-list-header">
              In call · {participants.length}
            </div>

            <div className="people-scroll-area">
              {participants
                .filter(p => p.name?.toLowerCase().includes(participantSearch.toLowerCase()))
                .map((p) => (
                  <div key={p.id} className={`participant-item ${p.isSpeaking ? "speaking" : ""}`}>
                    <div
                      className={`participant-avatar ${p.isModerator ? "moderator" : ""
                        } ${p.isSpeaking ? "pulse-speaking" : ""}`}
                    >
                      {(p.name || "A").charAt(0).toUpperCase()}
                      {p.isSpeaking && <div className="speaking-dot-mini" />}
                    </div>

                    <div className="participant-info">
                      <div className="participant-name">
                        {p.name || "Anonymous"}
                        {p.isSelf && <span className="participant-you">(You)</span>}
                        {p.isModerator && <FiShield className="participant-mod" title="Moderator" />}
                      </div>
                      <div className="participant-status">
                        Remote Participant
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ================= CAPTIONS ================= */}
        {activePanel === "captions" && (
          <div className="transcription-log">
            {captions.length === 0 && (
              <p className="chat-empty-state">
                Transcription will appear here in real-time…
              </p>
            )}

            {captions.map((c, i) => (
              <div key={`${c.ts}-${i}`} className="log-card">
                <div className="log-header">
                  <span
                    className="log-speaker"
                    style={{
                      color: c.self
                        ? "var(--live-accent-primary)"
                        : "#8ab4f8",
                    }}
                  >
                    {c.speaker}
                  </span>

                  <span className="log-time">
                    {new Date(c.ts).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                </div>

                <div className="log-body">{c.text}</div>
              </div>
            ))}

            <div ref={captionsEndRef} />
          </div>
        )}

        {/* ================= CHAT ================= */}
        {activePanel === "chat" && (
          <div className="chat-container">
            <div
              className="chat-messages-area"
              ref={chatContainerRef}
            >
              {chatMessages.length === 0 && (
                <div className="chat-empty-state">
                  <FiMessageSquare size={28} />
                  <p>Send a message to everyone</p>
                </div>
              )}

              {chatMessages.map((m, i) => (
                <div
                  key={`${m.ts}-${i}`}
                  className={`chat-message-bubble ${m.self ? "self" : "other"
                    }`}
                >
                  <div className="chat-meta">
                    {m.self ? "You" : m.sender} ·{" "}
                    {new Date(m.ts).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                  <div className="chat-text">{m.message}</div>
                </div>
              ))}

              <div ref={chatEndRef} />
            </div>

            <form
              className="chat-input-wrapper"
              onSubmit={(e) => {
                e.preventDefault();
                const val = inputRef.current?.value?.trim();
                if (!val) return;
                onSendChat(val);
                inputRef.current.value = "";
              }}
            >
              <input
                ref={inputRef}
                className="chat-input"
                placeholder="Message everyone…"
                autoComplete="off"
              />
              <button type="submit" className="btn-send">
                <FiSend />
              </button>
            </form>
          </div>
        )}
      </div>
    </aside>
  );
}
