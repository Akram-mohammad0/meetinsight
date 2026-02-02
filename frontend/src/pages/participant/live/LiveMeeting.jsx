import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";

import { useAuth } from "../../../hooks/useAuth";
import { apiFetch } from "../../../services/api";

import LiveTopBar from "./LiveTopBar";
import LiveStage from "./LiveStage";
import LiveControls from "./LiveControls";
import LiveSidebar from "./LiveSidebar";

import useLiveMedia from "./useLiveMedia";
import useMeetingTimer from "./useMeetingTimer";
import useLiveSocket from "../../../hooks/useLiveSocket";
import useTranscriptBuffer from "../../../hooks/useTranscriptBuffer";
import useAudioStreamer from "../../../hooks/useAudioStreamer";

import "./participant-live.css";

/* ================= CONSTANTS ================= */

const REACTION_MAP = {
  like: "👍",
  clap: "👏",
  love: "❤️",
  laugh: "😂",
  wow: "😮",
  sad: "😢",
  celebrate: "✨",
};

/* ================= COMPONENT ================= */

export default function LiveMeeting() {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  /* ================= REFS ================= */

  const meetingRef = useRef(null);
  const videoRef = useRef(null);
  const controlsTimeoutRef = useRef(null);
  const endingRef = useRef(false);

  /* ================= STATE ================= */

  const [validated, setValidated] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState("Live Meeting");
  const [startedAt, setStartedAt] = useState(null);
  const [meetingActive, setMeetingActive] = useState(true);

  const [activePanel, setActivePanel] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const [captions, setCaptions] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [activeReactions, setActiveReactions] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [admissionStatus, setAdmissionStatus] = useState("idle"); // idle | waiting | admitted | rejected

  /* ================= HOOKS ================= */

  const media = useLiveMedia(videoRef);
  const timer = useMeetingTimer();

  /* ================= VALIDATION ================= */

  useEffect(() => {
    if (!meetingId || loading) return;

    if (!user) {
      navigate("/login");
      return;
    }

    let cancelled = false;

    // PARTICIPANT SPECIFIC ENDPOINT
    const endpoint = `/participant/meetings/${meetingId}`;

    apiFetch(endpoint)
      .then((meeting) => {
        if (cancelled) return;

        if (meeting.status !== "live" && meeting.status !== "upcoming") {
          // If it's ended, we usually redirect to insights, but let's check.
          if (meeting.status === "ended") {
            navigate(`/participant/insights?meeting=${meetingId}`);
            return;
          }
        }

        setMeetingTitle(meeting.title || "Live Meeting");
        setStartedAt(meeting.started_at || Date.now());
        setValidated(true);

        setParticipants([
          {
            id: user.id,
            name: user.name || "Anonymous",
            isSelf: true,
            isModerator: user.role === "moderator",
            joinedAt: Date.now(),
          },
        ]);
      })
      .catch((err) => {
        console.error("Meeting validation failed:", err);
        navigate("/participant");
      });

    return () => {
      cancelled = true;
      media.cleanup();
      timer.stop();
    };
  }, [meetingId, user, loading, navigate]);

  /* ================= NOTIFICATIONS ================= */

  const addNotification = useCallback((message, type = "info") => {
    const id = Date.now();
    setNotifications((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 4000);
  }, []);

  const handleReaction = useCallback((reactionId) => {
    const emoji = REACTION_MAP[reactionId];
    if (!emoji) return;

    const id = Date.now() + Math.random();
    setActiveReactions((prev) => [...prev, { id, emoji }]);

    setTimeout(() => {
      setActiveReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2500);
  }, []);

  /* ================= TIMER ================= */

  useEffect(() => {
    if (validated && startedAt && !timer.running) {
      timer.startFrom(startedAt);
    }
  }, [validated, startedAt]);

  /* ================= UI ACTIVITY ================= */

  const handleActivity = useCallback(() => {
    setControlsVisible(true);

    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }

    controlsTimeoutRef.current = setTimeout(() => {
      if (!activePanel) setControlsVisible(false);
    }, 5000);
  }, [activePanel]);

  useEffect(() => {
    window.addEventListener("mousemove", handleActivity);
    return () => {
      window.removeEventListener("mousemove", handleActivity);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, [handleActivity]);

  /* ================= SOCKET ================= */

  const socketSendRef = useRef(null);

  const transcriptBuffer = useTranscriptBuffer({
    sendFn: (text) => {
      if (socketSendRef.current) {
        socketSendRef.current(text);
      }
    },
  });

  const socket = useLiveSocket({
    enabled: validated,
    meetingId,
    user,

    onCaption: ({ speaker, text }) => {
      if (!text) return;
      const isSelf = speaker === (user?.name || "You");
      setCaptions((prev) =>
        [...prev, { speaker, text, ts: Date.now(), self: isSelf }].slice(-100)
      );

      // Update speaking status
      setParticipants(prev => prev.map(p => {
        if (p.name === speaker) return { ...p, isSpeaking: true, lastSpoke: Date.now() };
        return p;
      }));

      setTimeout(() => {
        setParticipants(prev => prev.map(p => {
          if (p.name === speaker && Date.now() - (p.lastSpoke || 0) > 3000) return { ...p, isSpeaking: false };
          return p;
        }));
      }, 3000);
    },

    onChat: ({ sender, message }) => {
      if (!message) return;
      setChatMessages((prev) => [
        ...prev,
        { sender, message, ts: Date.now(), self: false },
      ]);
      if (activePanel !== "chat") {
        addNotification(`${sender}: ${message.substring(0, 30)}...`, "chat");
      }
    },

    onReaction: ({ reaction }) => handleReaction(reaction),

    onMeetingState: ({ title }) => {
      if (title) setMeetingTitle(title);
    },

    onParticipantJoined: ({ userId, name }) => {
      setParticipants((prev) => {
        if (prev.some((p) => p.id === userId)) return prev;
        addNotification(`${name || "Someone"} joined`, "info");
        return [...prev, { id: userId, name: name || "Anonymous", joinedAt: Date.now() }];
      });
    },

    onParticipantLeft: ({ userId }) => {
      setParticipants((prev) => prev.filter((p) => p.id !== userId));
    },

    onWaitingForAdmission: () => {
      setAdmissionStatus("waiting");
    },

    onAdmitted: () => {
      setAdmissionStatus("admitted");
      socket.rejoinMeeting(); // Internal call to finalize join
    },

    onRejected: () => {
      setAdmissionStatus("rejected");
    },

    onMeetingEnded: () => {
      if (endingRef.current) return;
      endingRef.current = true;
      transcriptBuffer.flush();
      setMeetingActive(false);
      media.cleanup();
      timer.stop();
      navigate(`/participant/insights?meeting=${meetingId}`);
    },
  });

  useEffect(() => {
    socketSendRef.current = socket?.sendTranscript;
  }, [socket?.sendTranscript]);

  useAudioStreamer({
    enabled: validated && media.micOn && meetingActive,
    audioStream: media.audioStream,
    onAudioChunk: socket.sendAudioChunk,
  });

  /* ================= LOCAL PREVIEW SYNC ================= */

  useEffect(() => {
    setParticipants((prev) =>
      prev.map((p) => {
        if (p.isSelf) {
          return { ...p, isSpeaking: media.isSpeaking };
        }
        return p;
      })
    );
  }, [media.isSpeaking]);

  /* ================= ACTIONS ================= */

  const leaveMeeting = () => {
    endingRef.current = true;
    transcriptBuffer.flush();
    media.cleanup();
    timer.stop();
    navigate("/participant");
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && meetingRef.current) {
        await meetingRef.current.requestFullscreen();
        setIsFullscreen(true);
        setActivePanel(null);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch { }
  };

  /* ================= RENDER ================= */

  if (!validated) return null;

  if (admissionStatus === "waiting") {
    return (
      <div className="meet-root waiting-room">
        <div className="waiting-placeholder">
          <div className="loading-spinner" />
          <h2>Waiting to be admitted...</h2>
          <p>The moderator will let you in shortly.</p>
          <button className="btn-leave-only" onClick={() => navigate("/participant")}>
            Leave
          </button>
        </div>
      </div>
    );
  }

  if (admissionStatus === "rejected") {
    return (
      <div className="meet-root rejected-screen">
        <div className="waiting-placeholder">
          <div className="error-icon" style={{ color: "var(--live-color-danger)" }}>⚠️</div>
          <h2>Join request denied</h2>
          <p>The moderator has declined your request to join this meeting.</p>
          <button className="btn-end-all" style={{ padding: '12px 24px' }} onClick={() => navigate("/participant")}>
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={meetingRef}
      className={`meet-root ${isFullscreen ? "fullscreen" : ""}`}
      onMouseMove={handleActivity}
    >
      <LiveTopBar
        title={meetingTitle}
        time={timer.time}
        isTranscribing={media.micOn}
        isModerator={false} // Force Participant View
      />

      <div className="meet-main">
        <div className="meet-notifications">
          {notifications.map((n) => (
            <div key={n.id} className={`meet-notif notif-${n.type}`}>
              {n.message}
            </div>
          ))}
        </div>

        <div className="meet-stage-wrapper">
          <LiveStage
            videoRef={videoRef}
            camOn={media.camOn}
            screenOn={media.screenOn}
            isScreenSharing={media.screenOn}
            isSelf={true}
            isSpeaking={media.isSpeaking}
            activeReactions={activeReactions}
            displayName={user?.name || "Anonymous"}
            camStream={media.camStream}
            participants={participants}
            captions={captions}
          />

          <LiveControls
            micOn={media.micOn}
            camOn={media.camOn}
            screenOn={media.screenOn}
            activePanel={activePanel}
            isFullscreen={isFullscreen}
            controlsVisible={controlsVisible}
            meetingTitle={meetingTitle}
            meetingId={meetingId}
            isModerator={false} // Force Participant
            onToggleMic={media.toggleMic}
            onToggleCamera={media.toggleCamera}
            onToggleScreen={media.toggleScreen}
            onToggleCaptions={() => setActivePanel(activePanel === "captions" ? null : "captions")}
            onTogglePeople={() => setActivePanel(activePanel === "people" ? null : "people")}
            onToggleChat={() => setActivePanel(activePanel === "chat" ? null : "chat")}
            onToggleFullscreen={toggleFullscreen}
            onReact={(id) => {
              handleReaction(id);
              socket.sendReaction?.(id);
            }}
            onRaiseHand={socket.sendHandRaise}
            onUpdateTitle={() => { }} // Disabled for participant
            onEndMeeting={leaveMeeting} // Participant leaves, doesn't end
          />
        </div>

        <LiveSidebar
          activePanel={activePanel}
          onClose={() => setActivePanel(null)}
          participants={participants}
          captions={captions}
          chatMessages={chatMessages}
          onSendChat={(msg) => {
            socket.sendChat?.(msg);
            setChatMessages((prev) => [
              ...prev,
              { sender: "You", message: msg, ts: Date.now(), self: true },
            ]);
          }}
        />
      </div>
    </div>
  );
}
