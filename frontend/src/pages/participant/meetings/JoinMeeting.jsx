import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    FiLogIn,
    FiHash,
    FiArrowRight,
    FiUserPlus,
    FiShield,
    FiClock,
    FiCheckCircle
} from "react-icons/fi";
import { apiFetch } from "../../../services/api";
import "../../moderator/dashboard/dashboard.css";
import "../../moderator/meetings/meetings.css";

const JoinMeeting = () => {
    const navigate = useNavigate();
    const [meetingCode, setMeetingCode] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [showAskingPhase, setShowAskingPhase] = useState(false);
    const [verifiedMeeting, setVerifiedMeeting] = useState(null);

    const handleVerify = async (e) => {
        if (e) e.preventDefault();
        const code = meetingCode.trim().toUpperCase();
        if (!code) return;

        setError("");
        setLoading(true);

        try {
            let meeting;
            // If code is 6 digits/chars, use the join-by-code endpoint
            if (code.length === 6) {
                meeting = await apiFetch("/participant/meetings/join-by-code", {
                    method: "POST",
                    body: { code }
                });
                // After successful join, we get meetingId and details
                setVerifiedMeeting(meeting);
                setMeetingCode(meeting.meetingId); // Set the UUID for final navigation
            } else {
                // Otherwise try direct ID verification
                meeting = await apiFetch(`/participant/meetings/${code}`);
                setVerifiedMeeting(meeting);
            }
            setShowAskingPhase(true);
        } catch (err) {
            setError(err?.message || "Invalid Meeting ID or Access Code.");
        } finally {
            setLoading(false);
        }
    };

    const handleJoinRequest = () => {
        // In a real scenario, this would notify the moderator via socket
        // For now, we simulate the "Ask to join" flow and proceed
        navigate(`/participant/live/${meetingCode}`);
    };

    return (
        <main className="create-meeting-page">
            <section className="create-meeting-shell">
                {!showAskingPhase ? (
                    <>
                        <header className="create-header">
                            <div className="header-icon">
                                <FiLogIn />
                            </div>
                            <h1>Join a Session</h1>
                            <p>Enter the 6-digit access code or the meeting ID to join the room.</p>
                        </header>

                        <div className="form-section">
                            <div className="config-card">
                                <label>
                                    Meeting ID or Code
                                    <div style={{ position: "relative" }}>
                                        <input
                                            value={meetingCode}
                                            onChange={(e) => setMeetingCode(e.target.value)}
                                            placeholder="e.g. AB1234 or-UUID"
                                            disabled={loading}
                                            style={{ paddingLeft: "3rem" }}
                                        />
                                        <FiHash style={{
                                            position: "absolute",
                                            left: "1.2rem",
                                            top: "50%",
                                            transform: "translateY(-50%)",
                                            color: "var(--accent-primary)",
                                            opacity: 0.6
                                        }} />
                                    </div>
                                </label>
                            </div>

                            {error && (
                                <div className="form-error" style={{ marginTop: "1.5rem" }}>
                                    <span>{error}</span>
                                </div>
                            )}

                            <button
                                className="primary-action"
                                onClick={handleVerify}
                                disabled={loading || !meetingCode.trim()}
                            >
                                {loading ? "Verifying..." : "Continue"}
                                <FiArrowRight />
                            </button>
                        </div>

                        <div className="insight-visibility-note" style={{ justifyContent: "center", marginTop: "2rem" }}>
                            <FiShield />
                            <span>Your attendance and transcript contributions are secured and private.</span>
                        </div>
                    </>
                ) : (
                    <div className="ask-to-join-ui" style={{ textAlign: "center", animation: "slideUp 0.5s ease" }}>
                        <header className="create-header">
                            <div className="header-icon" style={{ background: "rgba(59, 130, 246, 0.1)", color: "#3b82f6", borderColor: "rgba(59, 130, 246, 0.2)" }}>
                                <FiUserPlus />
                            </div>
                            <h1>Ready to join?</h1>
                            <div className="meeting-preview-info" style={{
                                background: "rgba(255,255,255,0.03)",
                                border: "1px solid var(--border-soft)",
                                borderRadius: "16px",
                                padding: "1.5rem",
                                margin: "2rem 0",
                                textAlign: "left"
                            }}>
                                <h3 style={{ marginBottom: "0.5rem", color: "#fff" }}>{verifiedMeeting?.title}</h3>
                                <div style={{ display: "flex", gap: "1rem", color: "var(--text-muted)", fontSize: "0.85rem" }}>
                                    <span style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}><FiClock /> 10:00 AM</span>
                                    <span style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}><FiCheckCircle /> Verified Session</span>
                                </div>
                            </div>
                            <p>You'll join the meeting once the moderator admits you.</p>
                        </header>

                        <button
                            className="primary-action"
                            onClick={handleJoinRequest}
                            style={{ background: "#3b82f6", color: "#fff" }}
                        >
                            Ask to Join
                            <FiArrowRight />
                        </button>

                        <button
                            style={{
                                background: "transparent",
                                border: "none",
                                color: "var(--text-faint)",
                                marginTop: "1.5rem",
                                cursor: "pointer",
                                fontSize: "0.9rem"
                            }}
                            onClick={() => setShowAskingPhase(false)}
                        >
                            Back to ID entry
                        </button>
                    </div>
                )}
            </section>
        </main>
    );
};

export default JoinMeeting;
