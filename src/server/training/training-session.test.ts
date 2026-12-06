import { describe, expect, test, vi } from "vitest";
import { TrainingDirection } from "@/features/training/contract";
import { Word, WordSet } from "@/server/domain/word-set";
import { ServiceError } from "@/server/errors";
import type { ITrainingObserver } from "./observer";
import { AnswerCheckedState, CompletedState, QuestionShownState } from "./state";
import { QuizModeStrategy } from "./strategy";
import { TrainingSession } from "./training-session";

const words = [new Word("w1", "apple", "яблуко", null), new Word("w2", "tree", "дерево", null)];

function createSession() {
  const session = new TrainingSession({
    id: "s1",
    studentId: "u1",
    wordSet: new WordSet("set", "Set", null, words),
    direction: TrainingDirection.EN_UA,
    strategy: new QuizModeStrategy(),
    state: new QuestionShownState(),
    currentIndex: 0,
    correctCount: 0,
  });
  const observer: ITrainingObserver = { update: vi.fn().mockResolvedValue(undefined) };
  session.attach(observer);
  return { session, observer };
}

async function expectConflict(action: () => unknown) {
  await expect(Promise.resolve().then(action)).rejects.toMatchObject({ status: 409 });
}

describe("TrainingSession state flow", () => {
  test("a full pass goes QuestionShown -> AnswerChecked -> ... -> Completed", async () => {
    const { session } = createSession();
    expect(session.getStatus()).toBe("in_progress");

    expect(await session.submitAnswer("яблуко")).toBe(true);
    expect(session.getCurrentIndex()).toBe(0);
    session.next();
    expect(session.getCurrentIndex()).toBe(1);
    expect(session.getStatus()).toBe("in_progress");

    expect(await session.submitAnswer("не те")).toBe(false);
    session.next();
    expect(session.getStatus()).toBe("completed");
    expect(session.getCorrectCount()).toBe(1);
  });

  test("next before an answer is rejected with 409", async () => {
    const { session } = createSession();

    await expectConflict(() => session.next());
  });

  test("a second answer to the same question is rejected with 409", async () => {
    const { session } = createSession();
    await session.submitAnswer("яблуко");

    await expectConflict(() => session.submitAnswer("яблуко"));
  });

  test("a finished session accepts neither answers nor next, and has no question", async () => {
    const { session } = createSession();
    session.changeState(new CompletedState());
    session.advance();
    session.advance();

    await expectConflict(() => session.submitAnswer("яблуко"));
    await expectConflict(() => session.next());
    expect(() => session.getQuestion()).toThrow(ServiceError);
  });

  test("restart returns a finished session to the first question", async () => {
    const { session } = createSession();
    await session.submitAnswer("яблуко");
    session.next();
    await session.submitAnswer("дерево");
    session.next();
    expect(session.getStatus()).toBe("completed");

    session.restart();

    expect(session.getStatus()).toBe("in_progress");
    expect(session.getCurrentIndex()).toBe(0);
    expect(session.getCorrectCount()).toBe(0);
    expect(await session.submitAnswer("яблуко")).toBe(true);
  });

  test("restart works from the AnswerChecked state too", async () => {
    const { session } = createSession();
    session.changeState(new AnswerCheckedState());

    session.restart();

    expect(session.getCurrentIndex()).toBe(0);
  });
});

describe("TrainingSession observers", () => {
  test("every answer is reported to the observers with its result", async () => {
    const { session, observer } = createSession();

    await session.submitAnswer("не те");

    expect(observer.update).toHaveBeenCalledWith("s1", "u1", "w1", false);
  });

  test("a detached observer is no longer notified", async () => {
    const { session, observer } = createSession();
    session.detach(observer);

    await session.submitAnswer("яблуко");

    expect(observer.update).not.toHaveBeenCalled();
  });
});

describe("TrainingSession question", () => {
  test("is built by the strategy for the current word", () => {
    const { session } = createSession();

    const question = session.getQuestion();

    expect(question.wordId).toBe("w1");
    expect(question.options).toContain("яблуко");
    expect(session.getCorrectAnswer()).toBe("яблуко");
  });
});
