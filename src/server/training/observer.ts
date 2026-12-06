import type { Statistics, Summary } from "@/features/training/contract";
import { calculateAccuracy } from "@/features/training/logic";
import { TrainingSessionRepository } from "@/server/repositories/training-session-repository";

/*Course project: Observer. The session notifies its observers after every answer*/
export interface ITrainingObserver {
  update(sessionId: string, studentId: string, wordId: string, isCorrect: boolean): Promise<void>;
}

/*Stores every answer and computes the student's statistics from the stored answers*/
export class ProgressTracker implements ITrainingObserver {
  private readonly sessions = TrainingSessionRepository.getInstance();

  async update(sessionId: string, _studentId: string, wordId: string, isCorrect: boolean): Promise<void> {
    await this.sessions.saveAnswer(sessionId, wordId, isCorrect);
  }

  async getAccuracy(studentId: string): Promise<number> {
    const stats = await this.sessions.getAnswerStats(studentId);
    return calculateAccuracy(stats.correct, stats.answered);
  }

  async getLearnedWords(studentId: string): Promise<number> {
    return (await this.sessions.getAnswerStats(studentId)).learned;
  }

  async getSessionHistory(studentId: string): Promise<Summary[]> {
    const history = await this.sessions.findHistory(studentId);
    return history.map((item) => ({
      sessionId: item.id,
      status: item.status,
      total: item.total,
      answered: item.answered,
      correct: item.correct,
      accuracy: calculateAccuracy(item.correct, item.answered),
    }));
  }

  async getStatistics(studentId: string): Promise<Statistics> {
    const stats = await this.sessions.getAnswerStats(studentId);
    return {
      answered: stats.answered,
      learnedWords: stats.learned,
      accuracy: calculateAccuracy(stats.correct, stats.answered),
      history: await this.getSessionHistory(studentId),
    };
  }
}
