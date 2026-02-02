import { useEffect, useState, useRef, useCallback } from "react";
import {
  FileText,
  FileSpreadsheet,
  Presentation,
  Download,
  AlertTriangle,
  Clock
} from "lucide-react";

import { apiFetch, apiDownload } from "../../../services/api";
import { useAuth } from "../../../hooks/useAuth";
import "./participant-exports.css";

const ParticipantExports = () => {
  const mountedRef = useRef(true);
  const exportingRef = useRef(false);
  const { user } = useAuth();

  const [meetings, setMeetings] = useState([]);
  const [selectedMeeting, setSelectedMeeting] = useState(null);
  const [exporting, setExporting] = useState(null); // "pdf" | "word" | "ppt" | null
  const [loading, setLoading] = useState(true);

  /* =====================
     LOAD EXPORTABLE MEETINGS
  ===================== */

  useEffect(() => {
    mountedRef.current = true;

    const loadMeetings = async () => {
      try {
        // Enforce participant endpoint
        const data = await apiFetch("/participant/meetings?status=ended&insights=ready");

        if (!mountedRef.current) return;
        setMeetings(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to load exportable meetings", err);
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    };

    loadMeetings();

    return () => {
      mountedRef.current = false;
    };
  }, []);

  /* =====================
     EXPORT ACTION
  ===================== */

  const handleExport = useCallback(
    async (type) => {
      if (!selectedMeeting) return;
      if (exportingRef.current) return;

      exportingRef.current = true;

      try {
        setExporting(type);
        await apiDownload(
          `/participant/meetings/${selectedMeeting.id}/export/${type}`
        );
      } catch (err) {
        console.error(err);
        alert("Export failed. Please try again.");
      } finally {
        exportingRef.current = false;
        if (mountedRef.current) setExporting(null);
      }
    },
    [selectedMeeting]
  );

  /* =====================
     RENDER
  ===================== */

  return (
    <div className="participant-exports-page">
      <div className="p-exports-container">

        <header className="p-exports-header">
          <h1>Export Center</h1>
          <p>
            Download summaries and reports from your attended sessions.
          </p>
        </header>

        {/* STEP 1: SELECT MEETING */}
        <div className="p-section">
          <h3 className="p-export-title">1. Select a Session</h3>

          {loading ? (
            <div className="p-empty-state">Loading your history...</div>
          ) : meetings.length === 0 ? (
            <div className="p-empty-state">
              <AlertTriangle size={24} style={{ marginBottom: "0.5rem" }} />
              <p>You haven't attended any meetings with insights yet.</p>
            </div>
          ) : (
            <div className="p-meeting-select-grid">
              {meetings.map((meeting) => {
                const isActive = selectedMeeting?.id === meeting.id;
                const date = new Date(meeting.createdAt || meeting.created_at);

                return (
                  <button
                    key={meeting.id}
                    className={`p-meeting-card ${isActive ? "active" : ""}`}
                    onClick={() => !exporting && setSelectedMeeting(meeting)}
                    disabled={!!exporting}
                  >
                    <h3>{meeting.title}</h3>
                    <span>
                      <Clock size={12} style={{ display: "inline", marginRight: "4px" }} />
                      {date.toLocaleDateString()} • {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* STEP 2: CHOOSE FORMAT */}
        <div className="p-export-options">
          <h3 className="p-export-title">2. Choose Format</h3>

          <div className="p-export-cards">
            <button
              className="p-format-btn"
              disabled={!selectedMeeting || !!exporting}
              onClick={() => handleExport("pdf")}
            >
              <FileText />
              <span>PDF Report</span>
            </button>

            <button
              className="p-format-btn"
              disabled={!selectedMeeting || !!exporting}
              onClick={() => handleExport("word")}
            >
              <FileSpreadsheet />
              <span>Word Doc</span>
            </button>

            <button
              className="p-format-btn"
              disabled={!selectedMeeting || !!exporting}
              onClick={() => handleExport("ppt")}
            >
              <Presentation />
              <span>PowerPoint</span>
            </button>
          </div>

          {exporting && (
            <div className="p-status-message">
              <Download size={18} />
              Preparing your {exporting.toUpperCase()} download...
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default ParticipantExports;
