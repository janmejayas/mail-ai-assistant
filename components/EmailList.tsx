"use client";

import { format } from "date-fns";
import { useMail } from "@/context/MailContext";
import type { EmailSummary } from "@/lib/types";

function formatDate(d: string) {
  try {
    return format(new Date(d), "MMM d, h:mm a");
  } catch {
    return d;
  }
}

export default function EmailList({ emails }: { emails: EmailSummary[] }) {
  const { setOpenEmail, setView } = useMail();

  async function openEmail(id: string) {
    const res = await fetch(`/api/gmail/email/${id}`);
    const data = await res.json();
    if (res.ok) {
      setOpenEmail(data.email);
      setView("detail");
    }
  }

  if (emails.length === 0) {
    return <div className="empty-state">No emails to show.</div>;
  }

  return (
    <div className="email-list">
      {emails.map((email) => (
        <div
          key={email.id}
          className={`email-row ${email.unread ? "unread" : ""}`}
          onClick={() => openEmail(email.id)}
        >
          <div className="dot" />
          <div className="email-row-content">
            <div className="email-row-top">
              <span className="from">{email.from}</span>
              <span className="date">{formatDate(email.date)}</span>
            </div>
            <div className="subject">{email.subject}</div>
            <div className="preview">{email.preview}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
