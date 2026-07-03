import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { buildGmailQuery, listMessages } from "@/lib/gmail";
import type { EmailFilters } from "@/lib/types";

export async function POST(req: NextRequest) {
  const tokens = getSession();
  if (!tokens) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const filters: EmailFilters = await req.json();

  try {
    const query = buildGmailQuery(filters);
    const results = await listMessages(tokens, { labelIds: ["INBOX"], query, maxResults: 25 });
    return NextResponse.json({ emails: results, filters });
  } catch (err: any) {
    console.error("Search error:", err);
    return NextResponse.json({ error: err.message || "Search failed" }, { status: 500 });
  }
}
