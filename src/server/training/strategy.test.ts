import { describe, expect, test } from "vitest";
import { TrainingDirection, TrainingMode } from "@/features/training/contract";
import { Word } from "@/server/domain/word-set";
import { FLASHCARD_KNOWN, FLASHCARD_UNKNOWN, FlashcardModeStrategy, QuizModeStrategy, strategyFor } from "./strategy";

const pool = [
  new Word("1", "apple", "яблуко", null),
  new Word("2", "tree", "дерево", null),
  new Word("3", "house", "будинок", null),
  new Word("4", "water", "вода", null),
  new Word("5", "book", "книга", null),
];

describe("QuizModeStrategy", () => {
  const quiz = new QuizModeStrategy();

  test("builds four options with the correct translation among them (EN to UA)", () => {
    const question = quiz.buildQuestion(pool[0], TrainingDirection.EN_UA, pool);

    expect(question.prompt).toBe("apple");
    expect(question.options).toHaveLength(4);
    expect(new Set(question.options).size).toBe(4);
    expect(question.options).toContain("яблуко");
    expect(question.back).toBeNull();
  });

  test("builds options in English when the direction is UA to EN", () => {
    const question = quiz.buildQuestion(pool[0], TrainingDirection.UA_EN, pool);

    expect(question.prompt).toBe("яблуко");
    expect(question.options).toContain("apple");
  });

  test("uses fewer options when the set has fewer words", () => {
    const question = quiz.buildQuestion(pool[0], TrainingDirection.EN_UA, pool.slice(0, 2));

    expect(question.options).toHaveLength(2);
  });

  test("checks the answer against the direction", () => {
    expect(quiz.checkAnswer(pool[0], TrainingDirection.EN_UA, " Яблуко ")).toBe(true);
    expect(quiz.checkAnswer(pool[0], TrainingDirection.EN_UA, "дерево")).toBe(false);
    expect(quiz.checkAnswer(pool[0], TrainingDirection.UA_EN, "apple")).toBe(true);
  });
});

describe("FlashcardModeStrategy", () => {
  const flashcards = new FlashcardModeStrategy();

  test("shows the prompt with the answer on the back and no options", () => {
    const question = flashcards.buildQuestion(pool[1], TrainingDirection.EN_UA);

    expect(question).toEqual({ wordId: "2", prompt: "tree", options: [], back: "дерево" });
  });

  test("counts only the known answer as correct", () => {
    expect(flashcards.checkAnswer(pool[1], TrainingDirection.EN_UA, FLASHCARD_KNOWN)).toBe(true);
    expect(flashcards.checkAnswer(pool[1], TrainingDirection.EN_UA, FLASHCARD_UNKNOWN)).toBe(false);
  });
});

describe("strategyFor", () => {
  test("returns the strategy of the mode", () => {
    expect(strategyFor(TrainingMode.QUIZ).getMode()).toBe(TrainingMode.QUIZ);
    expect(strategyFor(TrainingMode.FLASHCARDS).getMode()).toBe(TrainingMode.FLASHCARDS);
  });
});
