import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { runAssistant } from "@/lib/aiTool";
import type { AssistantChatMessage, AssistantContext } from "@/lib/types";

export async function POST(req: NextRequest) {
  const tokens = getSession();
  if (!tokens) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const body = await req.json();
  const history: AssistantChatMessage[] = body.history || [];
  const context: AssistantContext = body.context || {
    currentView: "inbox",
    openEmail: null,
    activeFilters: null,
  };

  if (!history.length) {
    return NextResponse.json({ error: "history is required" }, { status: 400 });
  }

  try {
    const response = await runAssistant(history, context, tokens);
    return NextResponse.json(response);
  } catch (err: any) {
    console.error("Assistant error:", err);
    return NextResponse.json({ error: err.message || "Assistant failed" }, { status: 500 });
  }
}
