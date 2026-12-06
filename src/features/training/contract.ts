/*Course project: contract shared by the browser (TrainingApiClient) and the server (TrainingService).
  Pure types and constants, no server imports*/

export const TrainingMode = { QUIZ: "QUIZ", FLASHCARDS: "FLASHCARDS" } as const;
export type TrainingMode = (typeof TrainingMode)[keyof typeof TrainingMode];

export const TrainingDirection = { EN_UA: "EN_UA", UA_EN: "UA_EN" } as const;
export type TrainingDirection = (typeof TrainingDirection)[keyof typeof TrainingDirection];

/*The two answers of the flashcard mode: the student reports whether the word was known*/
export const FlashcardAnswer = { KNOWN: "known", UNKNOWN: "unknown" } as const;
export type FlashcardAnswer = (typeof FlashcardAnswer)[keyof typeof FlashcardAnswer];

export type SessionStatus = "in_progress" | "completed";

/*The card shown to the student. Quiz: options are filled, back is null. Flashcards: options are empty, back is the answer side*/
export type Question = {
  wordId: string;
  prompt: string;
  options: string[];
  back: string | null;
};

export type AnswerResult = {
  isCorrect: boolean;
  correctAnswer: string;
};

export type Summary = {
  sessionId: string;
  status: SessionStatus;
  total: number;
  answered: number;
  correct: number;
  accuracy: number;
};

export type Statistics = {
  answered: number;
  learnedWords: number;
  accuracy: number;
  history: Summary[];
};

/*Remote Proxy interface: TrainingApiClient (browser) and TrainingService (server) implement it*/
export interface ITrainingApi {
  startSession(wordSetId: string, mode: TrainingMode, direction: TrainingDirection): Promise<string>;
  getQuestion(sessionId: string): Promise<Question>;
  submitAnswer(sessionId: string, answer: string): Promise<AnswerResult>;
  nextQuestion(sessionId: string): Promise<void>;
  restartSession(sessionId: string): Promise<void>;
  getSummary(sessionId: string): Promise<Summary>;
}
