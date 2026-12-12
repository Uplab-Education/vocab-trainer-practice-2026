import { beforeEach, describe, expect, test, vi } from "vitest";
import { AuthenticationHandler, TeacherRoleHandler, WordSetAccessHandler } from "@/server/access/handlers";
import { Student, Teacher, type User } from "@/server/domain/user";
import { WordSet } from "@/server/domain/word-set";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import { AuthService } from "@/server/services/auth-service";
import { ClassroomService } from "@/server/services/classroom-service";
import { ServiceManager } from "@/server/services/service-manager";
import { TrainingService } from "@/server/services/training-service";
import { GroupStatisticsObserver } from "@/server/training/observer";
import { ApiServer } from "./api-server";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/auth/session", () => ({ createSessionToken: vi.fn(), revokeSessionToken: vi.fn(), verifySessionToken: vi.fn() }));

const SESSION_ID = "6f0e3f3e-0c0a-4a0e-9a5e-1d0c9b1f2a3b";
const GROUP_ID = "7d4f1f0e-2b6a-4c3e-8a51-0f6f1f2b3c4d";
const student = new Student("u1", "Ann", "ann@example.com", null);
const teacher = new Teacher("u2", "Tom", "tom@example.com", null);

function createServer(currentUser: User = student) {
  const authService = new AuthService();
  const accessChain = new AuthenticationHandler();
  accessChain.setNext(new WordSetAccessHandler());
  const teacherChain = new AuthenticationHandler();
  teacherChain.setNext(new TeacherRoleHandler()).setNext(new WordSetAccessHandler());
  const training = new TrainingService(currentUser);
  const classroom = new ClassroomService(currentUser, new GroupStatisticsObserver());

  const server = new ApiServer({
    authService,
    accessChain,
    teacherChain,
    createServices: () => {
      const services = new ServiceManager();
      services.register(authService);
      services.register(training);
      services.register(classroom);
      return services;
    },
  });
  return { server, authService, training, classroom };
}

function signedIn(authService: AuthService, user: User = student) {
  vi.spyOn(authService, "getCurrentUser").mockReturnValue(user);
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

describe("ApiServer classroom routes", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test("a student gets 403 on a teacher route", async () => {
    const { server, authService, classroom } = createServer();
    signedIn(authService);
    const createGroup = vi.spyOn(classroom, "createGroup");

    const response = await server.handleRequest({ method: "POST", path: "/classroom/groups", body: { name: "7-A" }, token: "t" });

    expect(response.status).toBe(403);
    expect(createGroup).not.toHaveBeenCalled();
  });

  test("a teacher creates a group", async () => {
    const { server, authService, classroom } = createServer(teacher);
    signedIn(authService, teacher);
    const view = { id: GROUP_ID, name: "7-A", inviteCode: "ABCD2345", studentCount: 0, sharedWordSetIds: [] };
    vi.spyOn(classroom, "createGroup").mockResolvedValue(view);

    const response = await server.handleRequest({ method: "POST", path: "/classroom/groups", body: { name: "7-A" }, token: "t" });

    expect(response).toEqual({ status: 201, body: view });
  });

  test("a student joins a group by code", async () => {
    const { server, authService, classroom } = createServer();
    signedIn(authService);
    const joinGroup = vi.spyOn(classroom, "joinGroup").mockResolvedValue({
      id: GROUP_ID,
      name: "7-A",
      inviteCode: null,
      studentCount: 1,
      sharedWordSetIds: [],
    });

    const response = await server.handleRequest({ method: "POST", path: "/classroom/groups/join", body: { inviteCode: "abcd2345" }, token: "t" });

    expect(response.status).toBe(200);
    expect(joinGroup).toHaveBeenCalledWith("abcd2345");
  });

  test("removes a student with 204 and rejects ids that are not uuids with 404", async () => {
    const { server, authService, classroom } = createServer(teacher);
    signedIn(authService, teacher);
    const removeStudent = vi.spyOn(classroom, "removeStudent").mockResolvedValue(undefined);

    const removed = await server.handleRequest({ method: "DELETE", path: `/classroom/groups/${GROUP_ID}/students/${SESSION_ID}`, body: null, token: "t" });
    const badId = await server.handleRequest({ method: "DELETE", path: "/classroom/groups/abc/students/def", body: null, token: "t" });

    expect(removed).toEqual({ status: 204, body: null });
    expect(removeStudent).toHaveBeenCalledWith(GROUP_ID, SESSION_ID);
    expect(badId.status).toBe(404);
  });

  test("sharing a set runs the word set check of the chain", async () => {
    const { server, authService, classroom } = createServer(teacher);
    signedIn(authService, teacher);
    vi.spyOn(WordSetRepository.getInstance(), "findById").mockResolvedValue(new WordSet("set", "Set", null, [], "someone-else", false));
    const shareWordSet = vi.spyOn(classroom, "shareWordSet");

    const response = await server.handleRequest({
      method: "POST",
      path: `/classroom/groups/${GROUP_ID}/word-sets`,
      body: { wordSetId: "set" },
      token: "t",
    });

    expect(response.status).toBe(403);
    expect(shareWordSet).not.toHaveBeenCalled();
  });
});

describe("ApiServer auth routes", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test("login is public and starts a session", async () => {
    const { server, authService } = createServer();
    const getCurrentUser = vi.spyOn(authService, "getCurrentUser").mockImplementation((token) => (token === "fresh" ? student : null));
    vi.spyOn(authService, "login").mockResolvedValue("fresh");

    const response = await server.handleRequest({
      method: "POST",
      path: "/auth/login",
      body: { email: "ann@example.com", password: "secret" },
      token: undefined,
    });

    expect(response).toEqual({
      status: 200,
      body: { user: { id: "u1", name: "Ann", email: "ann@example.com", role: "user" } },
      session: { action: "set", token: "fresh" },
    });
    expect(getCurrentUser).toHaveBeenCalledWith("fresh");
  });

  test("logout revokes the token and clears the session", async () => {
    const { server, authService } = createServer();
    signedIn(authService);
    const logout = vi.spyOn(authService, "logout");

    const response = await server.handleRequest({ method: "POST", path: "/auth/logout", body: null, token: "old" });

    expect(response).toEqual({ status: 204, body: null, session: { action: "clear" } });
    expect(logout).toHaveBeenCalledWith("old");
  });

  test("logout needs a session", async () => {
    const { server, authService } = createServer();
    vi.spyOn(authService, "getCurrentUser").mockReturnValue(null);

    const response = await server.handleRequest({ method: "POST", path: "/auth/logout", body: null, token: undefined });

    expect(response.status).toBe(401);
  });
});
