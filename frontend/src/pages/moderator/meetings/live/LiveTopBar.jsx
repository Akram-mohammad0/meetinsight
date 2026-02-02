import { FiMicOff } from "react-icons/fi";

export default function LiveTopBar({
  title = "Live meeting",
  time,
  isTranscribing = true,
  isFullscreen = false,
  isModerator = false,
}) {
  /**
   * FULLSCREEN RULE (Google Meet style)
   */
  if (isFullscreen) return null;

  return (
    <header className="meet-topbar">
      <div className="meet-topbar-left">
        <div className="meet-brand">
        </div>
        <div className="meet-topbar-divider" />
        <div className="live-badge">
          <div className="live-badge-dot" />
          Live
        </div>
        <div className="meet-title">{title}</div>
        <div className="meet-timer">{time}</div>
      </div>

      <div className="meet-status-indicator">
        {isTranscribing ? (
          <>
            <div className="transcribing-wave">
              <div className="wave-bar" />
              <div className="wave-bar" />
              <div className="wave-bar" />
            </div>
            <span className="status-text">Listening & Transcribing</span>
          </>
        ) : (
          <>
            <FiMicOff style={{ color: "var(--live-color-danger)" }} />
            <span
              className="status-text"
              style={{ color: "var(--live-color-danger)" }}
            >
              Transcription Paused
            </span>
          </>
        )}
      </div>

      <div className="meet-topbar-right">
        {/* Button removed. All controls are now in the bottom bar. */}
      </div>
    </header>
  );
}
