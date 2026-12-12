import type { GroupStatistics, StudentResult } from "@/features/classroom/contract";
import type { Statistics, Summary } from "@/features/training/contract";
import { calculateAccuracy } from "@/features/training/logic";
import { ServiceError } from "@/server/errors";
import { StudyGroupRepository } from "@/server/repositories/study-group-repository";
import { TrainingSessionRepository } from "@/server/repositories/training-session-repository";
import { UserRepository } from "@/server/repositories/user-repository";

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

/*Answers written outside the ApiServer (the older Server Actions) are not observed, so a cached value lives this long at most*/
const GROUP_STATISTICS_TTL_MS = 30_000;

/*Keeps the teacher's view of every group fresh: an answer of a student drops the cached statistics of the student's groups.
  One instance per process, created in the composition root and shared by TrainingService and ClassroomService*/
export class GroupStatisticsObserver implements ITrainingObserver {
  private readonly groups = StudyGroupRepository.getInstance();
  private readonly sessions = TrainingSessionRepository.getInstance();
  private readonly users = UserRepository.getInstance();
  private readonly cache = new Map<string, { value: GroupStatistics; expiresAt: number }>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(ttlMs: number = GROUP_STATISTICS_TTL_MS, now: () => number = Date.now) {
    this.ttlMs = ttlMs;
    this.now = now;
  }

  async update(_sessionId: string, studentId: string): Promise<void> {
    for (const groupId of await this.groups.findGroupIdsOfStudent(studentId)) {
      this.invalidate(groupId);
    }
  }

  /*A change of the group itself (its students or shared sets) makes the cached results wrong too*/
  invalidate(groupId: string): void {
    this.cache.delete(groupId);
  }

  async getGroupAccuracy(groupId: string): Promise<number> {
    return (await this.getStudentResults(groupId)).accuracy;
  }

  async getStudentResults(groupId: string): Promise<GroupStatistics> {
    const cached = this.cache.get(groupId);
    if (cached && cached.expiresAt > this.now()) {
      return cached.value;
    }

    const value = await this.compute(groupId);
    this.cache.set(groupId, { value, expiresAt: this.now() + this.ttlMs });
    return value;
  }

  private async compute(groupId: string): Promise<GroupStatistics> {
    const group = await this.groups.findById(groupId);
    if (!group) {
      throw new ServiceError(404, "Group not found");
    }
    const studentIds = group.getStudentIds();
    const [students, stats] = await Promise.all([
      this.users.findByIds(studentIds),
      this.sessions.getAnswerStatsByStudents(studentIds, group.getSharedWordSetIds()),
    ]);

    const results: StudentResult[] = students
      .map((student) => {
        const own = stats.get(student.id) ?? { answered: 0, correct: 0, learned: 0 };
        return {
          studentId: student.id,
          name: student.name,
          answered: own.answered,
          correct: own.correct,
          learnedWords: own.learned,
          accuracy: calculateAccuracy(own.correct, own.answered),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    const answered = results.reduce((sum, result) => sum + result.answered, 0);
    const correct = results.reduce((sum, result) => sum + result.correct, 0);
    return { groupId: group.id, name: group.name, accuracy: calculateAccuracy(correct, answered), students: results };
  }
}
