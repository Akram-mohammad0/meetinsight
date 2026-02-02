import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";

import { useAuth } from "../../../../hooks/useAuth";
import { apiFetch } from "../../../../services/api";

import LiveTopBar from "./LiveTopBar";
import LiveStage from "./LiveStage";
import LiveControls from "./LiveControls";
import LiveSidebar from "./LiveSidebar";

import useLiveMedia from "./useLiveMedia";
import useMeetingTimer from "./useMeetingTimer";
import useLiveSocket from "../../../../hooks/useLiveSocket";
import useTranscriptBuffer from "../../../../hooks/useTranscriptBuffer";
import useAudioStreamer from "../../../../hooks/useAudioStreamer";

import "./live-meeting.css";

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
  const endingRef = useRef(false); // 🔒 END LOCK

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
  const [pendingRequests, setPendingRequests] = useState([]);
  const [liveMetrics, setLiveMetrics] = useState({
    participation: {},
    sentimentBreakdown: {},
    keywords: [],
    dominance: "—",
    sentiment: "neutral"
  });

  const [moderatorSettings, setModeratorSettings] = useState({
    waitingRoom: true,
    lockMeeting: false,
    revealIdentities: false,
  });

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

    const endpoint =
      user.role === "moderator"
        ? `/moderator/meetings/${meetingId}`
        : `/meetings/${meetingId}`;

    apiFetch(endpoint)
      .then((meeting) => {
        if (cancelled) return;

        if (meeting.status !== "live" && user.role !== "moderator") {
          throw new Error("Not live");
        }

        setMeetingTitle(meeting.title || "Live Meeting");

        // Timer Fix: Start from 0 exactly when moderator joins
        if (!meeting.started_at && user.role === "moderator") {
          apiFetch(`/moderator/meetings/${meetingId}/start`, { method: "PATCH" })
            .catch(console.error);
          setStartedAt(Date.now());
        } else {
          setStartedAt(meeting.started_at || Date.now());
        }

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
      .catch(() => {
        navigate(user.role === "participant" ? "/participant" : "/moderator");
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
  }, [validated, startedAt]); // removed timer from deps for stability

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

  /* ================= REFS FOR CIRCULAR DEPS ================= */

  const socketSendRef = useRef(null);

  /* ================= TRANSCRIPT BUFFER ================= */

  const transcriptBuffer = useTranscriptBuffer({
    sendFn: (text) => {
      if (socketSendRef.current) {
        socketSendRef.current(text);
      }
    },
  });

  /* ================= SOCKET ================= */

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

      // Highlight speaker in participant list
      setParticipants((prev) =>
        prev.map((p) => {
          if (p.name === speaker) {
            return { ...p, isSpeaking: true, lastSpoke: Date.now() };
          }
          return p;
        })
      );

      // Auto-clear highlight after 3s
      setTimeout(() => {
        setParticipants((prev) =>
          prev.map((p) => {
            if (p.name === speaker && Date.now() - (p.lastSpoke || 0) >= 3000) {
              return { ...p, isSpeaking: false };
            }
            return p;
          })
        );
      }, 3000);
    },

    onChat: ({ sender, message }) => {
      if (!message) return;
      setChatMessages((prev) => [
        ...prev,
        { sender, message, ts: Date.now(), self: false },
      ]);

      // Google Meet style notification
      if (activePanel !== "chat") {
        addNotification(`${sender}: ${message.substring(0, 40)}${message.length > 40 ? '...' : ''}`, "chat");
      }
    },

    onInsights: (data) => {
      setLiveMetrics(data);
    },

    onReaction: ({ reaction }) => {
      handleReaction(reaction);
    },

    onMeetingState: ({ title }) => {
      if (title) setMeetingTitle(title);
    },

    onHandRaise: ({ name }) => {
      addNotification(`${name} raised their hand!`, "hand");
    },

    onParticipantRequest: ({ userId, name }) => {
      // Avoid duplicates
      setPendingRequests(prev => {
        if (prev.some(r => r.userId === userId)) return prev;
        return [...prev, { userId, name }];
      });
      addNotification(`${name} is asking to join`, "security");
    },

    onParticipantJoined: ({ userId, name }) => {
      setParticipants((prev) => {
        if (prev.some((p) => p.id === userId)) return prev;
        return [
          ...prev,
          { id: userId, name: name || "Anonymous", joinedAt: Date.now() },
        ];
      });
    },

    onParticipantLeft: ({ userId }) => {
      setParticipants((prev) => prev.filter((p) => p.id !== userId));
    },

    onMeetingEnded: () => {
      if (endingRef.current) return;
      endingRef.current = true;

      transcriptBuffer.flush();
      setMeetingActive(false);

      media.cleanup();
      timer.stop();

      navigate(
        `${user.role === "participant" ? "/participant" : "/moderator"}/insights?meeting=${meetingId}`
      );
    },
  });

  // Sync socket sender ref
  useEffect(() => {
    socketSendRef.current = socket?.sendTranscript;
  }, [socket?.sendTranscript]);

  /* ================= WHISPER AUDIO STREAM ================= */

  useAudioStreamer({
    enabled: validated && media.micOn && meetingActive,
    audioStream: media.audioStream,
    onAudioChunk: socket.sendAudioChunk,
  });

  /* ================= SPEAKER HIGHLIGHT SYNC (LOCAL) ================= */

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

  const endMeeting = async (endForAll = null) => {
    if (endingRef.current) return;

    // Default behavior if not explicitly passed:
    // Moderators end for all, participants just leave.
    const shouldEndForAll = endForAll !== null ? endForAll : (user.role === "moderator");

    endingRef.current = true;

    try {
      transcriptBuffer.flush();
      setMeetingActive(false);

      if (shouldEndForAll && user.role === "moderator") {
        await apiFetch(`/moderator/meetings/${meetingId}/end`, {
          method: "PATCH",
        });
      }
    } catch (err) {
      console.error("Error ending meeting:", err);
    } finally {
      media.cleanup();
      timer.stop();
      navigate(
        `${user.role === "participant" ? "/participant" : "/moderator"}/insights?meeting=${meetingId}`
      );
    }
  };

  const updateTitle = async (newTitle) => {
    if (!newTitle?.trim() || user.role !== "moderator") return;
    try {
      const response = await apiFetch(`/moderator/meetings/${meetingId}`, {
        method: "PATCH",
        body: { title: newTitle.trim() },
      });
      setMeetingTitle(response.title);
      addNotification("Meeting title updated", "success");
      // Sync with others via socket
      socket.sendUpdateMeeting({ title: response.title });
    } catch (err) {
      console.error("Failed to update title:", err);
      addNotification("Failed to update title", "error");
    }
  };

  const handleUpdateModSetting = (key, value) => {
    if (user.role !== "moderator") return;
    setModeratorSettings((prev) => ({ ...prev, [key]: value }));
    addNotification(`Security: ${key} is now ${value ? 'On' : 'Off'}`, "info");
    // Broadcast to others
    socket.sendUpdateMeeting?.({ moderatorSettings: { [key]: value } });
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
        isModerator={user.role === "moderator"}
      />

      <div className="meet-main">
        {/* NOTIFICATIONS LAYER */}
        <div className="meet-notifications">
          {notifications.map((n) => (
            <div key={n.id} className={`meet-notif notif-${n.type}`}>
              {n.message}
            </div>
          ))}
        </div>

        {/* ADMISSIONS TOAST LAYER */}
        {pendingRequests.length > 0 && (
          <div className="meet-admissions-overlay">
            {pendingRequests.map((req) => (
              <div key={req.userId} className="admission-toast">
                <div className="toast-content">
                  <div className="user-info">
                    <span className="user-name">{req.name}</span>
                    <span className="user-action">wants to join this call</span>
                  </div>
                  <div className="toast-actions">
                    <button
                      className="btn-toast-reject"
                      onClick={() => {
                        socket.sendReject(req.userId);
                        setPendingRequests(prev => prev.filter(r => r.userId !== req.userId));
                      }}
                    >
                      Reject
                    </button>
                    <button
                      className="btn-toast-admit"
                      onClick={() => {
                        socket.sendAdmit(req.userId);
                        setPendingRequests(prev => prev.filter(r => r.userId !== req.userId));
                      }}
                    >
                      Admit
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="meet-stage-wrapper">
          <LiveStage
            videoRef={videoRef}
            camOn={media.camOn}
            screenOn={media.screenOn}
            isScreenSharing={media.screenOn}
            isSelf={true}
            isSpeaking={media.isSpeaking}
            activeReactions={activeReactions}
            displayName={user.name || "Anonymous"}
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
            isModerator={user.role === "moderator"}
            onToggleMic={media.toggleMic}
            onToggleCamera={media.toggleCamera}
            onToggleScreen={media.toggleScreen}
            onToggleCaptions={() =>
              setActivePanel(activePanel === "captions" ? null : "captions")
            }
            onTogglePeople={() =>
              setActivePanel(activePanel === "people" ? null : "people")
            }
            onToggleChat={() =>
              setActivePanel(activePanel === "chat" ? null : "chat")
            }
            onToggleModControls={() =>
              setActivePanel(activePanel === "mod_controls" ? null : "mod_controls")
            }
            onToggleFullscreen={toggleFullscreen}
            onReact={(id) => {
              handleReaction(id);
              socket.sendReaction?.(id);
            }}
            onRaiseHand={socket.sendHandRaise}
            onUpdateTitle={updateTitle}
            onEndMeeting={endMeeting}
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
          isModerator={user.role === "moderator"}
          modSettings={moderatorSettings}
          onUpdateModSetting={handleUpdateModSetting}
        />
      </div>
    </div>
  );
}