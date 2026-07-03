import {
  GoogleGenerativeAI,
  FunctionDeclaration,
  SchemaType,
  Tool,
} from "@google/generative-ai";
import type { Credentials } from "google-auth-library";
import { buildGmailQuery, getMessage, listMessages, sendMessage } from "./gmail";
import type {
  AssistantAction,
  AssistantChatMessage,
  AssistantContext,
  AssistantResponse,
  EmailFilters,
} from "./types";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

/**
 * Tool / function declarations exposed to Gemini.
 * Each maps 1:1 to a UI action — Gemini picks which to call based on the
 * user's natural language request; we execute server-side and convert the
 * result into a typed AssistantAction the frontend applies to MailContext.
 */
const tools: FunctionDeclaration[] = [
  {
    name: "compose_email",
    description:
      "Open the compose view and pre-fill the To, Subject, and/or Body fields. Use this when the user wants to draft an email but has NOT explicitly said to send it, or when confirmation is needed before sending.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        to: { type: SchemaType.STRING, description: "Recipient email address" },
        subject: { type: SchemaType.STRING, description: "Email subject" },
        body: { type: SchemaType.STRING, description: "Email body text" },
      },
    },
  },
  {
    name: "send_email",
    description:
      "Send an email immediately via Gmail. Use when the user clearly wants the email sent now (e.g. 'send an email to...'). To, subject, and body are all required.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        to: { type: SchemaType.STRING, description: "Recipient email address" },
        subject: { type: SchemaType.STRING, description: "Email subject" },
        body: { type: SchemaType.STRING, description: "Email body text" },
      },
      required: ["to", "subject", "body"],
    },
  },
  {
    name: "search_emails",
    description:
      "Search the user's inbox by keyword, sender, date range, and/or unread status, and display the results in the main UI. Use for requests like 'show me emails from the last 10 days' or 'find the email from Sarah about the project update'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        keyword: { type: SchemaType.STRING, description: "Free-text keyword to search for in subject/body" },
        sender: { type: SchemaType.STRING, description: "Sender name or email address" },
        unreadOnly: { type: SchemaType.BOOLEAN, description: "Whether to show only unread emails" },
        dateFrom: { type: SchemaType.STRING, description: "ISO date YYYY-MM-DD, inclusive lower bound" },
        dateTo: { type: SchemaType.STRING, description: "ISO date YYYY-MM-DD, inclusive upper bound" },
      },
    },
  },
  {
    name: "filter_inbox",
    description:
      "Apply a filter to the inbox view (e.g. 'show only unread emails from this week'). Similar to search_emails but scoped specifically to the inbox filter bar.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        keyword: { type: SchemaType.STRING, description: "Free-text keyword" },
        sender: { type: SchemaType.STRING, description: "Sender name or email" },
        unreadOnly: { type: SchemaType.BOOLEAN, description: "Unread only flag" },
        dateFrom: { type: SchemaType.STRING, description: "ISO date lower bound" },
        dateTo: { type: SchemaType.STRING, description: "ISO date upper bound" },
      },
    },
  },
  {
    name: "open_email",
    description:
      "Open a specific email in the detail view. Use for requests like 'open the latest email from David' or 'open that email about the invoice'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        sender: { type: SchemaType.STRING, description: "Sender to match, if the user specified one" },
        keyword: { type: SchemaType.STRING, description: "Keyword to match in subject, if specified" },
        mostRecent: { type: SchemaType.BOOLEAN, description: "Whether to pick the most recent match (default true)" },
      },
    },
  },
  {
    name: "reply_to_current",
    description:
      "Pre-fill a reply to the email that is CURRENTLY OPEN in the detail view. Only use this when the assistant context indicates an email is open and the user says something like 'reply to this' or 'respond and say...'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        body: { type: SchemaType.STRING, description: "The reply body text to pre-fill" },
      },
      required: ["body"],
    },
  },
];

const geminiTools: Tool[] = [{ functionDeclarations: tools }];

