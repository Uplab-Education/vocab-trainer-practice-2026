import type { SessionStatus } from "@/features/training/contract";
import { ServiceError } from "@/server/errors";
import type { TrainingSession } from "./training-session";

/*Course project: State. What the student may do now depends on the stage of the session*/
export interface ITrainingState {
  getStatus(): SessionStatus;
  submitAnswer(session: TrainingSession, answer: string): Promise<boolean>;
  next(session: TrainingSession): void;
  restart(session: TrainingSession): void;
}

function restartFromBeginning(session: TrainingSession) {
  session.reset();
  session.changeState(new QuestionShownState());
}

/*The current question waits for an answer*/
export class QuestionShownState implements ITrainingState {
  getStatus(): SessionStatus {
    return "in_progress";
  }

  async submitAnswer(session: TrainingSession, answer: string): Promise<boolean> {
    const isCorrect = session.evaluate(answer);
    await session.recordAnswer(isCorrect);
    session.changeState(new AnswerCheckedState());
    return isCorrect;
  }

  next(): void {
    throw new ServiceError(409, "Answer the current question first");
  }

  restart(session: TrainingSession): void {
    restartFromBeginning(session);
  }
}

/*The answer is stored, the student may move on*/
export class AnswerCheckedState implements ITrainingState {
  getStatus(): SessionStatus {
    return "in_progress";
  }

  async submitAnswer(): Promise<boolean> {
    throw new ServiceError(409, "The question is already answered");
  }

  next(session: TrainingSession): void {
    session.advance();
    session.changeState(session.isFinished() ? new CompletedState() : new QuestionShownState());
  }

  restart(session: TrainingSession): void {
    restartFromBeginning(session);
  }
}

/*All words are answered, only a restart is possible*/
export class CompletedState implements ITrainingState {
  getStatus(): SessionStatus {
    return "completed";
  }

  async submitAnswer(): Promise<boolean> {
    throw new ServiceError(409, "Session already finished");
  }

  next(): void {
    throw new ServiceError(409, "Session already finished");
  }

  restart(session: TrainingSession): void {
    restartFromBeginning(session);
  }
}
