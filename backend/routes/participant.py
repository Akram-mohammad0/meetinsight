from uuid import UUID
from flask import Blueprint, request, jsonify
from flask_jwt_extended import (
    jwt_required,
    get_jwt,
    get_jwt_identity,
)

from extensions import db
from models.meeting import Meeting
from models.insight import Insight
from models.meeting_attendee import MeetingAttendee
from services.meeting_service import (
    get_dashboard_data,
    get_insights,
)
from services.export_service import export_pdf, export_word, export_ppt
from services.notification_service import get_user_notifications, mark_notification_as_read
from models.user import User
from utils.serializers import serialize_meeting, serialize_user

participant_bp = Blueprint("participant", __name__)

# =========================================================
# AUTH HELPERS
# =========================================================

def is_participant():
    try:
        claims = get_jwt()
        return claims.get("role") == "participant"
    except Exception:
        return False

def forbidden():
    return jsonify({"error": "Forbidden: Participant role required"}), 403

def unauthorized():
    return jsonify({"error": "Unauthorized"}), 401


# =========================================================
# DASHBOARD / STATS
# =========================================================

@participant_bp.route("/stats", methods=["GET"])
@jwt_required()
def stats():
    if not is_participant():
        return forbidden()
    
    user_id = UUID(get_jwt_identity())
    
    # Participants can only see stats for meetings they joined
    meetings_query = Meeting.query.join(MeetingAttendee).filter(MeetingAttendee.user_id == user_id)
    
    return jsonify({
        "meetings": meetings_query.count(),
        "insights": Insight.query.join(Meeting).join(MeetingAttendee).filter(
            MeetingAttendee.user_id == user_id,
            Meeting.status == "ended"
        ).count(),
        "actions": Insight.query.join(Meeting).join(MeetingAttendee).filter(
            MeetingAttendee.user_id == user_id,
            Meeting.status == "ended",
            Insight.type == "action_item"
        ).count(),
    }), 200


# =========================================================
# MEETINGS
# =========================================================

@participant_bp.route("/meetings", methods=["GET"])
@jwt_required()
def list_meetings():
    if not is_participant():
        return forbidden()

    user_id = UUID(get_jwt_identity())
    status = request.args.get("status")
    
    # Participants see meetings they joined
    query = Meeting.query.join(MeetingAttendee).filter(MeetingAttendee.user_id == user_id)

    if status:
        query = query.filter(Meeting.status == status)

    # 🔥 FILTER BY INSIGHTS AVAILABILITY
    insights_filter = request.args.get("insights")
    if insights_filter == "ready":
        # Only meetings that have at least one insight
        query = query.join(Insight).filter(Insight.meeting_id == Meeting.id).distinct()

    meetings = query.order_by(Meeting.created_at.desc()).all()
    return jsonify([serialize_meeting(m) for m in meetings]), 200


@participant_bp.route("/meetings/<meeting_id>", methods=["GET"])
@jwt_required()
def get_meeting(meeting_id):
    if not is_participant():
        return forbidden()

    user_id = UUID(get_jwt_identity())
    try:
        meeting_uuid = UUID(meeting_id)
    except Exception:
        return jsonify({"error": "Invalid meeting ID"}), 400

    # Participant must have joined the meeting
    meeting = Meeting.query.join(MeetingAttendee).filter(
        Meeting.id == meeting_uuid,
        MeetingAttendee.user_id == user_id
    ).first()

    if not meeting:
        return jsonify({"error": "Meeting not found or access denied"}), 404

    return jsonify(serialize_meeting(meeting)), 200


# =========================================================
# INSIGHTS
# =========================================================

