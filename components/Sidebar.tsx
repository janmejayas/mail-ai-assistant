"use client";

import { useMail } from "@/context/MailContext";

export default function Sidebar() {
  const { view, setView, setComposeDraft, setOpenEmail } = useMail();

  function startCompose() {
    setComposeDraft({ to: "", subject: "", body: "" });
    setView("compose");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }

  return (
    <div className="sidebar">
      <div className="brand">✉️ Mail AI</div>

      <button className="nav-item compose-btn" onClick={startCompose}>
        + Compose
      </button>

      <button
        className={`nav-item ${view === "inbox" ? "active" : ""}`}
        onClick={() => {
          setOpenEmail(null);
          setView("inbox");
        }}
      >
        Inbox
      </button>
      <button
        className={`nav-item ${view === "sent" ? "active" : ""}`}
        onClick={() => {
          setOpenEmail(null);
          setView("sent");
        }}
      >
        Sent
      </button>

      <div style={{ flex: 1 }} />

      <button className="nav-item" onClick={logout}>
        Log out
      </button>
    </div>
  );
}
