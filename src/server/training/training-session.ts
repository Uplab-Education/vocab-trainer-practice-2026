import type { Question, SessionStatus, TrainingDirection } from "@/features/training/contract";
import type { Word, WordSet } from "@/server/domain/word-set";
import { ServiceError } from "@/server/errors";
import type { ITrainingObserver } from "./observer";
import type { ITrainingState } from "./state";
import type { ITrainingModeStrategy } from "./strategy";

/*Course project: the context of three patterns. The strategy builds and checks questions, the state allows or
  rejects actions, the observers are told about every answer. The session itself holds only the position*/
export class TrainingSession {
  readonly id: string;
  readonly studentId: string;
  readonly wordSet: WordSet;
  readonly direction: TrainingDirection;
  private readonly strategy: ITrainingModeStrategy;
  private state: ITrainingState;
  private currentIndex: number;
  private correctCount: number;
  private readonly observers: ITrainingObserver[] = [];

  constructor(init: {
    id: string;
    studentId: string;
    wordSet: WordSet;
    direction: TrainingDirection;
    strategy: ITrainingModeStrategy;
    state: ITrainingState;
    currentIndex: number;
    correctCount: number;
  }) {
    this.id = init.id;
    this.studentId = init.studentId;
    this.wordSet = init.wordSet;
    this.direction = init.direction;
    this.strategy = init.strategy;
    this.state = init.state;
    this.currentIndex = init.currentIndex;
    this.correctCount = init.correctCount;
  }

  /*Delegated to the current state*/
  submitAnswer(answer: string): Promise<boolean> {
    return this.state.submitAnswer(this, answer);
  }

  next(): void {
    this.state.next(this);
  }

  restart(): void {
    this.state.restart(this);
  }

  changeState(state: ITrainingState): void {
    this.state = state;
  }

  getStatus(): SessionStatus {
    return this.state.getStatus();
  }

  getQuestion(): Question {
    if (this.isFinished()) {
      throw new ServiceError(409, "Session already finished");
    }
    return this.strategy.buildQuestion(this.currentWord(), this.direction, this.wordSet.words);
  }

  /*Used by the states*/
  evaluate(answer: string): boolean {
    return this.strategy.checkAnswer(this.currentWord(), this.direction, answer);
  }

  async recordAnswer(isCorrect: boolean): Promise<void> {
    if (isCorrect) {
      this.correctCount += 1;
    }
    await this.notify(this.currentWord().id, isCorrect);
  }

  advance(): void {
    this.currentIndex += 1;
  }

  reset(): void {
    this.currentIndex = 0;
    this.correctCount = 0;
  }

  isFinished(): boolean {
    return this.currentIndex >= this.wordSet.getWordCount();
  }

  getCorrectAnswer(): string {
    return this.currentWord().getAnswer(this.direction);
  }

  getCurrentIndex(): number {
    return this.currentIndex;
  }

  getCorrectCount(): number {
    return this.correctCount;
  }

  attach(observer: ITrainingObserver): void {
    this.observers.push(observer);
  }

  detach(observer: ITrainingObserver): void {
    const index = this.observers.indexOf(observer);
    if (index !== -1) {
      this.observers.splice(index, 1);
    }
  }

  async notify(wordId: string, isCorrect: boolean): Promise<void> {
    for (const observer of this.observers) {
      await observer.update(this.id, this.studentId, wordId, isCorrect);
    }
  }

  private currentWord(): Word {
    return this.wordSet.words[this.currentIndex];
  }
}