function buildSystemPrompt(context: AssistantContext): string {
  return `You are the AI co-pilot embedded in a mail client. You do not just answer questions in chat — you control the UI by calling tools. Always prefer calling a tool over describing what you would do.

Current UI context:
- Current view: ${context.currentView}
- Open email: ${
    context.openEmail
      ? `id=${context.openEmail.id}, from=${context.openEmail.from}, subject="${context.openEmail.subject}"`
      : "none"
  }
- Active filters: ${context.activeFilters ? JSON.stringify(context.activeFilters) : "none"}

Rules:
- If the user asks to send an email but you are missing to/subject/body, call compose_email with whatever fields you have and ask for the rest in your reply.
- If the user says "reply to this" or similar and there IS an open email in context, use reply_to_current, not compose_email.
- For relative dates like "last 10 days" or "this week", compute actual ISO dates yourself based on today's date: ${new Date().toISOString().slice(0, 10)}.
- Keep your text reply short and conversational — the UI update IS the main response.`;
}

async function executeTool(
  name: string,
  args: Record<string, any>,
  tokens: Credentials,
  context: AssistantContext
): Promise<AssistantAction> {
  switch (name) {
    case "compose_email": {
      return { type: "OPEN_COMPOSE", draft: { to: args.to, subject: args.subject, body: args.body } };
    }
    case "send_email": {
      return {
        type: "SEND_EMAIL",
        draft: { to: args.to, subject: args.subject, body: args.body },
        requiresConfirmation: true, // human-in-the-loop: UI shows a confirm step before actually calling /api/gmail/send
      };
    }
    case "search_emails":
    case "filter_inbox": {
      const filters: EmailFilters = {
        keyword: args.keyword,
        sender: args.sender,
        unreadOnly: args.unreadOnly,
        dateFrom: args.dateFrom,
        dateTo: args.dateTo,
      };
      const query = buildGmailQuery(filters);
      const results = await listMessages(tokens, { labelIds: ["INBOX"], query, maxResults: 25 });
      return name === "search_emails"
        ? { type: "SHOW_SEARCH_RESULTS", filters, results }
        : { type: "FILTER_INBOX", filters, results };
    }
    case "open_email": {
      const filters: EmailFilters = { sender: args.sender, keyword: args.keyword };
      const query = buildGmailQuery(filters);
      const results = await listMessages(tokens, { labelIds: ["INBOX"], query, maxResults: 5 });
      if (results.length === 0) throw new Error("No matching email found");
      const target = results[0]; // already sorted newest-first
      const detail = await getMessage(tokens, target.id);
      return { type: "OPEN_EMAIL", email: detail };
    }
    case "reply_to_current": {
      if (!context.openEmail) throw new Error("No email is currently open to reply to");
      const replySubject = context.openEmail.subject.startsWith("Re:")
        ? context.openEmail.subject
        : `Re: ${context.openEmail.subject}`;
      return {
        type: "PREFILL_REPLY",
        draft: {
          to: context.openEmail.from,
          subject: replySubject,
          body: args.body,
          inReplyTo: context.openEmail.id,
          threadId: context.openEmail.threadId,
        },
      };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function runAssistant(
  history: AssistantChatMessage[],
  context: AssistantContext,
  tokens: Credentials
): Promise<AssistantResponse> {
  const model = genAI.getGenerativeModel({
    model: MODEL,
    tools: geminiTools,
    systemInstruction: buildSystemPrompt(context),
  });

  // Convert our chat history to Gemini format (role: "user" | "model")
  let geminiHistory = history.slice(0, -1).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  // Gemini chat history MUST start with a 'user' message
  const firstUserIdx = geminiHistory.findIndex((m) => m.role === "user");
  if (firstUserIdx !== -1) {
    geminiHistory = geminiHistory.slice(firstUserIdx);
  } else {
    geminiHistory = [];
  }

  const chat = model.startChat({ history: geminiHistory });

  // The last message in history is the current user message
  const lastMessage = history[history.length - 1];
  const result = await chat.sendMessage(lastMessage.content);
  const response = result.response;

  const actions: AssistantAction[] = [];
  let replyText = "";

  // Gemini may return multiple candidates with function calls or text
  for (const candidate of response.candidates || []) {
    for (const part of candidate.content?.parts || []) {
      if (part.functionCall) {
        try {
          const action = await executeTool(
            part.functionCall.name,
            (part.functionCall.args as Record<string, any>) || {},
            tokens,
            context
          );
          actions.push(action);
        } catch (err: any) {
          actions.push({ type: "SWITCH_VIEW", view: context.currentView });
          replyText += `\n(I couldn't complete that: ${err.message})`;
        }
      } else if (part.text) {
        replyText += part.text;
      }
    }
  }

  return {
    reply: replyText.trim() || (actions.length ? "Done." : "I'm not sure how to help with that."),
    actions,
  };
}
