import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { trainingAnswers, trainingSessions } from "@/db/schema/progress";
import { words } from "@/db/schema/word-sets";
import type { SessionStatus, TrainingDirection, TrainingMode } from "@/features/training/contract";
import type { TrainingSession } from "@/server/training/training-session";

export type SessionRecord = {
  id: string;
  userId: string;
  wordSetId: string;
  status: SessionStatus;
  currentIndex: number;
  mode: TrainingMode;
  direction: TrainingDirection;
};

export type AnswerRecord = { wordId: string; isCorrect: boolean };
export type AnswerStats = { answered: number; correct: number; learned: number };
export type HistoryRecord = { id: string; status: SessionStatus; total: number; answered: number; correct: number };

const HISTORY_LIMIT = 20;

/*Course project: Singleton repository for training_sessions and training_answers*/
export class TrainingSessionRepository {
  private static instance: TrainingSessionRepository | undefined;

  private constructor() {}

  static getInstance(): TrainingSessionRepository {
    if (!TrainingSessionRepository.instance) {
      TrainingSessionRepository.instance = new TrainingSessionRepository();
    }
    return TrainingSessionRepository.instance;
  }

  async findById(id: string): Promise<SessionRecord | null> {
    const [row] = await db.select().from(trainingSessions).where(eq(trainingSessions.id, id));
    return row ?? null;
  }

  /*One active session per student and word set*/
  async findActiveByStudent(studentId: string, wordSetId: string): Promise<SessionRecord | null> {
    const [row] = await db
      .select()
      .from(trainingSessions)
      .where(
        and(
          eq(trainingSessions.userId, studentId),
          eq(trainingSessions.wordSetId, wordSetId),
          eq(trainingSessions.status, "in_progress")
        )
      )
      .limit(1);
    return row ?? null;
  }

  async create(studentId: string, wordSetId: string, mode: TrainingMode, direction: TrainingDirection): Promise<SessionRecord> {
    const [row] = await db
      .insert(trainingSessions)
      .values({ userId: studentId, wordSetId, mode, direction })
      .returning();
    return row;
  }

  /*Writes the position and the status of the session*/
  async save(session: TrainingSession): Promise<void> {
    await db
      .update(trainingSessions)
      .set({ currentIndex: session.getCurrentIndex(), status: session.getStatus(), updatedAt: new Date() })
      .where(eq(trainingSessions.id, session.id));
  }

  /*Closes an unfinished session that the student left for another mode or direction. Its answers stay in the statistics*/
  async close(id: string): Promise<void> {
    await db
      .update(trainingSessions)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(trainingSessions.id, id));
  }

  async delete(id: string): Promise<void> {
    await db.delete(trainingSessions).where(eq(trainingSessions.id, id));
  }

  async findAnswers(sessionId: string): Promise<AnswerRecord[]> {
    return db
      .select({ wordId: trainingAnswers.wordId, isCorrect: trainingAnswers.isCorrect })
      .from(trainingAnswers)
      .where(eq(trainingAnswers.sessionId, sessionId));
  }

  async saveAnswer(sessionId: string, wordId: string, isCorrect: boolean): Promise<void> {
    await db.insert(trainingAnswers).values({ sessionId, wordId, isCorrect });
  }

  async deleteAnswers(sessionId: string): Promise<void> {
    await db.delete(trainingAnswers).where(eq(trainingAnswers.sessionId, sessionId));
  }

  async getAnswerStats(studentId: string): Promise<AnswerStats> {
    const [row] = await db
      .select({
        answered: count(),
        correct: sql<number>`count(*) filter (where ${trainingAnswers.isCorrect})`.mapWith(Number),
        learned: sql<number>`count(distinct ${trainingAnswers.wordId}) filter (where ${trainingAnswers.isCorrect})`.mapWith(Number),
      })
      .from(trainingAnswers)
      .innerJoin(trainingSessions, eq(trainingAnswers.sessionId, trainingSessions.id))
      .where(eq(trainingSessions.userId, studentId));
    return row;
  }

  /*Answer statistics per student, limited to the given word sets (the sets shared with a group).
    A student without answers is absent from the map*/
  async getAnswerStatsByStudents(studentIds: string[], wordSetIds: string[]): Promise<Map<string, AnswerStats>> {
    if (studentIds.length === 0 || wordSetIds.length === 0) {
      return new Map();
    }
    const rows = await db
      .select({
        studentId: trainingSessions.userId,
        answered: count(),
        correct: sql<number>`count(*) filter (where ${trainingAnswers.isCorrect})`.mapWith(Number),
        learned: sql<number>`count(distinct ${trainingAnswers.wordId}) filter (where ${trainingAnswers.isCorrect})`.mapWith(Number),
      })
      .from(trainingAnswers)
      .innerJoin(trainingSessions, eq(trainingAnswers.sessionId, trainingSessions.id))
      .where(and(inArray(trainingSessions.userId, studentIds), inArray(trainingSessions.wordSetId, wordSetIds)))
      .groupBy(trainingSessions.userId);

    return new Map(rows.map((row) => [row.studentId, { answered: row.answered, correct: row.correct, learned: row.learned }]));
  }

  /*The latest sessions of the student with the number of answers and of words in the set*/
  async findHistory(studentId: string): Promise<HistoryRecord[]> {
    const sessions = await db
      .select()
      .from(trainingSessions)
      .where(eq(trainingSessions.userId, studentId))
      .orderBy(desc(trainingSessions.updatedAt))
      .limit(HISTORY_LIMIT);
    if (sessions.length === 0) {
      return [];
    }

    const answerRows = await db
      .select({
        sessionId: trainingAnswers.sessionId,
        answered: count(),
        correct: sql<number>`count(*) filter (where ${trainingAnswers.isCorrect})`.mapWith(Number),
      })
      .from(trainingAnswers)
      .where(inArray(trainingAnswers.sessionId, sessions.map((s) => s.id)))
      .groupBy(trainingAnswers.sessionId);
    const totalRows = await db
      .select({ wordSetId: words.wordSetId, total: count() })
      .from(words)
      .where(inArray(words.wordSetId, sessions.map((s) => s.wordSetId)))
      .groupBy(words.wordSetId);

    return sessions.map((s) => {
      const answers = answerRows.find((a) => a.sessionId === s.id);
      return {
        id: s.id,
        status: s.status,
        total: totalRows.find((t) => t.wordSetId === s.wordSetId)?.total ?? 0,
        answered: answers?.answered ?? 0,
        correct: answers?.correct ?? 0,
      };
    });
  }
}
