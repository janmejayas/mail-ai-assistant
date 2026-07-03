"use client";

import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import type {
  AssistantContext,
  ComposeDraft,
  EmailDetail,
  EmailFilters,
  EmailSummary,
  MailView,
} from "@/lib/types";

interface MailContextShape {
  view: MailView;
  setView: (v: MailView) => void;

  inboxEmails: EmailSummary[];
  setInboxEmails: (e: EmailSummary[]) => void;
  sentEmails: EmailSummary[];
  setSentEmails: (e: EmailSummary[]) => void;

  openEmail: EmailDetail | null;
  setOpenEmail: (e: EmailDetail | null) => void;

  activeFilters: EmailFilters | null;
  setActiveFilters: (f: EmailFilters | null) => void;

  composeDraft: ComposeDraft | null;
  setComposeDraft: (d: ComposeDraft | null) => void;

  lastAiFilledFields: Set<string>;
  setLastAiFilledFields: (s: Set<string>) => void;

  getAssistantContext: () => AssistantContext;
}

const MailContext = createContext<MailContextShape | null>(null);

export function MailProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<MailView>("inbox");
  const [inboxEmails, setInboxEmails] = useState<EmailSummary[]>([]);
  const [sentEmails, setSentEmails] = useState<EmailSummary[]>([]);
  const [openEmail, setOpenEmail] = useState<EmailDetail | null>(null);
  const [activeFilters, setActiveFilters] = useState<EmailFilters | null>(null);
  const [composeDraft, setComposeDraft] = useState<ComposeDraft | null>(null);
  const [lastAiFilledFields, setLastAiFilledFields] = useState<Set<string>>(new Set());

  const getAssistantContext = useCallback((): AssistantContext => {
    return { currentView: view, openEmail, activeFilters };
  }, [view, openEmail, activeFilters]);

  return (
    <MailContext.Provider
      value={{
        view,
        setView,
        inboxEmails,
        setInboxEmails,
        sentEmails,
        setSentEmails,
        openEmail,
        setOpenEmail,
        activeFilters,
        setActiveFilters,
        composeDraft,
        setComposeDraft,
        lastAiFilledFields,
        setLastAiFilledFields,
        getAssistantContext,
      }}
    >
      {children}
    </MailContext.Provider>
  );
}

export function useMail() {
  const ctx = useContext(MailContext);
  if (!ctx) throw new Error("useMail must be used within MailProvider");
  return ctx;
}
