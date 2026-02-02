import json
import os
import logging
import re
from collections import Counter
from openai import OpenAI

# =========================
# CONFIG
# =========================

MAX_CHARS = 12_000
MODEL = "gpt-4o-mini"

logger = logging.getLogger(__name__)

# Very small stopword set (fast, no NLP lib)
STOPWORDS = {
    "the", "is", "are", "a", "an", "to", "of", "and", "or",
    "in", "on", "for", "with", "we", "they", "it", "this",
    "that", "be", "as", "at", "by", "from", "was", "were",
}


# =========================
# CLIENT
# =========================

def get_openai_client():
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set")

    return OpenAI(api_key=api_key)


# ============================================================
# 🔴 REAL-TIME HELPERS (NO OPENAI CALLS)
# ============================================================

def extract_keywords(text, limit=6):
    """
    Real-time keyword extraction.
    - Deterministic
    - Fast
    - No external dependencies
    """

    if not text:
        return []

    words = re.findall(r"[a-zA-Z]{4,}", text.lower())
    words = [w for w in words if w not in STOPWORDS]

    counts = Counter(words)
    return [w for w, _ in counts.most_common(limit)]


def detect_sentiment(text):
    """
    Rule-based sentiment (real-time safe).
    Returns: positive | neutral | negative
    """

    if not text:
        return "neutral"

    text = text.lower()

    positive = (
        "good", "great", "agree", "success", "positive",
        "yes", "clear", "approved", "done", "works"
    )
    negative = (
        "problem", "issue", "risk", "delay", "bad",
        "block", "blocked", "concern", "fail", "no"
    )

    score = 0
    for w in positive:
        if w in text:
            score += 1
    for w in negative:
        if w in text:
            score -= 1

    if score > 0:
        return "positive"
    if score < 0:
        return "negative"
    return "neutral"


# ============================================================
# 🧠 FINAL POST-MEETING AI (OPENAI)
# ============================================================

def generate_insights_from_transcripts(transcripts):
    """
    FINAL AI pass (runs ONCE when meeting ends)

    Input: list[Transcript ORM objects]
    Output:
    {
      summary: str,
      action_items: list[str],
      decisions: list[str],
      risks: list[str]
    } | None
    """

    if not transcripts:
        logger.warning("No transcripts provided for insight generation")
        return None

    # -------------------------
    # Build transcript text
    # -------------------------

    raw_text = "\n".join(
        f"{t.speaker}: {t.text}"
        for t in transcripts
        if t.text
    )

    if not raw_text.strip():
        logger.warning("Transcript text empty after filtering")
        return None

    text = raw_text[:MAX_CHARS]

    # -------------------------
    # Prompt (STRICT JSON)
    # -------------------------

    prompt = f"""
You are a professional meeting analyst.

Analyze the transcript below and return ONLY valid JSON.
Do NOT include markdown.
Do NOT include explanations.
Do NOT include extra text.

CRITICAL: ANONYMIZATION
Do NOT include any specific names of participants in the generated insights (summary, action items, etc.). 
Replace real names with generic terms like "a participant", "the moderator", or "the group". 
The goal is to keep the final report anonymous.

Required JSON format:
{{
  "summary": "string",
  "action_items": ["string"],
  "decisions": ["string"],
  "risks": ["string"]
}}

Transcript:
{text}
""".strip()

    # -------------------------
    # OpenAI Call
    # -------------------------

    try:
        client = get_openai_client()

        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {
                    "role": "system",
                    "content": "You extract structured insights from meetings."
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.2,
        )

        content = response.choices[0].message.content.strip()

        data = json.loads(content)

        return {
            "summary": str(data.get("summary", "")).strip(),
            "action_items": _clean_list(data.get("action_items")),
            "decisions": _clean_list(data.get("decisions")),
            "risks": _clean_list(data.get("risks")),
        }

    except json.JSONDecodeError:
        logger.error("AI returned invalid JSON")
        logger.error("Raw response: %s", content)
        return None

    except Exception:
        logger.exception("AI insight generation failed")
        return None


# =========================
# HELPERS
# =========================

def _clean_list(value):
    """
    Ensures list[str], removes empties
    """
    if not isinstance(value, list):
        return []

    return [
        str(item).strip()
        for item in value
        if isinstance(item, str) and item.strip()
    ]
