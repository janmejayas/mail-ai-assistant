import { google, gmail_v1 } from "googleapis";
import type { Credentials } from "google-auth-library";
import { getAuthenticatedClient } from "./googleAuth";
import type { EmailDetail, EmailFilters, EmailSummary } from "./types";

function getGmailClient(tokens: Credentials) {
  const auth = getAuthenticatedClient(tokens);
  return google.gmail({ version: "v1", auth });
}

function headerValue(headers: gmail_v1.Schema$MessagePartHeader[] | undefined, name: string) {
  return headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || "";
}

function toSummary(msg: gmail_v1.Schema$Message): EmailSummary {
  const headers = msg.payload?.headers || [];
  return {
    id: msg.id!,
    threadId: msg.threadId!,
    from: headerValue(headers, "From"),
    to: headerValue(headers, "To"),
    subject: headerValue(headers, "Subject") || "(no subject)",
    preview: msg.snippet || "",
    date: headerValue(headers, "Date") || new Date().toISOString(),
    unread: (msg.labelIds || []).includes("UNREAD"),
    labelIds: msg.labelIds || [],
  };
}

function decodeBase64Url(data: string) {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8");
}

function extractBody(payload: gmail_v1.Schema$MessagePart | undefined): { text: string; html?: string } {
  if (!payload) return { text: "" };

  if (payload.body?.data && payload.mimeType === "text/plain") {
    return { text: decodeBase64Url(payload.body.data) };
  }

  let text = "";
  let html = "";

  if (payload.parts) {
    for (const part of payload.parts) {
      if (part.mimeType === "text/plain" && part.body?.data) {
        text += decodeBase64Url(part.body.data);
      } else if (part.mimeType === "text/html" && part.body?.data) {
        html += decodeBase64Url(part.body.data);
      } else if (part.parts) {
        const nested = extractBody(part);
        text += nested.text;
        html += nested.html || "";
      }
    }
  } else if (payload.body?.data) {
    text = decodeBase64Url(payload.body.data);
  }

  return { text, html: html || undefined };
}

/**
 * Builds a Gmail search query string from our structured filter object.
 * This lets both the UI filter bar and the AI assistant share one code path.
 */
export function buildGmailQuery(filters: EmailFilters): string {
  const parts: string[] = [];
  if (filters.keyword) parts.push(filters.keyword);
  if (filters.sender) parts.push(`from:${filters.sender}`);
  if (filters.unreadOnly) parts.push("is:unread");
  if (filters.dateFrom) parts.push(`after:${filters.dateFrom.replace(/-/g, "/")}`);
  if (filters.dateTo) parts.push(`before:${filters.dateTo.replace(/-/g, "/")}`);
  return parts.join(" ");
}

export async function listMessages(
  tokens: Credentials,
  opts: { labelIds?: string[]; query?: string; maxResults?: number }
): Promise<EmailSummary[]> {
  const gmail = getGmailClient(tokens);
  const listRes = await gmail.users.messages.list({
    userId: "me",
    labelIds: opts.labelIds,
    q: opts.query,
    maxResults: opts.maxResults ?? 25,
  });

  const ids = listRes.data.messages || [];
  if (ids.length === 0) return [];

  // Fetch metadata for each message in parallel (batched to be gentle on rate limits)
  const summaries = await Promise.all(
    ids.map(async (m) => {
      const msg = await gmail.users.messages.get({
        userId: "me",
        id: m.id!,
        format: "metadata",
        metadataHeaders: ["From", "To", "Subject", "Date"],
      });
      return toSummary(msg.data);
    })
  );

  return summaries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export async function getMessage(tokens: Credentials, id: string): Promise<EmailDetail> {
  const gmail = getGmailClient(tokens);
  const msg = await gmail.users.messages.get({ userId: "me", id, format: "full" });
  const summary = toSummary(msg.data);
  const { text, html } = extractBody(msg.data.payload);
  return { ...summary, body: text, bodyHtml: html };
}

export async function markAsRead(tokens: Credentials, id: string) {
  const gmail = getGmailClient(tokens);
  await gmail.users.messages.modify({
    userId: "me",
    id,
    requestBody: { removeLabelIds: ["UNREAD"] },
  });
}

function buildRawMessage(opts: {
  to: string;
  subject: string;
  body: string;
  from?: string;
  inReplyTo?: string;
  threadId?: string;
}) {
  const headers = [
    `To: ${opts.to}`,
    `Subject: ${opts.subject}`,
    "Content-Type: text/plain; charset=utf-8",
    "MIME-Version: 1.0",
  ];
  if (opts.inReplyTo) {
    headers.push(`In-Reply-To: ${opts.inReplyTo}`);
    headers.push(`References: ${opts.inReplyTo}`);
  }
  const message = `${headers.join("\r\n")}\r\n\r\n${opts.body}`;
  return Buffer.from(message).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sendMessage(
  tokens: Credentials,
  opts: { to: string; subject: string; body: string; inReplyTo?: string; threadId?: string }
) {
  const gmail = getGmailClient(tokens);
  const raw = buildRawMessage(opts);
  const res = await gmail.users.messages.send({
    userId: "me",
    requestBody: { raw, threadId: opts.threadId },
  });
  return res.data;
}

export async function getUserEmail(tokens: Credentials): Promise<string> {
  const gmail = getGmailClient(tokens);
  const profile = await gmail.users.getProfile({ userId: "me" });
  return profile.data.emailAddress || "";
}
