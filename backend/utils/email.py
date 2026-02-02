import smtplib
import os
from email.message import EmailMessage


SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 465

SMTP_USER = os.getenv("SMTP_USER")        # your gmail
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")  # app password
SMTP_FROM = os.getenv("SMTP_FROM", "no-reply@yourapp.com")


def send_reset_email(to_email, reset_link):
    """
    Sends password reset email.
    MUST NOT raise exceptions.
    """

    if not SMTP_USER or not SMTP_PASSWORD:
        # Dev mode / misconfigured env
        print("⚠️ Email not configured. Reset link:")
        print(reset_link)
        return

    try:
        msg = EmailMessage()
        msg["Subject"] = "Reset your password"
        msg["From"] = SMTP_FROM
        msg["To"] = to_email

        msg.set_content(f"""
You requested a password reset.

Click the link below to reset your password:
{reset_link}

This link expires in 30 minutes.

If you did not request this, ignore this email.
""")

        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT) as smtp:
            smtp.login(SMTP_USER, SMTP_PASSWORD)
            smtp.send_message(msg)

        print(f"✅ Password reset email sent to {to_email}")

    except Exception as e:
        # 🔥 NEVER crash auth
        print("❌ Failed to send reset email:", e)
        print("🔑 Reset link:", reset_link)
