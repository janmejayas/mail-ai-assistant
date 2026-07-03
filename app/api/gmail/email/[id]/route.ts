import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getMessage, markAsRead } from "@/lib/gmail";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const tokens = getSession();
  if (!tokens) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const email = await getMessage(tokens, params.id);
    if (email.unread) {
      // fire and forget
      markAsRead(tokens, params.id).catch(() => {});
    }
    return NextResponse.json({ email });
  } catch (err: any) {
    console.error("Email fetch error:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch email" }, { status: 500 });
  }
}
