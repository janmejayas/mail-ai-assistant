"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { MailProvider, useMail } from "@/context/MailContext";
import Sidebar from "@/components/Sidebar";
import FilterBar from "@/components/FilterBar";
import EmailList from "@/components/EmailList";
import ComposeForm from "@/components/ComposeForm";
import EmailDetailView from "@/components/EmailDetailView";
import AssistantPanel from "@/components/AssistantPanel";

const POLL_INTERVAL_MS = 20000; // trade-off: polling instead of Gmail Push/Pub-Sub, see README

function MailAppInner() {
  const { view, inboxEmails, setInboxEmails, sentEmails, setSentEmails, activeFilters } = useMail();
  const [loading, setLoading] = useState(true);
  const [newCount, setNewCount] = useState(0);
  const knownIds = useRef<Set<string>>(new Set());

  const fetchInbox = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      try {
        const res = await fetch("/api/gmail/inbox");
        const data = await res.json();
        if (res.ok) {
          if (opts?.silent && knownIds.current.size > 0) {
            const freshNewOnes = data.emails.filter((e: any) => !knownIds.current.has(e.id));
            if (freshNewOnes.length > 0) setNewCount((c) => c + freshNewOnes.length);
          }
          data.emails.forEach((e: any) => knownIds.current.add(e.id));
          setInboxEmails(data.emails);
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [setInboxEmails]
  );

  const fetchSent = useCallback(async () => {
    const res = await fetch("/api/gmail/sent");
    const data = await res.json();
    if (res.ok) setSentEmails(data.emails);
  }, [setSentEmails]);

  useEffect(() => {
    fetchInbox();
    fetchSent();
  }, [fetchInbox, fetchSent]);

  // Real-time-ish sync: poll the inbox for new mail without a manual refresh.
  useEffect(() => {
    const interval = setInterval(() => {
      // Only silently re-poll the unfiltered inbox; don't clobber active AI/UI filters
      if (!activeFilters) fetchInbox({ silent: true });
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchInbox, activeFilters]);

  function refreshNow() {
    setNewCount(0);
    fetchInbox();
  }

  return (
    <div className="app-shell">
      <Sidebar />

      <div className="main-panel">
        {view === "inbox" && (
          <>
            <div className="main-header">
              <h2>Inbox {activeFilters && <span style={{ color: "var(--text-dim)", fontWeight: 400, fontSize: 13 }}>(filtered)</span>}</h2>
              {newCount > 0 && (
                <button className="btn-secondary" onClick={refreshNow}>
                  {newCount} new email{newCount > 1 ? "s" : ""} — refresh
                </button>
              )}
            </div>
            <FilterBar />
            {loading ? <div className="empty-state">Loading inbox...</div> : <EmailList emails={inboxEmails} />}
          </>
        )}

        {view === "sent" && (
          <>
            <div className="main-header">
              <h2>Sent</h2>
            </div>
            <EmailList emails={sentEmails} />
          </>
        )}

        {view === "compose" && (
          <>
            <div className="main-header">
              <h2>New Message</h2>
            </div>
            <ComposeForm />
          </>
        )}

        {view === "detail" && (
          <>
            <div className="main-header">
              <h2>Message</h2>
            </div>
            <EmailDetailView />
          </>
        )}
      </div>

      <AssistantPanel />
    </div>
  );
}

export default function MailApp() {
  return (
    <MailProvider>
      <MailAppInner />
    </MailProvider>
  );
}
