import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { revokeSessionToken, verifySessionToken } from "@/auth/session";
import { Student } from "@/server/domain/user";
import { UserRepository } from "@/server/repositories/user-repository";
import { AuthService } from "./auth-service";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/auth/session", () => ({ createSessionToken: vi.fn(() => "token"), revokeSessionToken: vi.fn(), verifySessionToken: vi.fn() }));

const appUser = { id: "u1", name: "Ann", email: "ann@example.com", role: "user" as const };

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(verifySessionToken).mockImplementation((token) => (token === "token" ? appUser : null));
});

describe("AuthService", () => {
  test("logs in with the right password and returns the session token", async () => {
    const hash = await bcrypt.hash("secret", 4);
    vi.spyOn(UserRepository.getInstance(), "findByEmail").mockResolvedValue(new Student("u1", "Ann", "ann@example.com", hash));
    const service = new AuthService();

    await expect(service.login("ann@example.com", "secret")).resolves.toBe("token");
    await expect(service.login("ann@example.com", "wrong")).rejects.toMatchObject({ status: 401 });
  });

  test("register rejects a taken email with 409", async () => {
    vi.spyOn(UserRepository.getInstance(), "findByEmail").mockResolvedValue(new Student("u1", "Ann", "ann@example.com", null));

    await expect(new AuthService().register("Ann", "ann@example.com", "secret")).rejects.toMatchObject({ status: 409 });
  });

  test("logout revokes the token for the whole process", () => {
    const service = new AuthService();
    expect(service.getCurrentUser("token")).toBeInstanceOf(Student);

    service.logout("token");

    expect(revokeSessionToken).toHaveBeenCalledWith("token");
  });

  test("no token means no user", () => {
    expect(new AuthService().getCurrentUser(undefined)).toBeNull();
  });
});
