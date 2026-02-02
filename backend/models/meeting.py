from datetime import datetime
import uuid
from extensions import db


class Meeting(db.Model):
    __tablename__ = "meetings"

    # =========================================================
    # PRIMARY KEY
    # =========================================================
    id = db.Column(
        db.UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    # =========================================================
    # CORE DATA
    # =========================================================
    title = db.Column(db.String(255), nullable=False)

    agenda = db.Column(db.Text, nullable=True)
    scheduled_at = db.Column(db.DateTime, nullable=True)

    # =========================================================
    # RELATIONSHIPS
    # =========================================================
    moderator_id = db.Column(
        db.UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    # =========================================================
    # STATE
    # =========================================================
    status = db.Column(
        db.String(20),
        nullable=False
    )
    # allowed values enforced in code:
    # upcoming | live | ended

    # =========================================================
    # METADATA
    # =========================================================
    # 🔥 PDF REQUIREMENTS
    platform = db.Column(db.String(50), default="Internal") # Meet, Zoom, Teams, Internal
    duration = db.Column(db.Integer, nullable=True) # Actual duration in seconds
    meeting_link = db.Column(db.String(255), nullable=True)
    access_code = db.Column(db.String(20), unique=True, nullable=True)
    settings = db.Column(db.JSON, nullable=True) # { "anonymity": true, "auto_transcribe": true }

    started_at = db.Column(db.DateTime, nullable=True)
    ended_at = db.Column(db.DateTime, nullable=True)

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )
