import { useEffect, useState, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Calendar,
  ChevronRight,
  Clock,
  Layout,
  Filter,
} from "lucide-react";

import { useAuth } from "../../../hooks/useAuth";
import { apiFetch } from "../../../services/api";
import "./participant-history.css";

const REFRESH_INTERVAL = 30_000;

export default function ParticipantHistory() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [meetings, setMeetings] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const mountedRef = useRef(false);
  const intervalRef = useRef(null);
  const fetchingRef = useRef(false);

  /* =====================
     LOAD ENDED MEETINGS
  ===================== */

  const loadMeetings = async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;

    try {
      // Force participant endpoint
      const data = await apiFetch("/participant/meetings?status=ended");
      if (!mountedRef.current) return;
      setMeetings(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load meeting history", err);
    } finally {
      fetchingRef.current = false;
      if (mountedRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    loadMeetings();

    intervalRef.current = setInterval(loadMeetings, REFRESH_INTERVAL);

    const handleVisibility = () => {
      if (document.hidden) {
        clearInterval(intervalRef.current);
      } else {
        intervalRef.current = setInterval(loadMeetings, REFRESH_INTERVAL);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      mountedRef.current = false;
      if (intervalRef.current) clearInterval(intervalRef.current);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  /* =====================
     SEARCH
  ===================== */

  const filteredMeetings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return meetings;
    return meetings.filter((m) =>
      m.title?.toLowerCase().includes(q)
    );
  }, [meetings, query]);

  /* =====================
     LOADING STATE
  ===================== */

  if (loading) {
    return (
      <div className="participant-history-page">
        <div className="p-history-skeleton">
          <div className="skeleton-header" />
          {[1, 2, 3].map(i => (
            <div key={i} className="skeleton-card" />
          ))}
        </div>
      </div>
    );
  }

  /* =====================
     RENDER
  ===================== */

  return (
    <div className="participant-history-page">
      <div className="participant-history-container">
        {/* TOP HEADER */}
        <header className="history-top-bar">
          <div className="header-info">
            <h1 className="header-title">Your Meeting History</h1>
            <p className="header-subtitle">Access summaries and AI-generated insights from sessions you've joined.</p>
          </div>

          <div className="header-controls">
            <div className="p-search-wrapper">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                placeholder="Search history..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
        </header>

        {/* STATS OVERVIEW */}
        <div className="history-stats">
          <div className="stat-card">
            <span className="stat-label">Attended Sessions</span>
            <span className="stat-value p-stat-value">{meetings.length}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Last Activity</span>
            <span className="stat-value p-stat-value">
              {meetings[0] ? new Date(meetings[0].createdAt || meetings[0].created_at).toLocaleDateString() : 'None'}
            </span>
          </div>
        </div>

        {/* LIST AREA */}
        <section className="history-list-area">
          {filteredMeetings.length === 0 ? (
            <div className="empty-state-v2">
              <div className="empty-icon-circle">
                <Layout size={32} />
              </div>
              <h3>No Record Found</h3>
              <p>You haven't attended any past meetings yet.</p>
            </div>
          ) : (
            <div className="session-grid">
              {filteredMeetings.map((meeting) => {
                const date = new Date(meeting.createdAt || meeting.created_at);

                return (
                  <div key={meeting.id} className="session-card p-session-card">
                    <div className="card-top">
                      <div className="session-icon">
                        <Clock size={20} />
                      </div>
                      <div className="session-main">
                        <h3 className="session-title">{meeting.title}</h3>
                        <div className="session-meta">
                          <Calendar size={13} />
                          <span>{date.toLocaleDateString()}</span>
                          <span className="dot">•</span>
                          <span>{date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                      <div className="session-status">
                        <span className="status-badge ended">Completed</span>
                      </div>
                    </div>

                    <div className="card-bottom">
                      <button
                        className="p-action-btn primary"
                        style={{ width: "100%", justifyContent: "center" }}
                        onClick={() => navigate(`/participant/insights?meeting=${meeting.id}`)}
                      >
                        View Insights <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
