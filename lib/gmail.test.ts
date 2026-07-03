import { describe, it, expect } from "vitest";
import { buildGmailQuery } from "./gmail";

describe("buildGmailQuery", () => {
  it("returns empty string for no filters", () => {
    expect(buildGmailQuery({})).toBe("");
  });

  it("includes keyword", () => {
    expect(buildGmailQuery({ keyword: "invoice" })).toBe("invoice");
  });

  it("includes sender as from: qualifier", () => {
    expect(buildGmailQuery({ sender: "sarah@example.com" })).toBe("from:sarah@example.com");
  });

  it("includes unread qualifier", () => {
    expect(buildGmailQuery({ unreadOnly: true })).toBe("is:unread");
  });

  it("converts ISO dates to Gmail slash format for after/before", () => {
    expect(buildGmailQuery({ dateFrom: "2026-06-20", dateTo: "2026-07-01" })).toBe(
      "after:2026/06/20 before:2026/07/01"
    );
  });

  it("combines multiple filters into a single query string", () => {
    const q = buildGmailQuery({
      keyword: "project update",
      sender: "sarah@example.com",
      unreadOnly: true,
      dateFrom: "2026-06-20",
    });
    expect(q).toBe("project update from:sarah@example.com is:unread after:2026/06/20");
  });
});
