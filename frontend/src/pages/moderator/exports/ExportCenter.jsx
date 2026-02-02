import { useEffect, useState, useRef, useCallback } from "react";
import {
  FileText,
  FileSpreadsheet,
  Presentation,
  Download,
  AlertTriangle,
} from "lucide-react";

import { apiFetch, apiDownload } from "../../../services/api";
import { useAuth } from "../../../hooks/useAuth";
import "./exports.css";

const ExportCenter = () => {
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
        const rolePath = user?.role === "participant" ? "/participant" : "/moderator";
        const data = await apiFetch(
          `${rolePath}/meetings?status=ended&insights=ready`
        );

        if (!mountedRef.current) return;
        setMeetings(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to load exportable meetings", err);

        if (
          err?.message?.includes("Unauthorized") ||
          err?.message?.includes("Forbidden")
        ) {
          window.location.replace("/login");
          return;
        }
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    };

    loadMeetings();

    return () => {
      mountedRef.current = false;
    };
  }, [user]);

  /* =====================
     EXPORT (HARDENED)
  ===================== */

  const handleExport = useCallback(
    async (type) => {
      if (!selectedMeeting) return;
      if (exportingRef.current) return;

      exportingRef.current = true;

      try {
        setExporting(type);
        const rolePath = user?.role === "participant" ? "/participant" : "/moderator";

        await apiDownload(
          `${rolePath}/meetings/${selectedMeeting.id}/export/${type}`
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
     JSX
  ===================== */

  return (
    <div className="export-center">
      <header className="export-header">
        <h1>Export Insights</h1>
        <p>
          Download AI-generated insights from completed meetings.
        </p>
      </header>

      {/* =====================
         MEETING SELECT
      ===================== */}
      <div className="export-meetings">
        <h3>Select Meeting</h3>

        {loading ? (
          <p className="export-loading">
            Loading meetings…
          </p>
        ) : meetings.length === 0 ? (
          <div className="export-empty">
            <AlertTriangle size={18} />
            <p>
              No meetings with generated insights are
              available for export.
            </p>
          </div>
        ) : (
          <div className="meeting-select-list">
            {meetings.map((meeting) => {
              const active =
                selectedMeeting?.id === meeting.id;

              return (
                <button
                  key={meeting.id}
                  className={`meeting-select ${active ? "active" : ""
                    }`}
                  aria-pressed={active}
                  aria-disabled={!!exporting}
                  disabled={!!exporting}
                  onClick={() =>
                    !exporting && setSelectedMeeting(meeting)
                  }
                >
                  <strong>{meeting.title}</strong>
                  <span>
                    Ended •{" "}
                    {meeting.endedAt
                      ? new Date(
                        meeting.endedAt
                      ).toLocaleDateString()
                      : "—"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* =====================
         EXPORT OPTIONS
      ===================== */}
      <div className="export-options">
        <h3>Export Format</h3>

        <div className="export-cards">
          <button
            disabled={!selectedMeeting || !!exporting}
            aria-disabled={!selectedMeeting || !!exporting}
            onClick={() => handleExport("pdf")}
          >
            <FileText size={18} />
            PDF
            <span>Executive summary</span>
          </button>

          <button
            disabled={!selectedMeeting || !!exporting}
            aria-disabled={!selectedMeeting || !!exporting}
            onClick={() => handleExport("word")}
          >
            <FileSpreadsheet size={18} />
            Word
            <span>Detailed notes</span>
          </button>

          <button
            disabled={!selectedMeeting || !!exporting}
            aria-disabled={!selectedMeeting || !!exporting}
            onClick={() => handleExport("ppt")}
          >
            <Presentation size={18} />
            PPT
            <span>Meeting highlights</span>
          </button>
        </div>

        {exporting && (
          <div
            className="export-status"
            aria-live="polite"
          >
            <Download size={14} />
            Preparing{" "}
            {exporting.toUpperCase()} export…
          </div>
        )}
      </div>
    </div>
  );
};

export default ExportCenter;
