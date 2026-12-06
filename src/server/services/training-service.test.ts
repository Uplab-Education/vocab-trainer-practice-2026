import { beforeEach, describe, expect, test, vi } from "vitest";
import { TrainingDirection, TrainingMode } from "@/features/training/contract";
import { Student } from "@/server/domain/user";
import { Word, WordSet } from "@/server/domain/word-set";
import { TrainingSessionRepository, type SessionRecord } from "@/server/repositories/training-session-repository";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import { TrainingService } from "./training-service";

vi.mock("@/db", () => ({ db: {} }));

const student = new Student("s1", "Ann", "ann@example.com", null);
const wordSet = new WordSet("set-1", "Basics", null, [new Word("w1", "apple", "яблуко", null)]);
const sessions = TrainingSessionRepository.getInstance();
const wordSets = WordSetRepository.getInstance();

function activeSession(mode: TrainingMode, direction: TrainingDirection): SessionRecord {
  return { id: "old", userId: student.id, wordSetId: wordSet.id, status: "in_progress", currentIndex: 3, mode, direction };
}

function mockRepositories(active: SessionRecord | null) {
  vi.spyOn(wordSets, "findById").mockResolvedValue(wordSet);
  vi.spyOn(sessions, "findActiveByStudent").mockResolvedValue(active);
  const close = vi.spyOn(sessions, "close").mockResolvedValue(undefined);
  const create = vi.spyOn(sessions, "create").mockImplementation(async (userId, wordSetId, mode, direction) => ({
    id: "new",
    userId,
    wordSetId,
    status: "in_progress",
    currentIndex: 0,
    mode,
    direction,
  }));
  return { close, create };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("TrainingService.startSession", () => {
  test("starts a new session when there is no unfinished one", async () => {
    const { close, create } = mockRepositories(null);

    const id = await new TrainingService(student).startSession(wordSet.id, TrainingMode.QUIZ, TrainingDirection.EN_UA);

    expect(id).toBe("new");
    expect(close).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith(student.id, wordSet.id, TrainingMode.QUIZ, TrainingDirection.EN_UA);
  });

  test("resumes the unfinished session with the same mode and direction", async () => {
    const { close, create } = mockRepositories(activeSession(TrainingMode.FLASHCARDS, TrainingDirection.UA_EN));

    const id = await new TrainingService(student).startSession(wordSet.id, TrainingMode.FLASHCARDS, TrainingDirection.UA_EN);

    expect(id).toBe("old");
    expect(close).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  test.each([
    ["mode", TrainingMode.FLASHCARDS, TrainingDirection.EN_UA],
    ["direction", TrainingMode.QUIZ, TrainingDirection.UA_EN],
  ])("another %s closes the unfinished session and starts a new one", async (_changed, mode, direction) => {
    const { close, create } = mockRepositories(activeSession(TrainingMode.QUIZ, TrainingDirection.EN_UA));

    const id = await new TrainingService(student).startSession(wordSet.id, mode, direction);

    expect(id).toBe("new");
    expect(close).toHaveBeenCalledWith("old");
    expect(create).toHaveBeenCalledWith(student.id, wordSet.id, mode, direction);
  });

  test("rejects a word set without words", async () => {
    mockRepositories(null);
    vi.spyOn(wordSets, "findById").mockResolvedValue(new WordSet("empty", "Empty", null, []));

    await expect(
      new TrainingService(student).startSession("empty", TrainingMode.QUIZ, TrainingDirection.EN_UA)
    ).rejects.toMatchObject({ status: 409 });
  });
});
