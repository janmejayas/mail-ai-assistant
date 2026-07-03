"use client";

import { useState } from "react";
import { useMail } from "@/context/MailContext";
import type { EmailFilters } from "@/lib/types";

export default function FilterBar() {
  const { setInboxEmails, setActiveFilters, activeFilters } = useMail();
  const [keyword, setKeyword] = useState("");
  const [sender, setSender] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(false);

  async function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    const filters: EmailFilters = { keyword: keyword || undefined, sender: sender || undefined, unreadOnly };
    setLoading(true);
    try {
      const res = await fetch("/api/gmail/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(filters),
      });
      const data = await res.json();
      if (res.ok) {
        setInboxEmails(data.emails);
        setActiveFilters(filters);
      }
    } finally {
      setLoading(false);
    }
  }

  function clearFilters() {
    setKeyword("");
    setSender("");
    setUnreadOnly(false);
    setActiveFilters(null);
  }

  return (
    <form className="filter-bar" onSubmit={applyFilters}>
      <input
        placeholder="Keyword..."
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
      />
      <input
        placeholder="From..."
        value={sender}
        onChange={(e) => setSender(e.target.value)}
      />
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-dim)" }}>
        <input
          type="checkbox"
          checked={unreadOnly}
          onChange={(e) => setUnreadOnly(e.target.checked)}
          style={{ width: "auto" }}
        />
        Unread only
      </label>
      <button type="submit" disabled={loading}>
        {loading ? "Filtering..." : "Apply"}
      </button>
      {activeFilters && (
        <button type="button" onClick={clearFilters}>
          Clear
        </button>
      )}
    </form>
  );
}
