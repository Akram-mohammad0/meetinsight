import io
from flask import send_file
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.pagesizes import A4
from docx import Document
from pptx import Presentation

from models import Insight


# =========================
# INTERNAL HELPER
# =========================

def _get_insights(meeting_id):
    return Insight.query.filter_by(meeting_id=meeting_id).all()


# =========================
# EXPORT PDF
# =========================

def export_pdf(meeting):
    insights = _get_insights(meeting.id)

    buffer = io.BytesIO()
    styles = getSampleStyleSheet()

    doc = SimpleDocTemplate(buffer, pagesize=A4)
    story = [
        Paragraph(meeting.title, styles["Title"]),
        Spacer(1, 14),
    ]

    for insight in insights:
        story.append(Paragraph(insight.type.upper(), styles["Heading3"]))
        story.append(Paragraph(insight.content, styles["Normal"]))
        story.append(Spacer(1, 12))

    doc.build(story)
    buffer.seek(0)

    return send_file(
        buffer,
        as_attachment=True,
        download_name="meeting-insights.pdf",
        mimetype="application/pdf",
    )


# =========================
# EXPORT WORD
# =========================

def export_word(meeting):
    insights = _get_insights(meeting.id)

    document = Document()
    document.add_heading(meeting.title, level=1)

    for insight in insights:
        document.add_heading(insight.type.upper(), level=2)
        document.add_paragraph(insight.content)

    buffer = io.BytesIO()
    document.save(buffer)
    buffer.seek(0)

    return send_file(
        buffer,
        as_attachment=True,
        download_name="meeting-insights.docx",
        mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )


# =========================
# EXPORT PPT
# =========================

def export_ppt(meeting):
    insights = _get_insights(meeting.id)

    prs = Presentation()

    # Title slide
    title_slide = prs.slides.add_slide(prs.slide_layouts[0])
    title_slide.shapes.title.text = meeting.title

    for insight in insights:
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.shapes.title.text = insight.type.upper()
        slide.placeholders[1].text = insight.content

    buffer = io.BytesIO()
    prs.save(buffer)
    buffer.seek(0)

    return send_file(
        buffer,
        as_attachment=True,
        download_name="meeting-insights.pptx",
        mimetype="application/vnd.openxmlformats-officedocument.presentationml.presentation",
    )
