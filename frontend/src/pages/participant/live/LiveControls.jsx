import { useState, useEffect, useRef } from "react";
import {
  Mic,
  MicOff,
  Videocam,
  VideocamOff,
  ScreenShare,
  StopScreenShare,
  ClosedCaption,
  People,
  Chat,
  Fullscreen,
  FullscreenExit,
  CallEnd,
  EmojiEmotions,
  Info,
  PanTool,
  ContentCopy,
  Done,
  Close,
  Security,
} from "@mui/icons-material";

const REACTION_OPTIONS = [
  { id: "like", icon: "👍", label: "Like" },
  { id: "clap", icon: "👏", label: "Clap" },
  { id: "love", icon: "💖", label: "Love" },
  { id: "laugh", icon: "😂", label: "Laugh" },
  { id: "wow", icon: "😮", label: "Wow" },
  { id: "sad", icon: "😢", label: "Sad" },
  { id: "celebrate", icon: "✨", label: "Celebrate" },
];

export default function LiveControls({
  micOn,
  camOn,
  screenOn,
  activePanel,
  isFullscreen,
  controlsVisible,
  meetingTitle,
  meetingId,
  isModerator,
  onToggleMic,
  onToggleCamera,
  onToggleScreen,
  onToggleCaptions,
  onTogglePeople,
  onToggleChat,
  onToggleAnalytics,
  onToggleModControls,
  onToggleFullscreen,
  onReact,
  onRaiseHand,
  onUpdateTitle,
  onEndMeeting,
}) {
  const [showReactions, setShowReactions] = useState(false);
  const [showMeetingInfo, setShowMeetingInfo] = useState(false);
  const [showEndMenu, setShowEndMenu] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [copied, setCopied] = useState(false);

  const reactionsRef = useRef(null);
  const infoRef = useRef(null);
  const endMenuRef = useRef(null);

  const meetingUrl = `${window.location.origin}/join/${meetingId}`;

  useEffect(() => {
    if (!controlsVisible) {
      setShowReactions(false);
      setShowMeetingInfo(false);
      setShowEndMenu(false);
    }
  }, [controlsVisible]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (reactionsRef.current && !reactionsRef.current.contains(e.target)) {
        setShowReactions(false);
      }
      if (infoRef.current && !infoRef.current.contains(e.target)) {
        setShowMeetingInfo(false);
      }
      if (endMenuRef.current && !endMenuRef.current.contains(e.target)) {
        setShowEndMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(meetingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRaiseHand = () => {
    onRaiseHand?.();
    setIsHandRaised(!isHandRaised);
  };

  return (
    <div className={`meet-controls ${!controlsVisible ? "minimized" : ""}`}>
      {/* LEFT: Meeting Info */}
      <div className="controls-section left">
        <div className="controls-group" ref={infoRef}>
          <button
            className={`btn-control-ghost ${showMeetingInfo ? "active" : ""}`}
            onClick={() => setShowMeetingInfo(!showMeetingInfo)}
          >
            <Info />
            <span className="live-session-label">DETAILS</span>
          </button>

          {showMeetingInfo && (
            <div className="meeting-info-popup">
              <div className="popup-header">
                <h4>Meeting Details</h4>
                <button className="btn-close-popup" onClick={() => setShowMeetingInfo(false)}><Close /></button>
              </div>

              <div className="popup-body">
                <section className="popup-section">
                  <header className="section-header">
                    <label>Meeting Title</label>
                  </header>
                  <p className="description-text">{meetingTitle}</p>
                </section>

                <section className="popup-section">
                  <header className="section-header">
                    <label>Joining Info</label>
                  </header>
                  <p className="sub-text">Share this link to invite others</p>
                  <div className="copy-field-group">
                    <input type="text" readOnly value={meetingUrl} className="copy-input" />
                    <button onClick={copyToClipboard} className={`btn-copy-action ${copied ? 'copied' : ''}`}>
                      {copied ? <Done /> : <ContentCopy />}
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CENTER: Primary Actions */}
      <div className="controls-section center">
        <div className="controls-group">
          <button
            className={`btn-control-mini ${!micOn ? "danger" : ""}`}
            onClick={onToggleMic}
            data-tooltip={micOn ? "Mute Mic" : "Unmute Mic"}
          >
            {micOn ? <Mic /> : <MicOff />}
          </button>

          <button
            className={`btn-control-mini ${!camOn ? "danger" : ""}`}
            onClick={onToggleCamera}
            data-tooltip={camOn ? "Stop Video" : "Start Video"}
          >
            {camOn ? <Videocam /> : <VideocamOff />}
          </button>

          <button
            className={`btn-control-mini ${screenOn ? "active" : ""}`}
            onClick={onToggleScreen}
            data-tooltip={screenOn ? "Stop Sharing" : "Share Screen"}
          >
            {screenOn ? <StopScreenShare /> : <ScreenShare />}
          </button>

          <button
            className={`btn-control-mini ${isHandRaised ? "active" : ""}`}
            onClick={handleRaiseHand}
            data-tooltip={isHandRaised ? "Lower Hand" : "Raise Hand"}
          >
            <PanTool />
          </button>

          <div style={{ position: "relative" }} ref={reactionsRef}>
            <button
              className={`btn-control-mini ${showReactions ? "active" : ""}`}
              onClick={() => setShowReactions((v) => !v)}
              data-tooltip="Reactions"
            >
              <EmojiEmotions />
            </button>

            {showReactions && (
              <div className="reactions-picker">
                {REACTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    className="btn-emoji"
                    onClick={() => {
                      onReact(opt.id);
                      setShowReactions(false);
                    }}
                  >
                    {opt.icon}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ position: "relative" }} ref={endMenuRef}>
            <button
              className="btn-control-mini danger-hangup"
              onClick={() => onEndMeeting?.(false)}
              data-tooltip="Leave Meeting"
            >
              <CallEnd />
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT: Utilities */}
      <div className="controls-section right">
        <div className="controls-group">
          <button
            className={`btn-control-mini ${activePanel === "captions" ? "active" : ""}`}
            onClick={onToggleCaptions}
            data-tooltip="Live Captions"
          >
            <ClosedCaption />
          </button>

          <button
            className={`btn-control-mini ${activePanel === "people" ? "active" : ""}`}
            onClick={onTogglePeople}
            data-tooltip="Participants"
          >
            <People />
          </button>

          <button
            className={`btn-control-mini ${activePanel === "chat" ? "active" : ""}`}
            onClick={onToggleChat}
            data-tooltip="Chat log"
          >
            <Chat />
          </button>

          <button
            className="btn-control-mini"
            onClick={onToggleFullscreen}
            data-tooltip={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? <FullscreenExit /> : <Fullscreen />}
          </button>
        </div>
      </div>
    </div>
  );
}
