import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { listMessages } from "@/lib/gmail";

export async function GET(req: NextRequest) {
  const tokens = getSession();
  if (!tokens) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const maxResults = Number(req.nextUrl.searchParams.get("maxResults") || 25);

  try {
    const results = await listMessages(tokens, { labelIds: ["SENT"], maxResults });
    return NextResponse.json({ emails: results });
  } catch (err: any) {
    console.error("Sent fetch error:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch sent mail" }, { status: 500 });
  }
}
