export interface EmailSummary {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  preview: string;
  date: string; // ISO string
  unread: boolean;
  labelIds: string[];
}

export interface EmailDetail extends EmailSummary {
  body: string; // plain text body
  bodyHtml?: string;
}

export type MailView = "inbox" | "sent" | "compose" | "detail";

export interface EmailFilters {
  keyword?: string;
  sender?: string;
  unreadOnly?: boolean;
  dateFrom?: string; // ISO date
  dateTo?: string; // ISO date
}

export interface ComposeDraft {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string; // message id, if this is a reply
  threadId?: string;
}

// --- Assistant / tool-calling types ---

export type AssistantAction =
  | { type: "OPEN_COMPOSE"; draft: Partial<ComposeDraft> }
  | { type: "SEND_EMAIL"; draft: ComposeDraft; requiresConfirmation: boolean }
  | { type: "SHOW_SEARCH_RESULTS"; filters: EmailFilters; results: EmailSummary[] }
  | { type: "OPEN_EMAIL"; email: EmailDetail }
  | { type: "FILTER_INBOX"; filters: EmailFilters; results: EmailSummary[] }
  | { type: "PREFILL_REPLY"; draft: ComposeDraft }
  | { type: "SWITCH_VIEW"; view: MailView };

export interface AssistantContext {
  currentView: MailView;
  openEmail: EmailDetail | null;
  activeFilters: EmailFilters | null;
}

export interface AssistantChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantResponse {
  reply: string;
  actions: AssistantAction[];
}
