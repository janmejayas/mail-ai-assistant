import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { sendMessage } from "@/lib/gmail";

export async function POST(req: NextRequest) {
  const tokens = getSession();
  if (!tokens) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const body = await req.json();
  const { to, subject, body: content, inReplyTo, threadId } = body;

  if (!to || !subject || !content) {
    return NextResponse.json({ error: "to, subject, and body are required" }, { status: 400 });
  }

  try {
    const result = await sendMessage(tokens, { to, subject, body: content, inReplyTo, threadId });
    return NextResponse.json({ ok: true, id: result.id });
  } catch (err: any) {
    console.error("Send error:", err);
    return NextResponse.json({ error: err.message || "Failed to send email" }, { status: 500 });
  }
}
