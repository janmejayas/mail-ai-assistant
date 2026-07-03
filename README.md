# Mail AI Assistant

A Gmail-connected mail client with an AI co-pilot that **controls the UI directly** — it composes, sends, searches, filters, and navigates through natural language, rather than just replying in a chat box.

🚀 **Live Deployment**: [mail-ai-assistant-orcin.vercel.app](https://mail-ai-assistant-orcin.vercel.app/)

## Setup & running locally

### 1. Prerequisites
- Node.js 18+
- A Google Cloud project with the **Gmail API** enabled
- A **Gemini API key** (free at [aistudio.google.com](https://aistudio.google.com/app/apikey))

### 2. Google OAuth credentials
1. Go to [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → Credentials.
2. Create an **OAuth 2.0 Client ID** (type: Web application).
3. Add `http://localhost:3000/api/auth/google/callback` and `https://mail-ai-assistant-orcin.vercel.app/api/auth/google/callback` as authorized redirect URIs.
4. Enable the **Gmail API** for the project.
5. Add your Google account as a test user under the OAuth consent screen (while the app is in "Testing" mode).

### 3. Install & configure
```bash
npm install
cp .env.example .env.local
```
Fill in `.env.local`:
```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
SESSION_SECRET=some-long-random-string
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.0-flash
```

### 4. Run
```bash
npm run dev
```
Open `http://localhost:3000`, click **Connect Gmail**, authorize, and you're in.

### 5. Tests
```bash
npm test
```

---

## Architecture

```
app/
  page.tsx                  -> auth gate: LoginScreen or MailApp
  api/
    auth/google/            -> OAuth start + callback (sets signed cookie session)
    gmail/
      inbox/, sent/         -> list messages
      email/[id]/           -> full message detail (+ marks read)
      send/                 -> send a message
      search/               -> shared filter/search endpoint (used by UI *and* assistant)
    assistant/               -> the natural-language endpoint

lib/
  googleAuth.ts              -> OAuth2 client
  gmail.ts                   -> thin Gmail API wrapper (list/get/send, MIME parsing, query builder)
  aiTool.ts                  -> Gemini tool schema + dispatcher (THE core of "AI controls UI")
  session.ts                 -> JWT-signed httpOnly cookie session (holds Google tokens)
  types.ts                   -> shared types, including the AssistantAction union

context/
  MailContext.tsx             -> single source of truth for view/openEmail/filters/emails,
                                  exposed to both the mail UI and the assistant panel

components/
  MailApp.tsx                -> shell + polling loop for "real-time" sync
  Sidebar, EmailList, FilterBar, ComposeForm, EmailDetailView
  AssistantPanel.tsx          -> chat UI; applies AssistantAction results to MailContext
```

### How "AI controls the UI" actually works
1. The assistant panel sends the chat history + current `AssistantContext` (view, open email, active filters) to `POST /api/assistant`.
2. The server prompts **Gemini 1.5 Flash** with a tool schema (`compose_email`, `send_email`, `search_emails`, `filter_inbox`, `open_email`, `reply_to_current`) via native function-calling.
3. For each tool call the model makes, the server **executes it** (e.g. actually queries Gmail for `search_emails`) and converts the result into a typed `AssistantAction`.
4. The response (`{ reply, actions }`) is sent back to the client. `AssistantPanel` applies each action to `MailContext` — e.g. `SHOW_SEARCH_RESULTS` sets `inboxEmails` and switches the view to `inbox`, `OPEN_COMPOSE` pre-fills and opens the compose form (with a visible "AI filled" badge on each field).
5. Because the *same* `MailContext` state backs both manual UI actions and assistant actions, there's one code path for "user clicked filter" and "assistant said filter" — no UI logic duplication.

### Context awareness
`MailContext.getAssistantContext()` is read fresh on every message send, so "reply to this" resolves against whatever email is actually open in the detail view at that moment. The system prompt sent to OpenAI includes current view, open email metadata, and active filters, so the model can decide e.g. whether "reply to this" should call `reply_to_current` (email open) vs. ask for clarification (nothing open).

### Human-in-the-loop confirmation (bonus)
`send_email` never fires Gmail's send API directly from the tool executor — it returns a `SEND_EMAIL` action with `requiresConfirmation: true`. The assistant panel renders this as a confirm card (To/Subject/Body + Send/Cancel buttons) instead of applying it immediately. Only an explicit user click calls `/api/gmail/send`.

### Rich rendering in the assistant panel (bonus)
Search/filter/open actions render as inline `ActionCard`s with mini email previews (sender, subject) that are themselves clickable to jump to the full detail view — not just a text description of what happened.

---

## Trade-offs (given the time box)

| Decision | Why | What I'd do with more time |
|---|---|---|
| **Polling (20s) instead of Gmail Push/Pub-Sub** for "real-time" sync | Push notifications require a public HTTPS endpoint + a GCP Pub/Sub topic/subscription wired to a domain, which doesn't work for local dev and adds real infra to stand up for a take-home. Polling is transparent, testable locally, and gives the same UX (new-mail banner) without extra infra. | Wire actual Gmail `watch()` + Pub/Sub push to a deployed webhook, with polling as local-dev fallback. |
| **JWT-signed cookie session instead of a DB** | No DB dependency to stand up; tokens travel in an httpOnly, signed cookie. | Move to Mongo-backed sessions (my go-to stack) keyed by a random session id, enabling server-side revocation and multi-device session listing. |
| **Confirmation required for every `send_email`** | Safer default for an assistant with real send capability, and it's an explicit bonus criterion. | Add a user-level setting to allow "send without asking" for trusted recipients. |
| **Single Gmail account per session (no multi-account)** | Keeps OAuth/session model simple. | Support account switching via a list of linked accounts. |
| **No thread/conversation view** | Out of core scope given the time box; detail view shows a single message. | Group by `threadId` and render a collapsible thread, matching Gmail's UX. |
| **Plain-text compose only (no rich text/attachments)** | Matches the "To, Subject, Body at minimum" requirement; keeps MIME building simple (`lib/gmail.ts`). | Add a rich-text editor and multipart MIME with attachments. |

## What I'd improve with more time
- Real Gmail Push notifications (Pub/Sub) instead of polling, once deployed to a public URL.
- Thread view with reply-chain rendering.
- Streaming assistant responses (tokens + actions as they arrive) instead of waiting for the full completion.
- Attachments support (upload + download).
- Optimistic UI updates for send/mark-as-read instead of waiting on the round trip.
- E2E tests (Playwright) covering the "assistant fills compose form" and "assistant filters inbox" flows, on top of the current unit tests for the query-builder.

## Screenshots / demo

### 1. Main Dashboard
![Main Dashboard](public/screenshot.png)
The main Mail AI Assistant interface featuring the Inbox on the left and the AI Co-pilot panel on the right, providing direct control of the mail client through chat.

### 2. Natural Language Inbox Search & Filtering
![Natural Language Search](public/inbox_search_filtering.png)
The AI assistant processes natural language requests (e.g. *"Show me emails from the last 10 days"*) to dynamically query and filter the active inbox view.

### 3. Interactive Action Cards
![Action Cards](public/search_action_card.png)
Assistant actions (like searches or filters) render as rich interactive cards containing quick previews and actionable items in the chat history.

### 4. Reading Emails & Context Awareness
![Reading Emails](public/email_detail_view.png)
The assistant tracks active view context (such as the open email detail view) so that follow-up requests like *"Reply to this"* automatically reference the open email.

### 5. Compose Modal & Draft Generation
![Compose Modal](public/compose_reply.png)
The AI opens the standard compose dialog and auto-fills fields (To, Subject, Body) based on the user's intent or current thread details.

### 6. Human-in-the-Loop Send Confirmation
![Send Confirmation](public/send_confirmation.png)
For security and control, sending an email triggers a confirmation card in the assistant panel. The email is only dispatched after explicit user approval.
