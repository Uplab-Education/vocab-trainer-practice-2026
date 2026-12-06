import { FlashcardAnswer, TrainingMode, type Question, type TrainingDirection } from "@/features/training/contract";
import { checkAnswer } from "@/features/training/logic";
import { shuffleArray } from "@/features/word-sets/training";
import type { Word } from "@/server/domain/word-set";

/*Course project: Strategy. A training mode decides how a question looks and how an answer is checked*/

export const FLASHCARD_KNOWN = FlashcardAnswer.KNOWN;
export const FLASHCARD_UNKNOWN = FlashcardAnswer.UNKNOWN;

export interface ITrainingModeStrategy {
  getMode(): TrainingMode;
  /*pool: all words of the set, the quiz takes wrong options from it*/
  buildQuestion(word: Word, direction: TrainingDirection, pool: Word[]): Question;
  checkAnswer(word: Word, direction: TrainingDirection, answer: string): boolean;
}

/*Multiple choice: the correct translation among optionCount - 1 other words*/
export class QuizModeStrategy implements ITrainingModeStrategy {
  private readonly optionCount: number;

  constructor(optionCount: number = 4) {
    this.optionCount = optionCount;
  }

  getMode(): TrainingMode {
    return TrainingMode.QUIZ;
  }

  buildQuestion(word: Word, direction: TrainingDirection, pool: Word[]): Question {
    const wrongOptions = shuffleArray(pool.filter((other) => other.id !== word.id))
      .slice(0, this.optionCount - 1)
      .map((other) => other.getAnswer(direction));

    return {
      wordId: word.id,
      prompt: word.getPrompt(direction),
      options: shuffleArray([...wrongOptions, word.getAnswer(direction)]),
      back: null,
    };
  }

  checkAnswer(word: Word, direction: TrainingDirection, answer: string): boolean {
    return checkAnswer(answer, word.getAnswer(direction));
  }
}

/*Flashcards: the student sees both sides and reports "known" or "unknown"*/
export class FlashcardModeStrategy implements ITrainingModeStrategy {
  getMode(): TrainingMode {
    return TrainingMode.FLASHCARDS;
  }

  buildQuestion(word: Word, direction: TrainingDirection): Question {
    return { wordId: word.id, prompt: word.getPrompt(direction), options: [], back: word.getAnswer(direction) };
  }

  checkAnswer(_word: Word, _direction: TrainingDirection, answer: string): boolean {
    return answer === FLASHCARD_KNOWN;
  }
}

export function strategyFor(mode: TrainingMode): ITrainingModeStrategy {
  return mode === TrainingMode.QUIZ ? new QuizModeStrategy() : new FlashcardModeStrategy();
}
