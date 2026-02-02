def serialize_user(user):
    if not user:
        return None

    return {
        "id": str(user.id),
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "createdAt": user.created_at.isoformat(),
    }


def serialize_meeting(meeting):
    if not meeting:
        return None

    return {
        "id": str(meeting.id),
        "title": meeting.title,
        "status": meeting.status,
        "scheduled_at": meeting.scheduled_at.isoformat() if meeting.scheduled_at else None,
        "started_at": meeting.started_at.isoformat() if meeting.started_at else None,
        "ended_at": meeting.ended_at.isoformat() if meeting.ended_at else None,
        "createdAt": meeting.created_at.isoformat(),
        "platform": meeting.platform,
        "accessCode": meeting.access_code,
        "settings": meeting.settings or {},
        "duration": meeting.duration
    }


def serialize_transcript(transcript):
    if not transcript:
        return None

    return {
        "id": str(transcript.id),
        "speaker": transcript.speaker,
        "text": transcript.text,
        "timestamp": transcript.timestamp.isoformat(),
        "sentiment": transcript.sentiment,
        "confidence": transcript.confidence_score
    }


def serialize_insight(insight):
    if not insight:
        return None

    return {
        "id": str(insight.id),
        "type": insight.type,
        "content": insight.content,
        "createdAt": insight.created_at.isoformat(),
    }
