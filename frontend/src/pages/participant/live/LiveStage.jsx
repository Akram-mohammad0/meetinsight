import { useMemo, useEffect, useRef } from "react";
import { PresentToAll } from "@mui/icons-material";
import { FiMicOff, FiUser } from "react-icons/fi";

/* =========================================================================
   GRID TILE COMPONENT
   Renders an individual participant (Self or Remote)
   ========================================================================= */
const ParticipantTile = ({
  participant,
  videoRef,
  camOn,
  camStream,
  isSpeaking,
  isScreenSharing
}) => {
  const { isSelf, name } = participant;
  const initials = (name && name.length > 0) ? name.charAt(0).toUpperCase() : "?";
  const showVideo = isSelf && camOn;

  // Dedicated effect to attach stream to local video element
  useEffect(() => {
    if (showVideo && camStream && videoRef.current) {
      videoRef.current.srcObject = camStream;
    }
  }, [showVideo, camStream, videoRef]);

  return (
    <div className={`meet-tile ${isSpeaking ? "speaking" : ""} ${!showVideo ? "no-video" : ""}`}>
      {/* MEDIA LAYER */}
      <div className="tile-content-wrapper">
        {showVideo ? (
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            className="meet-tile-video mirrored"
          />
        ) : (
          <div className="meet-tile-avatar">
            <div className="avatar-circle">{initials}</div>
          </div>
        )}
      </div>

      {/* OVERLAY LAYER */}
      <div className="tile-overlay">
        <div className="tile-info">
          {(!isSpeaking) && <FiMicOff className="mic-off-icon" />}
          <span className="tile-name">
            {name} {isSelf && "(You)"}
          </span>
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   LIVE STAGE MAIN
   Handles layout switching (Grid vs Presentation)
   ========================================================================= */
export default function LiveStage({
  videoRef,
  camOn,
  screenOn,
  isScreenSharing = false,
  isSelf = false,
  isSpeaking = false,
  activeReactions = [],
  displayName = "You",
  camStream = null,
  participants = [],
  captions = [] // Passed from parent
}) {
  // Use last few captions for the overlay
  const activeCaption = captions.length > 0 ? captions[captions.length - 1] : null;

  /* --- 1. LAYOUT CALCULATIONS --- */

  // Filter valid participants (ensure self is included if not in list, though LiveMeeting should handle this)
  // If list is empty (fallback), mock one for self
  const safeParticipants = participants.length > 0 ? participants : [{
    id: "self-fallback",
    name: displayName,
    isSelf: true,
    isSpeaking: isSpeaking
  }];

  // Handle Overflow (Google Meet Logic)
  const MAX_TILES = 12;
  const showGrid = !isScreenSharing;

  const visibleTiles = safeParticipants.slice(0, MAX_TILES);
  const overflowCount = Math.max(0, safeParticipants.length - MAX_TILES);

  // Dynamic Grid Style
  const gridStyle = useMemo(() => {
    const count = visibleTiles.length + (overflowCount > 0 ? 1 : 0);

    // CSS Grid Template logic
    if (count === 1) return { gridTemplateColumns: "1fr", gridTemplateRows: "1fr" };
    if (count === 2) return { gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr" };
    if (count <= 4) return { gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr 1fr" };
    if (count <= 6) return { gridTemplateColumns: "repeat(3, 1fr)", gridTemplateRows: "1fr 1fr" };
    if (count <= 9) return { gridTemplateColumns: "repeat(3, 1fr)", gridTemplateRows: "repeat(3, 1fr)" };
    return { gridTemplateColumns: "repeat(4, 1fr)", gridTemplateRows: "repeat(3, 1fr)" };
  }, [visibleTiles.length, overflowCount]);

  /* --- 2. PIP LOGIC (For Presenter Mode) --- */
  const camRef = useRef(null);
  useEffect(() => {
    if (isScreenSharing && camStream && camRef.current) {
      camRef.current.srcObject = camStream;
    }
  }, [isScreenSharing, camStream]);


  /* --- 3. REACTION LOGIC --- */
  const reactionsWithPosition = useMemo(() => {
    return activeReactions.map((r) => ({
      ...r,
      left: 50 + (Math.random() * 40 - 20),
      delay: Math.random() * 0.2,
    }));
  }, [activeReactions]);


  /* --- 4. RENDER --- */
  return (
    <div className="meet-stage-container">

      {/* A. PRESENTATION VIEW (Focus One Item + Sidebar/PiP) */}
      {isScreenSharing ? (
        <div className="meet-presenting-view">
          <div className="meet-presenting-placeholder">
            <div className="presenting-icon-circle">
              <PresentToAll style={{ fontSize: 48 }} />
            </div>
            <h2>You are presenting</h2>
            <p>Your screen is visible to everyone.</p>

            {/* PiP Local Camera */}
            {camOn && camStream && (
              <div className="pip-camera-wrapper">
                <video
                  ref={camRef}
                  muted
                  playsInline
                  autoPlay
                  className="pip-video mirrored"
                />
              </div>
            )}
          </div>
        </div>
      ) : (

        /* B. GRID VIEW */
        <div className="meet-grid-layout" style={gridStyle}>
          {visibleTiles.map((p) => (
            <ParticipantTile
              key={p.id}
              participant={p}
              videoRef={p.isSelf ? videoRef : null} // Attach local video ref only to self
              camOn={p.isSelf ? camOn : false}
              camStream={p.isSelf ? camStream : null}
              isSpeaking={p.isSelf ? isSpeaking : p.isSpeaking}
            />
          ))}

          {/* OVERFLOW TILE */}
          {overflowCount > 0 && (
            <div className="meet-tile overflow-tile">
              <div className="overflow-count">+{overflowCount}</div>
              <div className="overflow-label">Others</div>
            </div>
          )}
        </div>
      )}

      {/* GLOBAL OVERLAYS (Reactions) removed captions from here */}
      <div className="reactions-layer">
        {reactionsWithPosition.map((r) => (
          <div
            key={r.id}
            className="reaction-emoji"
            style={{
              left: `${r.left}%`,
              animationDelay: `${r.delay}s`,
            }}
          >
            {r.emoji}
          </div>
        ))}
      </div>
    </div>
  );
}
