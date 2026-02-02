import { useSearchParams, useNavigate } from "react-router-dom";
import { useEffect, useState, useRef, useCallback } from "react";
import { FiDownload, FiFileText, FiCheckSquare, FiAlertTriangle, FiFlag } from "react-icons/fi";

import { apiFetch, apiDownload } from "../../../services/api";
import { useAuth } from "../../../hooks/useAuth";
import "./participant-insights.css";

const POLL_INTERVAL = 10_000;

const ParticipantInsights = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const meetingId = params.get("meeting");

  const [data, setData] = useState(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(null);

  const pollRef = useRef(null);
  const cancelledRef = useRef(false);
  const inFlightRef = useRef(false);

  /* =====================
     FETCH INSIGHTS
  ===================== */

  const loadInsights = useCallback(async () => {
    if (inFlightRef.current || cancelledRef.current) return;
    inFlightRef.current = true;

    try {
      if (status === "idle") setStatus("loading");

      // Always force participant path here
      const res = await apiFetch(`/participant/meetings/${meetingId}/insights`);

      if (cancelledRef.current) return;
      setError("");

      if (res.status === "processing") {
        setStatus("processing");
        pollRef.current = setTimeout(loadInsights, POLL_INTERVAL);
        return;
      }

      setData(res);
      setStatus("ready");
    } catch (err) {
      if (cancelledRef.current) return;

      if (err?.message?.includes("Unauthorized") || err?.message?.includes("Forbidden")) {
        // Redundant check, but safe
        navigate("/login", { replace: true });
        return;
      }

      setError(err?.message || "Insights not available.");
      setStatus("error");
    } finally {
      inFlightRef.current = false;
    }
  }, [meetingId, navigate, status]);

  useEffect(() => {
    if (!meetingId) return;

    cancelledRef.current = false;
    loadInsights();

    return () => {
      cancelledRef.current = true;
      clearTimeout(pollRef.current);
    };
  }, [meetingId, loadInsights]);

  /* =====================
     EXPORT
  ===================== */

  const exportFile = async (type) => {
    if (status !== "ready" || exporting) return;

    try {
      setExporting(type);
      await apiDownload(`/participant/meetings/${meetingId}/export/${type}`);
    } catch {
      alert("Export failed. Please try again.");
    } finally {
      setExporting(null);
    }
  };

  /* =====================
     RENDER
  ===================== */

  const Wrapper = ({ children }) => (
    <div className="participant-insights-page">
      <div className="p-insights-box">{children}</div>
    </div>
  );

  if (!meetingId) {
    return <Wrapper><p className="p-empty-text">No meeting selected.</p></Wrapper>;
  }

  if (status === "loading") {
    return <Wrapper><p className="p-empty-text">Loading insights...</p></Wrapper>;
  }

  if (status === "processing") {
    return (
      <Wrapper>
        <p className="p-empty-text">
          AI is analyzing the conversation.<br />This may take a moment...
        </p>
      </Wrapper>
    );
  }

  if (status === "error") {
    return <Wrapper><p className="p-empty-text">{error}</p></Wrapper>;
  }

  if (!data) {
    return <Wrapper><p className="p-empty-text">No insights found.</p></Wrapper>;
  }

  return (
    <div className="participant-insights-page">
      <div className="p-insights-box">

        {/* HEADER */}
        <header className="p-insights-header">
          <h1>Meeting Insights</h1>
          <p className="sub">AI-driven analysis of your session</p>
        </header>

        {/* CONTROLS */}
        <div className="p-action-row">
          <button
            className="p-export-btn"
            onClick={() => exportFile("pdf")}
            disabled={!!exporting}
          >
            <FiDownload /> {exporting === "pdf" ? "Exporting..." : "PDF Report"}
          </button>
          <button
            className="p-export-btn"
            onClick={() => exportFile("word")}
            disabled={!!exporting}
          >
            <FiFileText /> {exporting === "word" ? "Exporting..." : "Word Doc"}
          </button>
        </div>

        {/* SUMMARY */}
        {data.summary && (
          <section className="p-insight-section">
            <h2><FiFlag /> Executive Summary</h2>
            <p>{data.summary}</p>
          </section>
        )}

        {/* ACTION ITEMS */}
        {data.actionItems?.length > 0 && (
          <section className="p-insight-section">
            <h2><FiCheckSquare /> Action Items</h2>
            <ul>
              {data.actionItems.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        {/* DECISIONS */}
        {data.decisions?.length > 0 && (
          <section className="p-insight-section">
            <h2><FiFlag /> Key Decisions</h2>
            <ul>
              {data.decisions.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        {/* RISKS */}
        {data.risks?.length > 0 && (
          <section className="p-insight-section">
            <h2><FiAlertTriangle /> Risks Identified</h2>
            <ul>
              {data.risks.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        )}

      </div>
    </div>
  );
};

export default ParticipantInsights;
