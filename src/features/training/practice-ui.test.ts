import { describe, expect, test } from "vitest";
import { FlashcardAnswer, TrainingDirection, TrainingMode, type Question } from "./contract";
import { describeAnswer, describeSession, practiceHref } from "./practice-ui";

const quizQuestion: Question = { wordId: "w1", prompt: "apple", options: ["яблуко", "груша"], back: null };
const flashcard: Question = { wordId: "w1", prompt: "apple", options: [], back: "яблуко" };

describe("practice UI helpers", () => {
  test("a quiz answer is the chosen option", () => {
    expect(describeAnswer(quizQuestion, "груша")).toBe("груша");
  });

  test("a flashcard answer is the pressed button", () => {
    expect(describeAnswer(flashcard, FlashcardAnswer.KNOWN)).toBe("Knew it");
    expect(describeAnswer(flashcard, FlashcardAnswer.UNKNOWN)).toBe("Didn't know it");
  });

  test("describes a session by its mode and direction", () => {
    expect(describeSession(TrainingMode.FLASHCARDS, TrainingDirection.UA_EN)).toBe("Flashcards · Ukrainian → English");
  });

  test("links to the practice page of the set", () => {
    expect(practiceHref("set-1")).toBe("/practice/set-1");
    expect(practiceHref("a/b")).toBe("/practice/a%2Fb");
  });
});
