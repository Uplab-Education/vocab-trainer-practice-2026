import "server-only";

import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { AppUser } from "./users";
import { redirect } from "next/navigation";

const cookieName = "vocab_trainer_session";
export const sessionCookieName = cookieName;
const maxAgeSeconds = 60 * 60 * 24 * 7;

function getSecret() {
  return process.env.AUTH_SECRET ?? "local-development-secret-change-me";
}

function encodeBase64Url(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodeBase64Url(value: string) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(payload: string) {
  return crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

export function createSessionToken(user: AppUser) {
  const expiresAt = Date.now() + maxAgeSeconds * 1000;
  const payload = encodeBase64Url(JSON.stringify({ user, expiresAt }));
  return `${payload}.${sign(payload)}`;
}

/*The token is stateless, so logout puts it on this revocation list. Next bundles pages and route handlers
  separately, each with its own copy of this module, so the list lives on globalThis: one list per process
  for the ApiServer (AuthService), the pages (getCurrentUser, requireAuth) and the Server Actions*/
const revokedTokensKey = Symbol.for("vocab-trainer.revoked-session-tokens");
const processGlobal = globalThis as typeof globalThis & { [revokedTokensKey]?: Set<string> };
const revokedTokens = (processGlobal[revokedTokensKey] ??= new Set<string>());

export function revokeSessionToken(token: string) {
  revokedTokens.add(token);
  /*An expired token is rejected by its own check anyway, so the list keeps only live tokens*/
  for (const revoked of revokedTokens) {
    if (!readSessionToken(revoked)) {
      revokedTokens.delete(revoked);
    }
  }
}

export function verifySessionToken(token: string | undefined) {
  if (!token || revokedTokens.has(token)) {
    return null;
  }
  return readSessionToken(token);
}

/*Signature and expiry only*/
function readSessionToken(token: string) {
  const [payload, signature] = token.split(".");

  if (!payload || !signature || sign(payload) !== signature) {
    return null;
  }

  try {
    const parsed = JSON.parse(decodeBase64Url(payload)) as {
      user: AppUser;
      expiresAt: number;
    };

    if (!parsed.expiresAt || parsed.expiresAt < Date.now()) {
      return null;
    }

    return parsed.user;
  } catch {
    return null;
  }
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(cookieName)?.value);
}

export async function setSessionCookie(user: AppUser) {
  await setSessionTokenCookie(createSessionToken(user));
}

/*For a token that is already issued, for example by the AuthService of the course ApiServer*/
export async function setSessionTokenCookie(token: string) {
  const cookieStore = await cookies();

  cookieStore.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(cookieName);
}

export async function requireAuth() {
  const user = await getCurrentUser();
  
  if (!user) {
    redirect("/login");
  }
  
  return user;
}