@participant_bp.route("/meetings/<meeting_id>/insights", methods=["GET"])
@jwt_required()
def meeting_insights(meeting_id):
    if not is_participant():
        return forbidden()

    user_id = UUID(get_jwt_identity())
    try:
        meeting_uuid = UUID(meeting_id)
    except Exception:
        return jsonify({"error": "Invalid meeting ID"}), 400

    # Participant must have joined the meeting
    meeting = Meeting.query.join(MeetingAttendee).filter(
        Meeting.id == meeting_uuid,
        MeetingAttendee.user_id == user_id
    ).first()

    if not meeting:
        return jsonify({"error": "Meeting not found or access denied"}), 404

    insights = get_insights(meeting_uuid)
    
    # 🔥 LAZY GENERATION: If no insights, try generating them now (Fallback)
    if not insights:
        from models.transcript import Transcript
        from services.ai_service import generate_insights_from_transcripts
        
        # Check if meeting is ended, otherwise don't generate
        if meeting.status == "ended":
            print(f"dh No insights found for {meeting_id}, attempting lazy generation...")
            transcripts = Transcript.query.filter_by(meeting_id=meeting_uuid).all()
            
            if transcripts:
                try:
                    ai_data = generate_insights_from_transcripts(transcripts)
                    if ai_data:
                        # Save them
                        insight_objects = []
                        if ai_data.get("summary"):
                            insight_objects.append(Insight(meeting_id=meeting_uuid, type="summary", content=ai_data["summary"]))
                        insight_objects.extend(Insight(meeting_id=meeting_uuid, type="action_item", content=c) for c in ai_data.get("action_items", []))
                        insight_objects.extend(Insight(meeting_id=meeting_uuid, type="decision", content=c) for c in ai_data.get("decisions", []))
                        insight_objects.extend(Insight(meeting_id=meeting_uuid, type="risk", content=c) for c in ai_data.get("risks", []))
                        
                        db.session.bulk_save_objects(insight_objects)
                        db.session.commit()
                        
                        # fetch again
                        insights = get_insights(meeting_uuid)
                except Exception as e:
                    print(f"❌ Lazy generation failed: {e}")

    if not insights:
        return jsonify({"status": "processing"}), 200

    return jsonify({
        "status": "ready",
        "summary": next((i["content"] for i in insights if i["type"] == "summary"), ""),
        "actionItems": [i["content"] for i in insights if i["type"] == "action_item"],
        "decisions": [i["content"] for i in insights if i["type"] == "decision"],
        "risks": [i["content"] for i in insights if i["type"] == "risk"],
    }), 200


# =========================================================
# EXPORTS
# =========================================================

@participant_bp.route("/meetings/<meeting_id>/export/<export_type>", methods=["GET"])
@jwt_required()
def export_meeting(meeting_id, export_type):
    if not is_participant():
        return forbidden()

    user_id = UUID(get_jwt_identity())
    try:
        meeting_uuid = UUID(meeting_id)
    except Exception:
        return jsonify({"error": "Invalid meeting ID"}), 400

    # Participant must have joined the meeting
    meeting = Meeting.query.join(MeetingAttendee).filter(
        Meeting.id == meeting_uuid,
        MeetingAttendee.user_id == user_id
    ).first()

    if not meeting:
        return jsonify({"error": "Meeting not found or access denied"}), 404

    if export_type == "pdf":
        return export_pdf(meeting)
    elif export_type == "word":
        return export_word(meeting)
    elif export_type == "ppt":
        return export_ppt(meeting)
    else:
        return jsonify({"error": "Invalid export type"}), 400


# =========================================================
# JOIN BY CODE
# =========================================================

@participant_bp.route("/meetings/join-by-code", methods=["POST"])
@jwt_required()
def join_by_code():
    if not is_participant(): return forbidden()
    
    user_id = UUID(get_jwt_identity())
    data = request.get_json()
    code = (data.get("code") or "").strip().upper()
    
    if not code:
        return jsonify({"error": "Access code is required"}), 400
        
    meeting = Meeting.query.filter_by(access_code=code).first()
    if not meeting:
        return jsonify({"error": "Invalid access code"}), 404
        
    if meeting.status == "ended":
        return jsonify({"error": "This meeting has already ended"}), 400
        
    # Check if already joined
    existing = MeetingAttendee.query.filter_by(meeting_id=meeting.id, user_id=user_id).first()
    if not existing:
        attendee = MeetingAttendee(meeting_id=meeting.id, user_id=user_id)
        db.session.add(attendee)
        db.session.commit()
        
    return jsonify({
        "meetingId": str(meeting.id),
        "title": meeting.title,
        "status": meeting.status
    }), 200


# =========================================================
# NOTIFICATIONS
# =========================================================

@participant_bp.route("/notifications", methods=["GET"])
@jwt_required()
def list_notifications():
    user_id = UUID(get_jwt_identity())
    notifications = get_user_notifications(user_id)
    return jsonify([{
        "id": str(n.id),
        "type": n.type,
        "message": n.message,
        "read": n.read_status,
        "link": n.link,
        "createdAt": n.created_at.isoformat()
    } for n in notifications]), 200

@participant_bp.route("/notifications/<notif_id>/read", methods=["PATCH"])
@jwt_required()
def read_notification(notif_id):
    mark_notification_as_read(notif_id)
    return jsonify({"success": True}), 200


# =========================================================
# PROFILE
# =========================================================

@participant_bp.route("/profile", methods=["GET"])
@jwt_required()
def get_profile():
    user = User.query.get(get_jwt_identity())
    return jsonify(serialize_user(user)), 200

@participant_bp.route("/profile", methods=["PUT"])
@jwt_required()
def update_profile():
    user = User.query.get(get_jwt_identity())
    data = request.get_json()
    
    if "name" in data: user.name = data["name"]
    if "timezone" in data: user.timezone = data["timezone"]
    if "preferences" in data: user.preferences = data["preferences"]
    
    db.session.commit()
    return jsonify(serialize_user(user)), 200

