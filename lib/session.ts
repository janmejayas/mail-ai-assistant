import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import type { Credentials } from "google-auth-library";

const COOKIE_NAME = "mail_session";
const SECRET = process.env.SESSION_SECRET || "dev-secret-change-me";

/**
 * We store the Google OAuth token set inside a signed JWT cookie.
 * Trade-off: this avoids needing a database for session storage (fast to
 * build, zero infra), at the cost of not being able to revoke sessions
 * server-side or store larger session state. For a production app this
 * would move to a DB-backed session (e.g. Mongo) keyed by a random session id.
 */
export function saveSession(tokens: Credentials) {
  const token = jwt.sign(tokens, SECRET, { expiresIn: "30d" });
  cookies().set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function getSession(): Credentials | null {
  const raw = cookies().get(COOKIE_NAME)?.value;
  if (!raw) return null;
  try {
    return jwt.verify(raw, SECRET) as Credentials;
  } catch {
    return null;
  }
}

export function clearSession() {
  cookies().delete(COOKIE_NAME);
}
