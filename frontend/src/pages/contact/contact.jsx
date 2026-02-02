import { useState } from "react";
import {
  FiUser,
  FiMail,
  FiMessageSquare,
  FiSend
} from "react-icons/fi";
import "./contact.css";

export default function Contact() {
  const [emailError, setEmailError] = useState("");

  const validateEmail = (email) => {
    // STRICT: only gmail.com allowed
    return /^[a-z0-9._%+-]+@gmail\.com$/.test(email);
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const form = e.currentTarget;
    const email = form.email.value.trim().toLowerCase();

    if (!validateEmail(email)) {
      setEmailError("Please use a valid @gmail.com email address.");
      return;
    }

    setEmailError("");

    // ✅ Submit logic here
    // form.reset();
  };

  return (
    <main className="contact-container">
      <section className="contact-card" aria-labelledby="contact-title">

        {/* Header */}
        <header className="contact-header">
          <div className="contact-header-icon">
            <FiMail aria-hidden="true" />
          </div>

          <h2 id="contact-title">Contact MeetInsight</h2>
          <p>
            Have a question, feedback, or partnership idea?
            We’d love to hear from you.
          </p>
        </header>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate>

          {/* Name */}
          <div className="contact-field">
            <label htmlFor="name">Name</label>
            <div className="contact-input">
              <FiUser className="input-icon" />
              <input
                id="name"
                name="name"
                type="text"
                placeholder="Your name"
                required
              />
            </div>
          </div>

          {/* Email */}
          <div className="contact-field">
            <label htmlFor="email">Email</label>
            <div className="contact-input">
              <FiMail className="input-icon" />
              <input
                id="email"
                name="email"
                type="email"
                placeholder="yourname@gmail.com"
                required
                aria-invalid={!!emailError}
                aria-describedby={emailError ? "email-error" : undefined}
                onChange={() => setEmailError("")}
              />
            </div>

            {emailError && (
              <span
                id="email-error"
                className="error-text"
                role="alert"
              >
                {emailError}
              </span>
            )}
          </div>

          {/* Message */}
          <div className="contact-field">
            <label htmlFor="message">Message</label>
            <div className="contact-input textarea">
              <FiMessageSquare className="input-icon" />
              <textarea
                id="message"
                name="message"
                placeholder="Tell us what’s on your mind…"
                required
              />
            </div>
          </div>

          {/* Submit */}
          <button type="submit" className="btn primary contact-submit">
            <FiSend />
            <span>Send message</span>
          </button>
        </form>

        <div className="contact-footer">
          We typically respond within 24 hours.
        </div>

      </section>
    </main>
  );
}
