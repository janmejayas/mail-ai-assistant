"use client";

import { format } from "date-fns";
import { useMail } from "@/context/MailContext";

export default function EmailDetailView() {
  const { openEmail, setComposeDraft, setView } = useMail();

  if (!openEmail) return null;

  function reply() {
    setComposeDraft({
      to: openEmail!.from,
      subject: openEmail!.subject.startsWith("Re:") ? openEmail!.subject : `Re: ${openEmail!.subject}`,
      body: "",
      inReplyTo: openEmail!.id,
      threadId: openEmail!.threadId,
    });
    setView("compose");
  }

  let dateLabel = openEmail.date;
  try {
    dateLabel = format(new Date(openEmail.date), "MMM d, yyyy h:mm a");
  } catch {}

  return (
    <div className="email-detail">
      <h1>{openEmail.subject}</h1>
      <div className="email-meta">
        <div>
          <div>
            <strong>{openEmail.from}</strong>
          </div>
          <div>to {openEmail.to}</div>
        </div>
        <div>{dateLabel}</div>
      </div>
      <div className="email-body">{openEmail.body || openEmail.preview}</div>
      <div className="compose-actions">
        <button className="btn-primary" onClick={reply}>
          Reply
        </button>
      </div>
    </div>
  );
}
