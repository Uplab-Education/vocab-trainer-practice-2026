import { beforeEach, describe, expect, test, vi } from "vitest";
import { AuthenticationHandler, TeacherRoleHandler, WordSetAccessHandler } from "@/server/access/handlers";
import { Student } from "@/server/domain/user";
import { WordSet } from "@/server/domain/word-set";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import { AuthService } from "@/server/services/auth-service";
import { ServiceManager } from "@/server/services/service-manager";
import { TrainingService } from "@/server/services/training-service";
import { ApiServer } from "./api-server";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/auth/session", () => ({ createSessionToken: vi.fn(), verifySessionToken: vi.fn() }));

const SESSION_ID = "6f0e3f3e-0c0a-4a0e-9a5e-1d0c9b1f2a3b";
const student = new Student("u1", "Ann", "ann@example.com", null);

function createServer() {
  const authService = new AuthService();
  const accessChain = new AuthenticationHandler();
  accessChain.setNext(new WordSetAccessHandler());
  const teacherChain = new AuthenticationHandler();
  teacherChain.setNext(new TeacherRoleHandler());
  const training = new TrainingService(student);

  const server = new ApiServer({
    authService,
    accessChain,
    teacherChain,
    createServices: () => {
      const services = new ServiceManager();
      services.register(authService);
      services.register(training);
      return services;
    },
  });
  return { server, authService, training };
}

function signedIn(authService: AuthService) {
  vi.spyOn(authService, "getCurrentUser").mockReturnValue(student);
}

describe("ApiServer", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test("answers 401 without a session", async () => {
    const { server, authService } = createServer();
    vi.spyOn(authService, "getCurrentUser").mockReturnValue(null);

    const response = await server.handleRequest({ method: "GET", path: "/training/progress", body: null, token: undefined });

    expect(response).toEqual({ status: 401, body: { error: "Unauthorized" } });
  });

  test("answers 404 for an unknown path and 405 for a wrong method", async () => {
    const { server } = createServer();

    const unknown = await server.handleRequest({ method: "GET", path: "/nothing", body: null, token: undefined });
    const wrongMethod = await server.handleRequest({ method: "DELETE", path: "/training/progress", body: null, token: undefined });

    expect(unknown.status).toBe(404);
    expect(wrongMethod.status).toBe(405);
  });

  test("starts a session through the training service and checks the word set in the chain", async () => {
    const { server, authService, training } = createServer();
    signedIn(authService);
    vi.spyOn(WordSetRepository.getInstance(), "findById").mockResolvedValue(new WordSet("set", "Set", null, []));
    const startSession = vi.spyOn(training, "startSession").mockResolvedValue(SESSION_ID);

    const response = await server.handleRequest({
      method: "POST",
      path: "/training/sessions",
      body: { wordSetId: "set", mode: "QUIZ", direction: "EN_UA" },
      token: "token",
    });

    expect(response).toEqual({ status: 201, body: { sessionId: SESSION_ID } });
    expect(startSession).toHaveBeenCalledWith("set", "QUIZ", "EN_UA");
  });

  test("answers 404 when the word set of the request does not exist", async () => {
    const { server, authService } = createServer();
    signedIn(authService);
    vi.spyOn(WordSetRepository.getInstance(), "findById").mockResolvedValue(null);

    const response = await server.handleRequest({
      method: "POST",
      path: "/training/sessions",
      body: { wordSetId: "missing", mode: "QUIZ", direction: "EN_UA" },
      token: "token",
    });

    expect(response.status).toBe(404);
  });

  test("answers 400 for an invalid body", async () => {
    const { server, authService } = createServer();
    signedIn(authService);

    const response = await server.handleRequest({
      method: "POST",
      path: `/training/sessions/${SESSION_ID}/answers`,
      body: { answer: "" },
      token: "token",
    });

    expect(response.status).toBe(400);
  });

  test("answers 404 for a session id that is not a uuid", async () => {
    const { server, authService } = createServer();
    signedIn(authService);

    const response = await server.handleRequest({ method: "GET", path: "/training/sessions/abc/question", body: null, token: "token" });

    expect(response.status).toBe(404);
  });

  test("submits an answer and returns the result of the service", async () => {
    const { server, authService, training } = createServer();
    signedIn(authService);
    const submitAnswer = vi.spyOn(training, "submitAnswer").mockResolvedValue({ isCorrect: true, correctAnswer: "яблуко" });

    const response = await server.handleRequest({
      method: "POST",
      path: `/training/sessions/${SESSION_ID}/answers`,
      body: { answer: "яблуко" },
      token: "token",
    });

    expect(response).toEqual({ status: 200, body: { isCorrect: true, correctAnswer: "яблуко" } });
    expect(submitAnswer).toHaveBeenCalledWith(SESSION_ID, "яблуко");
  });

  test("answers 204 without a body for next and restart", async () => {
    const { server, authService, training } = createServer();
    signedIn(authService);
    vi.spyOn(training, "nextQuestion").mockResolvedValue(undefined);
    vi.spyOn(training, "restartSession").mockResolvedValue(undefined);

    const next = await server.handleRequest({ method: "POST", path: `/training/sessions/${SESSION_ID}/next`, body: null, token: "t" });
    const restart = await server.handleRequest({ method: "POST", path: `/training/sessions/${SESSION_ID}/restart`, body: null, token: "t" });

    expect(next).toEqual({ status: 204, body: null });
    expect(restart).toEqual({ status: 204, body: null });
  });

  test("passes through an unexpected error instead of hiding it", async () => {
    const { server, authService, training } = createServer();
    signedIn(authService);
    vi.spyOn(training, "getProgress").mockRejectedValue(new Error("database is down"));

    await expect(
      server.handleRequest({ method: "GET", path: "/training/progress", body: null, token: "t" })
    ).rejects.toThrowError("database is down");
  });
});
