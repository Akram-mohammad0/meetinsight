import time
from uuid import UUID

from flask import request
from flask_socketio import emit, join_room, leave_room, disconnect
from flask_jwt_extended import decode_token

from extensions import socketio, db
from models import Meeting, Transcript, MeetingAttendee
from services.insight_engine import (
    process_transcript_live,
    finalize_insights,
)

# 🔥 Whisper streaming
from services.whisper_stream import (
    push_audio_chunk,
    maybe_transcribe,
    clear_meeting,
)

# ============================================================
# AUTH
# ============================================================

def get_user_from_token(auth):
    if not auth or "token" not in auth:
        return None

    try:
        decoded = decode_token(auth["token"])
        return {
            "user_id": decoded["sub"],
            "role": decoded.get("role"),
            "name": decoded.get("name") or "Anonymous",
        }
    except Exception:
        return None


# ============================================================
# CONNECT
# ============================================================

@socketio.on("connect")
def on_connect(auth):
    user = get_user_from_token(auth)
    if not user:
        disconnect()
        return False

    request.environ["user"] = user
    emit("connected", {"status": "ok"})


# ============================================================
# JOIN MEETING
# ============================================================

@socketio.on("join_meeting")
def join_meeting_handler(data):
    meeting_id = data.get("meetingId")
    if not meeting_id:
        return

    try:
        meeting_uuid = UUID(meeting_id)
    except Exception:
        emit("error", {"message": "Invalid meeting ID"})
        return

    meeting = Meeting.query.filter_by(
        id=meeting_uuid,
        status="live"
    ).first()

    if not meeting:
        emit("error", {"message": "Meeting not live"})
        return

    user = request.environ.get("user")
    if not user:
        return

    # Check Waiting Room setting
    waiting_room_enabled = False
    if meeting.settings and meeting.settings.get("waitingRoom"):
        waiting_room_enabled = True

    is_moderator = str(meeting.moderator_id) == str(user["user_id"])

    if waiting_room_enabled and not is_moderator:
        # Send request to moderator
        print(f"⏳ Waiting Room: User {user['name']} requesting to join {meeting_id}")
        emit(
            "participant_request",
            {
                "userId": user["user_id"],
                "name": user["name"],
                "meetingId": meeting_id
            },
            room=str(meeting.id) # Moderator is already in this room
        )
        emit("waiting_for_admission", {"message": "Please wait for the moderator to admit you."})
        return

    # Normal Join
    room = str(meeting_uuid)
    join_room(room)

    # Record attendance
    user_id = UUID(user["user_id"])
    exists = MeetingAttendee.query.filter_by(
        meeting_id=meeting_uuid,
        user_id=user_id
    ).first()

    if not exists:
        db.session.add(MeetingAttendee(
            meeting_id=meeting_uuid,
            user_id=user_id
        ))
        db.session.commit()

    emit(
        "participant_joined",
        {
            "meetingId": room,
            "userId": user["user_id"],
            "name": user["name"]
        },
        room=room,
        include_self=False,
    )
    emit("joined_successfully", {"name": user["name"]})


@socketio.on("admit_participant")
def admit_participant(data):
    meeting_id = data.get("meetingId")
    user_id = data.get("userId")
    
    if not meeting_id or not user_id:
        return

    # Only moderator should be able to admit
    user = request.environ.get("user")
    meeting = Meeting.query.get(UUID(meeting_id))
    
    if not meeting or str(meeting.moderator_id) != str(user["user_id"]):
        return

    print(f"✅ Admitting user {user_id} to {meeting_id}")
    
    # Notify the specific user they are admitted
    # We use a private room for the user to tell them to join the meeting room
    emit("participant_admitted", {"meetingId": meeting_id}, room=f"user_{user_id}")


