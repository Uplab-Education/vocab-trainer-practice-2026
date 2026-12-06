import { FlashcardAnswer, TrainingDirection, TrainingMode, type Question } from "./contract";

/*Names and hints of the training modes and directions, shared by the practice page, the session lists and the overview*/

export const MODE_LABELS: Record<TrainingMode, string> = {
  [TrainingMode.QUIZ]: "Quiz",
  [TrainingMode.FLASHCARDS]: "Flashcards",
};

export const MODE_HINTS: Record<TrainingMode, string> = {
  [TrainingMode.QUIZ]: "Pick the translation among four options",
  [TrainingMode.FLASHCARDS]: "Flip the card and say whether you knew it",
};

export const DIRECTION_LABELS: Record<TrainingDirection, string> = {
  [TrainingDirection.EN_UA]: "English → Ukrainian",
  [TrainingDirection.UA_EN]: "Ukrainian → English",
};

export function describeSession(mode: TrainingMode, direction: TrainingDirection): string {
  return `${MODE_LABELS[mode]} · ${DIRECTION_LABELS[direction]}`;
}

export function practiceHref(wordSetId: string): string {
  return `/practice/${encodeURIComponent(wordSetId)}`;
}

/*The answer as the student sees it in the results: the chosen option, or the flashcard button that was pressed*/
export function describeAnswer(question: Question, answer: string): string {
  if (question.back === null) {
    return answer;
  }
  return answer === FlashcardAnswer.KNOWN ? "Knew it" : "Didn't know it";
}
