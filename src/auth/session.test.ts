import { describe, expect, test, vi } from "vitest";
import { createSessionToken, revokeSessionToken, verifySessionToken } from "./session";

vi.mock("server-only", () => ({}));

const user = { id: "u1", name: "Ann", email: "ann@example.com", role: "admin" as const };

describe("session token", () => {
  test("a signed token gives its user, a changed one gives nothing", () => {
    const token = createSessionToken(user);

    expect(verifySessionToken(token)).toEqual(user);
    expect(verifySessionToken(`${token}x`)).toBeNull();
  });

  test("a revoked token stops working everywhere, other tokens keep working", () => {
    const revoked = createSessionToken(user);
    const other = createSessionToken({ ...user, id: "u2" });

    revokeSessionToken(revoked);

    expect(verifySessionToken(revoked)).toBeNull();
    expect(verifySessionToken(other)).toMatchObject({ id: "u2" });
  });
});
