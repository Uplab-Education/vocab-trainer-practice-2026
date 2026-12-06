import type { AnswerResult, ITrainingApi, Question, Statistics, Summary, TrainingDirection, TrainingMode } from "./contract";

/*Course project: Remote Proxy. The browser calls the same interface as the server-side TrainingService,
  the client turns every call into an HTTP request to the ApiServer*/

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export class TrainingApiClient implements ITrainingApi {
  private readonly baseUrl: string;

  constructor(baseUrl: string = "/api/services") {
    this.baseUrl = baseUrl;
  }

  async startSession(wordSetId: string, mode: TrainingMode, direction: TrainingDirection): Promise<string> {
    const data = await this.request<{ sessionId: string }>("POST", "/training/sessions", { wordSetId, mode, direction });
    return data.sessionId;
  }

  getQuestion(sessionId: string): Promise<Question> {
    return this.request<Question>("GET", `${this.sessionPath(sessionId)}/question`);
  }

  submitAnswer(sessionId: string, answer: string): Promise<AnswerResult> {
    return this.request<AnswerResult>("POST", `${this.sessionPath(sessionId)}/answers`, { answer });
  }

  async nextQuestion(sessionId: string): Promise<void> {
    await this.request<null>("POST", `${this.sessionPath(sessionId)}/next`);
  }

  async restartSession(sessionId: string): Promise<void> {
    await this.request<null>("POST", `${this.sessionPath(sessionId)}/restart`);
  }

  getSummary(sessionId: string): Promise<Summary> {
    return this.request<Summary>("GET", `${this.sessionPath(sessionId)}/summary`);
  }

  getProgress(): Promise<Statistics> {
    return this.request<Statistics>("GET", "/training/progress");
  }

  private sessionPath(sessionId: string): string {
    return `/training/sessions/${encodeURIComponent(sessionId)}`;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (response.status === 204) {
      return null as T;
    }

    const data = await response.json();
    if (!response.ok) {
      throw new ApiError(response.status, data.error);
    }

    return data as T;
  }
}
