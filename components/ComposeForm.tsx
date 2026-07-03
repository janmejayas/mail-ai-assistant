"use client";

import { useState, useEffect } from "react";
import { useMail } from "@/context/MailContext";

export default function ComposeForm() {
  const { composeDraft, setComposeDraft, setView, lastAiFilledFields, setLastAiFilledFields } = useMail();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    // Clear the "AI filled" highlight a few seconds after it appears
    if (lastAiFilledFields.size > 0) {
      const t = setTimeout(() => setLastAiFilledFields(new Set()), 4000);
      return () => clearTimeout(t);
    }
  }, [lastAiFilledFields, setLastAiFilledFields]);

  if (!composeDraft) return null;

  function update(field: "to" | "subject" | "body", value: string) {
    setComposeDraft({ ...composeDraft!, [field]: value });
  }

  async function handleSend() {
    if (!composeDraft?.to || !composeDraft?.subject || !composeDraft?.body) return;
    setSending(true);
    try {
      const res = await fetch("/api/gmail/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(composeDraft),
      });
      if (res.ok) {
        setSent(true);
        setTimeout(() => {
          setComposeDraft(null);
          setSent(false);
          setView("sent");
        }, 1200);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="compose-form">
      <div className="compose-field">
        <label>
          To {lastAiFilledFields.has("to") && <span className="ai-filled-badge">AI filled</span>}
        </label>
        <input value={composeDraft.to} onChange={(e) => update("to", e.target.value)} placeholder="recipient@example.com" />
      </div>
      <div className="compose-field">
        <label>
          Subject {lastAiFilledFields.has("subject") && <span className="ai-filled-badge">AI filled</span>}
        </label>
        <input value={composeDraft.subject} onChange={(e) => update("subject", e.target.value)} placeholder="Subject" />
      </div>
      <div className="compose-field">
        <label>
          Body {lastAiFilledFields.has("body") && <span className="ai-filled-badge">AI filled</span>}
        </label>
        <textarea value={composeDraft.body} onChange={(e) => update("body", e.target.value)} placeholder="Write your message..." />
      </div>
      <div className="compose-actions">
        <button className="btn-primary" onClick={handleSend} disabled={sending || sent}>
          {sent ? "Sent ✓" : sending ? "Sending..." : "Send"}
        </button>
        <button
          className="btn-secondary"
          onClick={() => {
            setComposeDraft(null);
            setView("inbox");
          }}
        >
          Discard
        </button>
      </div>
    </div>
  );
}
