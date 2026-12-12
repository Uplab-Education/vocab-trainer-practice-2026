import type {
  AnswerResult,
  ITrainingApi,
  Question,
  Statistics,
  Summary,
  TrainingDirection,
  TrainingMode,
} from "@/features/training/contract";
import { calculateAccuracy } from "@/features/training/logic";
import { canUseWordSet } from "@/server/access/handlers";
import type { User } from "@/server/domain/user";
import { ServiceError } from "@/server/errors";
import { TrainingSessionRepository, type AnswerRecord, type SessionRecord } from "@/server/repositories/training-session-repository";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import { ProgressTracker, type ITrainingObserver } from "@/server/training/observer";
import { AnswerCheckedState, CompletedState, QuestionShownState, type ITrainingState } from "@/server/training/state";
import { strategyFor } from "@/server/training/strategy";
import { TrainingSession } from "@/server/training/training-session";
import { AbstractService } from "./abstract-service";
import type { WordSet } from "@/server/domain/word-set";

/*Course project: Facade. One entry point for training: it loads the session, runs the domain objects
  (strategy, state, observers) and saves the result. A session of another student is reported as not found*/
export class TrainingService extends AbstractService implements ITrainingApi {
  private readonly sessions = TrainingSessionRepository.getInstance();
  private readonly wordSets = WordSetRepository.getInstance();
  private readonly progressTracker = new ProgressTracker();
  private readonly currentUser: User;
  /*Observers besides the ProgressTracker (GroupStatisticsObserver). A new one is added in the composition root*/
  private readonly extraObservers: ITrainingObserver[];

  constructor(currentUser: User, extraObservers: ITrainingObserver[] = []) {
    super();
    this.currentUser = currentUser;
    this.extraObservers = extraObservers;
  }

  getName(): string {
    return "training";
  }

  /*Resumes the unfinished session of this word set when the mode and direction are the same. Another choice closes it
    (its answers stay in the statistics) and starts a new session, so there is one active session per student and set*/
  async startSession(wordSetId: string, mode: TrainingMode, direction: TrainingDirection): Promise<string> {
    const wordSet = await this.wordSets.findById(wordSetId);
    if (!wordSet) {
      throw new ServiceError(404, "Word set not found");
    }
    if (wordSet.getWordCount() === 0) {
      throw new ServiceError(409, "Word set has no words");
    }

    const active = await this.sessions.findActiveByStudent(this.currentUser.id, wordSetId);
    if (active && active.mode === mode && active.direction === direction) {
      return active.id;
    }
    if (active) {
      await this.sessions.close(active.id);
    }
    return (await this.sessions.create(this.currentUser.id, wordSetId, mode, direction)).id;
  }

  async getQuestion(sessionId: string): Promise<Question> {
    return (await this.load(sessionId)).getQuestion();
  }

  async submitAnswer(sessionId: string, answer: string): Promise<AnswerResult> {
    const session = await this.load(sessionId);
    const isCorrect = await session.submitAnswer(answer);
    return { isCorrect, correctAnswer: session.getCorrectAnswer() };
  }

  async nextQuestion(sessionId: string): Promise<void> {
    const session = await this.load(sessionId);
    session.next();
    await this.sessions.save(session);
  }

  async restartSession(sessionId: string): Promise<void> {
    const session = await this.load(sessionId);
    session.restart();
    await this.sessions.deleteAnswers(sessionId);
    await this.sessions.save(session);
  }

  async getSummary(sessionId: string): Promise<Summary> {
    const session = await this.load(sessionId);
    const answers = await this.sessions.findAnswers(sessionId);
    return {
      sessionId,
      status: session.getStatus(),
      total: session.wordSet.getWordCount(),
      answered: answers.length,
      correct: session.getCorrectCount(),
      accuracy: calculateAccuracy(session.getCorrectCount(), answers.length),
    };
  }

  getProgress(): Promise<Statistics> {
    return this.progressTracker.getStatistics(this.currentUser.id);
  }

  /*Builds the domain object from the stored rows. The state is not stored, it follows from the rows:
  finished session -> Completed, current word already answered -> AnswerChecked, otherwise QuestionShown*/
  private async load(sessionId: string): Promise<TrainingSession> {
    const record = await this.sessions.findById(sessionId);
    if (!record || record.userId !== this.currentUser.id) {
      throw new ServiceError(404, "Session not found");
    }
    const wordSet = await this.wordSets.findById(record.wordSetId);
    if (!wordSet) {
      throw new ServiceError(404, "Word set not found");
    }
    if (!(await canUseWordSet(this.currentUser, wordSet))) {
      throw new ServiceError(403, "No access to this word set");
    }
    const answers = await this.sessions.findAnswers(sessionId);

    const session = new TrainingSession({
      id: record.id,
      studentId: record.userId,
      wordSet,
      direction: record.direction,
      strategy: strategyFor(record.mode),
      state: this.restoreState(record, wordSet, answers),
      currentIndex: record.currentIndex,
      correctCount: answers.filter((a) => a.isCorrect).length,
    });
    session.attach(this.progressTracker);
    for (const observer of this.extraObservers) {
      session.attach(observer);
    }
    return session;
  }

  private restoreState(record: SessionRecord, wordSet: WordSet, answers: AnswerRecord[]): ITrainingState {
    if (record.status === "completed") {
      return new CompletedState();
    }
    const currentWord = wordSet.words[record.currentIndex];
    return answers.some((a) => a.wordId === currentWord.id) ? new AnswerCheckedState() : new QuestionShownState();
  }
}
