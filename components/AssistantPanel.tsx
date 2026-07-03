"use client";

import { useState, useRef, useEffect } from "react";
import { useMail } from "@/context/MailContext";
import type { AssistantAction, AssistantChatMessage, EmailSummary } from "@/lib/types";

interface DisplayMessage {
  id: string;
  kind: "chat" | "action" | "confirm";
  role?: "user" | "assistant";
  text?: string;
  action?: AssistantAction;
  resolved?: boolean; // for confirm cards
}

let idCounter = 0;
function nextId() {
  idCounter += 1;
  return `m${idCounter}`;
}

export default function AssistantPanel() {
  const {
    setView,
    setComposeDraft,
    setOpenEmail,
    setInboxEmails,
    setActiveFilters,
    setLastAiFilledFields,
    getAssistantContext,
  } = useMail();

  const [messages, setMessages] = useState<DisplayMessage[]>([
    {
      id: nextId(),
      kind: "chat",
      role: "assistant",
      text: "Hi! I can compose, send, search, filter, and open emails for you. Try: \"show me emails from the last 10 days\".",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  function applyAction(action: AssistantAction) {
    switch (action.type) {
      case "OPEN_COMPOSE": {
        setComposeDraft({
          to: action.draft.to || "",
          subject: action.draft.subject || "",
          body: action.draft.body || "",
        });
        const filled = new Set<string>();
        if (action.draft.to) filled.add("to");
        if (action.draft.subject) filled.add("subject");
        if (action.draft.body) filled.add("body");
        setLastAiFilledFields(filled);
        setView("compose");
        break;
      }
      case "SEND_EMAIL": {
        // Handled via confirm card below, not applied directly to view
        break;
      }
      case "SHOW_SEARCH_RESULTS":
      case "FILTER_INBOX": {
        setInboxEmails(action.results);
        setActiveFilters(action.filters);
        setView("inbox");
        break;
      }
      case "OPEN_EMAIL": {
        setOpenEmail(action.email);
        setView("detail");
        break;
      }
      case "PREFILL_REPLY": {
        setComposeDraft({
          to: action.draft.to,
          subject: action.draft.subject,
          body: action.draft.body,
          inReplyTo: action.draft.inReplyTo,
          threadId: action.draft.threadId,
        });
        setLastAiFilledFields(new Set(["to", "subject", "body"]));
        setView("compose");
        break;
      }
      case "SWITCH_VIEW": {
        setView(action.view);
        break;
      }
    }
  }

  async function confirmSend(action: Extract<AssistantAction, { type: "SEND_EMAIL" }>, msgId: string) {
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, resolved: true } : m)));
    try {
      const res = await fetch("/api/gmail/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action.draft),
      });
      if (res.ok) {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), kind: "chat", role: "assistant", text: `Sent to ${action.draft.to}. ✓` },
        ]);
      } else {
        const err = await res.json();
        setMessages((prev) => [
          ...prev,
          { id: nextId(), kind: "chat", role: "assistant", text: `Couldn't send: ${err.error}` },
        ]);
      }
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        { id: nextId(), kind: "chat", role: "assistant", text: `Couldn't send: ${e.message}` },
      ]);
    }
  }

  function declineSend(msgId: string) {
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, resolved: true } : m)));
    setMessages((prev) => [
      ...prev,
      { id: nextId(), kind: "chat", role: "assistant", text: "Okay, I won't send that." },
    ]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const userMsg: DisplayMessage = { id: nextId(), kind: "chat", role: "user", text };
    const newHistory: AssistantChatMessage[] = [
      ...messages.filter((m) => m.kind === "chat").map((m) => ({ role: m.role!, content: m.text! })),
      { role: "user", content: text },
    ];

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history: newHistory, context: getAssistantContext() }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), kind: "chat", role: "assistant", text: `Error: ${data.error}` },
        ]);
        return;
      }

      const newMessages: DisplayMessage[] = [];
      for (const action of data.actions as AssistantAction[]) {
        if (action.type === "SEND_EMAIL" && action.requiresConfirmation) {
          newMessages.push({ id: nextId(), kind: "confirm", action });
        } else {
          applyAction(action);
          newMessages.push({ id: nextId(), kind: "action", action });
        }
      }
      newMessages.push({ id: nextId(), kind: "chat", role: "assistant", text: data.reply });

      setMessages((prev) => [...prev, ...newMessages]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { id: nextId(), kind: "chat", role: "assistant", text: `Something went wrong: ${err.message}` },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="assistant-panel">
      <div className="assistant-header">
        <span className="dot-live" />
        <strong style={{ fontSize: 14 }}>AI Co-pilot</strong>
      </div>

      <div className="assistant-messages" ref={scrollRef}>
        {messages.map((m) => {
          if (m.kind === "chat") {
            return (
              <div key={m.id} className={`chat-msg ${m.role}`}>
                {m.text}
              </div>
            );
          }
          if (m.kind === "action" && m.action) {
            return <ActionCard key={m.id} action={m.action} />;
          }
          if (m.kind === "confirm" && m.action?.type === "SEND_EMAIL") {
            return (
              <div key={m.id} className="action-card">
                <div className="action-label">Confirm send</div>
                <div>
                  <strong>To:</strong> {m.action.draft.to}
                </div>
                <div>
                  <strong>Subject:</strong> {m.action.draft.subject}
                </div>
                <div style={{ marginTop: 6, color: "var(--text-dim)" }}>{m.action.draft.body}</div>
                {!m.resolved && (
                  <div className="confirm-row">
                    <button className="confirm-yes" onClick={() => confirmSend(m.action as any, m.id)}>
                      Send it
                    </button>
                    <button className="confirm-no" onClick={() => declineSend(m.id)}>
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          }
          return null;
        })}
        {loading && (
          <div className="chat-msg assistant">
            <div className="typing-indicator">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      <form className="assistant-input-row" onSubmit={handleSubmit}>
        <input
          placeholder="Ask me to compose, search, or open an email..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
        />
        <button type="submit" disabled={loading || !input.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}

function ActionCard({ action }: { action: AssistantAction }) {
  const { setOpenEmail, setView } = useMail();

  async function openFromPreview(id: string) {
    const res = await fetch(`/api/gmail/email/${id}`);
    const data = await res.json();
    if (res.ok) {
      setOpenEmail(data.email);
      setView("detail");
    }
  }

  switch (action.type) {
    case "OPEN_COMPOSE":
      return (
        <div className="action-card">
          <div className="action-label">Opened compose</div>
          Filled in the compose form for you — take a look on the left.
        </div>
      );
    case "SHOW_SEARCH_RESULTS":
    case "FILTER_INBOX":
      return (
        <div className="action-card">
          <div className="action-label">
            {action.type === "SHOW_SEARCH_RESULTS" ? "Search results" : "Filtered inbox"} ({action.results.length})
          </div>
          {action.results.slice(0, 4).map((r: EmailSummary) => (
            <div key={r.id} className="mini-email-preview" onClick={() => openFromPreview(r.id)}>
              <div className="from">{r.from}</div>
              <div className="subject">{r.subject}</div>
            </div>
          ))}
          {action.results.length > 4 && (
            <div style={{ marginTop: 6, color: "var(--text-dim)" }}>+{action.results.length - 4} more in inbox</div>
          )}
          {action.results.length === 0 && <div style={{ color: "var(--text-dim)" }}>No matches found.</div>}
        </div>
      );
    case "OPEN_EMAIL":
      return (
        <div className="action-card">
          <div className="action-label">Opened email</div>
          <div className="mini-email-preview" onClick={() => openFromPreview(action.email.id)}>
            <div className="from">{action.email.from}</div>
            <div className="subject">{action.email.subject}</div>
          </div>
        </div>
      );
    case "PREFILL_REPLY":
      return (
        <div className="action-card">
          <div className="action-label">Pre-filled reply</div>
          Drafted a reply to {action.draft.to} — check the compose panel.
        </div>
      );
    default:
      return null;
  }
}
