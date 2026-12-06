import { z, ZodError } from "zod";
import { TrainingDirection, TrainingMode } from "@/features/training/contract";
import type { AccessHandler } from "@/server/access/handlers";
import { ServiceError } from "@/server/errors";
import { AuthService } from "@/server/services/auth-service";
import type { ServiceManager } from "@/server/services/service-manager";
import { TrainingService } from "@/server/services/training-service";
import type { User } from "@/server/domain/user";

/*Course project: Multiservice entry point. The ApiServer resolves the user, runs the access chain, finds the route
  and calls the service the route belongs to. It knows no business rules*/

export type ApiRequest = {
  method: string;
  /*Path inside the API without a prefix, for example /training/sessions*/
  path: string;
  body: unknown;
  token: string | undefined;
};

export type ApiResponse = { status: number; body: unknown };

/*Builds the services of one request: a service holds the current user, so it is not shared between requests*/
export type ServiceFactory = (user: User | null) => ServiceManager;

type RouteContext = { services: ServiceManager; params: string[]; body: unknown };

type Route = {
  method: string;
  pattern: RegExp;
  /*Goes through the teacher chain, which has the role check*/
  teacherOnly?: boolean;
  run: (context: RouteContext) => Promise<ApiResponse>;
};

const StartSessionBody = z.object({
  wordSetId: z.string().min(1),
  mode: z.enum(TrainingMode),
  direction: z.enum(TrainingDirection),
});
const AnswerBody = z.object({ answer: z.string().min(1) });
const SessionId = z.uuid();

const SESSION = "/training/sessions/([^/]+)";

function training(context: RouteContext): TrainingService {
  return context.services.getService("training", TrainingService);
}

function sessionId(context: RouteContext): string {
  const parsed = SessionId.safeParse(context.params[0]);
  if (!parsed.success) {
    throw new ServiceError(404, "Session not found");
  }
  return parsed.data;
}

const ROUTES: Route[] = [
  {
    method: "POST",
    pattern: /^\/training\/sessions$/,
    run: async (context) => {
      const body = StartSessionBody.parse(context.body);
      const id = await training(context).startSession(body.wordSetId, body.mode, body.direction);
      return { status: 201, body: { sessionId: id } };
    },
  },
  {
    method: "GET",
    pattern: new RegExp(`^${SESSION}/question$`),
    run: async (context) => ({ status: 200, body: await training(context).getQuestion(sessionId(context)) }),
  },
  {
    method: "POST",
    pattern: new RegExp(`^${SESSION}/answers$`),
    run: async (context) => {
      const body = AnswerBody.parse(context.body);
      return { status: 200, body: await training(context).submitAnswer(sessionId(context), body.answer) };
    },
  },
  {
    method: "POST",
    pattern: new RegExp(`^${SESSION}/next$`),
    run: async (context) => {
      await training(context).nextQuestion(sessionId(context));
      return { status: 204, body: null };
    },
  },
  {
    method: "POST",
    pattern: new RegExp(`^${SESSION}/restart$`),
    run: async (context) => {
      await training(context).restartSession(sessionId(context));
      return { status: 204, body: null };
    },
  },
  {
    method: "GET",
    pattern: new RegExp(`^${SESSION}/summary$`),
    run: async (context) => ({ status: 200, body: await training(context).getSummary(sessionId(context)) }),
  },
  {
    method: "GET",
    pattern: /^\/training\/progress$/,
    run: async (context) => ({ status: 200, body: await training(context).getProgress() }),
  },
];

export class ApiServer {
  private readonly authService: AuthService;
  private readonly createServices: ServiceFactory;
  private readonly accessChain: AccessHandler;
  private readonly teacherChain: AccessHandler;

  constructor(deps: {
    authService: AuthService;
    createServices: ServiceFactory;
    accessChain: AccessHandler;
    teacherChain: AccessHandler;
  }) {
    this.authService = deps.authService;
    this.createServices = deps.createServices;
    this.accessChain = deps.accessChain;
    this.teacherChain = deps.teacherChain;
  }

  async handleRequest(request: ApiRequest): Promise<ApiResponse> {
    try {
      return await this.dispatch(request);
    } catch (error) {
      if (error instanceof ServiceError) {
        return { status: error.status, body: { error: error.message } };
      }
      if (error instanceof ZodError) {
        return { status: 400, body: { error: "Invalid request data" } };
      }
      throw error;
    }
  }

  private async dispatch(request: ApiRequest): Promise<ApiResponse> {
    const matches = ROUTES.map((route) => ({ route, match: route.pattern.exec(request.path) })).filter((m) => m.match);
    if (matches.length === 0) {
      throw new ServiceError(404, "Not found");
    }
    const found = matches.find((m) => m.route.method === request.method);
    if (!found || !found.match) {
      throw new ServiceError(405, "Method not allowed");
    }

    const user = this.authService.getCurrentUser(request.token);
    const chain = found.route.teacherOnly ? this.teacherChain : this.accessChain;
    await chain.handle(user, this.extractWordSetId(request.body));

    return found.route.run({
      services: this.createServices(user),
      params: found.match.slice(1),
      body: request.body,
    });
  }

  /*The access chain checks the word set only when the request names one*/
  private extractWordSetId(body: unknown): string | null {
    const parsed = z.object({ wordSetId: z.string().min(1) }).safeParse(body);
    return parsed.success ? parsed.data.wordSetId : null;
  }
}