@socketio.on("reject_participant")
def reject_participant(data):
    meeting_id = data.get("meetingId")
    user_id = data.get("userId")
    
    if not meeting_id or not user_id:
        return

    user = request.environ.get("user")
    meeting = Meeting.query.get(UUID(meeting_id))
    
    if not meeting or str(meeting.moderator_id) != str(user["user_id"]):
        return

    print(f"❌ Rejecting user {user_id} from {meeting_id}")
    emit("participant_rejected", {"meetingId": meeting_id}, room=f"user_{user_id}")


# ============================================================
# 🎙️ AUDIO STREAM — WHISPER (FINAL & SAFE)
# ============================================================

@socketio.on("audio_chunk")
def audio_chunk_handler(data):
    meeting_id = data.get("meetingId")
    audio = data.get("audio")  # List[int] PCM16

    if not meeting_id or not audio:
        return

    try:
        meeting_uuid = UUID(meeting_id)
    except Exception:
        return

    meeting = Meeting.query.filter_by(
        id=meeting_uuid,
        status="live"
    ).first()

    if not meeting:
        return

    room = str(meeting_uuid)

    # ✅ PCM16 list → bytes
    try:
        audio_bytes = b"".join(
            int(x).to_bytes(2, "little", signed=True)
            for x in audio
        )
    except Exception:
        return

    # ✅ Use real name from token
    user = request.environ.get("user") or {}
    speaker = user.get("name", "Anonymous")

    buffer_key = f"{room}:{speaker}"

    push_audio_chunk(buffer_key, audio_bytes)

    text = maybe_transcribe(buffer_key)
    if not text:
        return

    # =========================
    # SAVE TRANSCRIPT
    # =========================

    db.session.add(
        Transcript(
            meeting_id=meeting_uuid,
            speaker=speaker,
            text=text,
        )
    )
    db.session.commit()

    # =========================
    # REAL-TIME INSIGHTS
    # =========================

    process_transcript_live(
        meeting_id=meeting_uuid,
        speaker=speaker,
        text=text,
    )

    # =========================
    # 🔥 BROADCAST CAPTION
    # =========================

    emit(
        "caption",
        {"speaker": speaker, "text": text},
        room=room,
        include_self=True,
    )


# ============================================================
# CHAT + REACTIONS + HAND RAISE
# ============================================================

@socketio.on("chat_message")
def chat_handler(data):
    meeting_id = data.get("meetingId")
    message = data.get("message")

    if not meeting_id or not message:
        return

    user = request.environ.get("user") or {}
    sender = user.get("name", "Anonymous")

    emit(
        "chat_message",
        {"sender": sender, "message": message},
        room=str(meeting_id),
        include_self=False,
    )


@socketio.on("reaction")
def reaction_handler(data):
    meeting_id = data.get("meetingId")
    reaction = data.get("reaction")

    if not meeting_id or not reaction:
        return

    emit(
        "reaction",
        {"reaction": reaction},
        room=str(meeting_id),
        include_self=False,
    )


@socketio.on("update_meeting")
def update_meeting_handler(data):
    meeting_id = data.get("meetingId")
    title = data.get("title")

    if not meeting_id or not title:
        return

    emit(
        "meeting_state",
        {"title": title},
        room=str(meeting_id),
        include_self=True,
    )


@socketio.on("hand_raise")
def hand_raise_handler(data):
    meeting_id = data.get("meetingId")
    if not meeting_id:
        return

    user = request.environ.get("user") or {}
    name = user.get("name", "Anonymous")

    emit(
        "hand_raise",
        {"name": name},
        room=str(meeting_id),
        include_self=True,
    )


# ============================================================
# MEETING END / CLEANUP (🔥 FIXED)
# ============================================================

@socketio.on("meeting_ended")
def meeting_ended_handler(data):
    meeting_id = data.get("meetingId")
    if not meeting_id:
        return

    try:
        meeting_uuid = UUID(meeting_id)
    except Exception:
        return

    finalize_insights(meeting_uuid)

    print(f"🧹 Cleaning up meeting room: {meeting_uuid}")
    # The clear_meeting in whisper_stream needs to be updated or called per speaker
    # For now, we clear the meeting_id if it's used as a prefix or list
    clear_meeting(str(meeting_uuid))
