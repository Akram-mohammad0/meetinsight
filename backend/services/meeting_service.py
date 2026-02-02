from datetime import datetime
from sqlalchemy.exc import IntegrityError

from models.meeting import Meeting
from models.transcript import Transcript
from models.insight import Insight
from models.analytics import Analytics
from extensions import db
from services.ai_service import generate_insights_from_transcripts
from services.insight_engine import (
    process_transcript_live,
    finalize_insights,
    get_live_state
)
from utils.serializers import serialize_meeting, serialize_insight


# =========================
# DASHBOARD
# =========================

def get_dashboard_data(moderator_id):
    meetings = (
        Meeting.query
        .filter(Meeting.moderator_id == moderator_id)
        .order_by(Meeting.created_at.desc())
        .all()
    )

    return {
        "activeMeeting": next(
            (serialize_meeting(m) for m in meetings if m.status == "live"),
            None
        ),
        "upcomingMeetings": [
            serialize_meeting(m)
            for m in meetings
            if m.status == "upcoming"
        ],
        "pastMeetings": [
            serialize_meeting(m)
            for m in meetings
            if m.status == "ended"
        ],
        "meetingCount": len(meetings),
    }


# =========================
# MEETING LIFECYCLE
# =========================

def create_meeting(
    moderator_id,
    title,
    agenda=None,
    scheduled_at=None,
    platform="Internal",
    settings=None
):
    import random
    import string
    
    # Generate a unique 6-digit access code
    access_code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
    
    meeting = Meeting(
        title=title.strip(),
        agenda=agenda.strip() if agenda and agenda.strip() else None,
        scheduled_at=scheduled_at,
        moderator_id=moderator_id,
        status="upcoming" if scheduled_at else "live",
        started_at=None,
        platform=platform,
        access_code=access_code,
        settings=settings or {"anonymity": False, "auto_transcribe": True}
    )

    db.session.add(meeting)
    db.session.commit()
    return meeting


def start_meeting(meeting):
    if meeting.status != "upcoming":
        raise ValueError("Only upcoming meetings can be started")

    meeting.status = "live"
    meeting.started_at = datetime.utcnow()
    db.session.commit()
    return meeting


def end_meeting_and_generate_insights(meeting):
    """
    FINAL AI GENERATION (RUNS ONCE)
    """

    if meeting.status != "live":
        return

    meeting.status = "ended"
    meeting.ended_at = datetime.utcnow()
    
    # Calculate duration in seconds
    if meeting.started_at:
        delta = meeting.ended_at - meeting.started_at
        meeting.duration = int(delta.total_seconds())
    
    db.session.commit()

    # 🔥 SAVE ANALYTICS BEFORE CLEANUP
    live_state = get_live_state(meeting.id)
    if live_state:
        from collections import Counter
        total_samples = len(live_state["sentiment_samples"])
        sentiment_counts = Counter(live_state["sentiment_samples"])
        sentiment_breakdown = {s: round(count/total_samples*100, 1) for s, count in sentiment_counts.items()} if total_samples > 0 else {}
        
        total_words = sum(live_state["speaker_time"].values())
        participation = {s: round(count/total_words*100, 1) for s, count in live_state["speaker_time"].items()} if total_words > 0 else {}

        analytics = Analytics(
            meeting_id=meeting.id,
            total_speakers=len(live_state["speaker_time"]),
            sentiment_breakdown=sentiment_breakdown,
            engagement_metrics={
                "participation": participation,
                "word_count": total_words
            },
            word_count=total_words
        )
        db.session.add(analytics)

    # Prevent duplicate AI runs
    if Insight.query.filter_by(meeting_id=meeting.id).first():
        finalize_insights(meeting.id)
        return

    transcripts = (
        Transcript.query
        .filter_by(meeting_id=meeting.id)
        .order_by(Transcript.timestamp.asc())
        .all()
    )

    if not transcripts:
        finalize_insights(meeting.id)
        return

    ai_data = generate_insights_from_transcripts(transcripts)
    if not ai_data:
        finalize_insights(meeting.id)
        return

    insight_objects = []

    if ai_data.get("summary"):
        insight_objects.append(
            Insight(
                meeting_id=meeting.id,
                type="summary",
                content=ai_data["summary"],
            )
        )

    insight_objects.extend(
        Insight(
            meeting_id=meeting.id,
            type="action_item",
            content=item,
        )
        for item in ai_data.get("action_items", [])
    )

    insight_objects.extend(
        Insight(
            meeting_id=meeting.id,
            type="decision",
            content=item,
        )
        for item in ai_data.get("decisions", [])
    )

    insight_objects.extend(
        Insight(
            meeting_id=meeting.id,
            type="risk",
            content=item,
        )
        for item in ai_data.get("risks", [])
    )

    try:
        db.session.bulk_save_objects(insight_objects)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()

    # 🔥 CLEAN REAL-TIME MEMORY
    finalize_insights(meeting.id)


# =========================
# TRANSCRIPTS (REAL-TIME)
# =========================

def add_transcript(meeting_id, speaker, text):
    transcript = Transcript(
        meeting_id=meeting_id,
        speaker=speaker,
        text=text,
    )
    db.session.add(transcript)
    db.session.commit()

    # 🔥 REAL-TIME INSIGHT PIPELINE
    try:
        process_transcript_live(
            meeting_id=meeting_id,
            speaker=speaker,
            text=text,
        )
    except Exception:
        pass  # NEVER break transcription

    return transcript


# =========================
# INSIGHTS (READ ONLY)
# =========================

def get_insights(meeting_id):
    insights = (
        Insight.query
        .filter_by(meeting_id=meeting_id)
        .order_by(Insight.created_at.asc())
        .all()
    )
    return [serialize_insight(i) for i in insights]
