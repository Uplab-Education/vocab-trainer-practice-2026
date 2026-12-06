import { z, ZodError } from "zod";
import type { AccessHandler } from "@/server/access/handlers";
import type { User } from "@/server/domain/user";
import { ServiceError } from "@/server/errors";
import type { AuthService } from "@/server/services/auth-service";
import type { ServiceManager } from "@/server/services/service-manager";
import { API_ROUTES } from "./routes";
import type { ApiRequest, ApiResponse, Route } from "./types";

export type { ApiRequest, ApiResponse, SessionChange } from "./types";

/*Course project: Multiservice entry point. The ApiServer resolves the user, runs the access chain, finds the route
  and calls the service the route belongs to. It knows no business rules*/

/*Builds the services of one request: a service holds the current user, so it is not shared between requests*/
export type ServiceFactory = (user: User | null) => ServiceManager;

const WordSetReference = z.object({ wordSetId: z.string().min(1) });

export class ApiServer {
  private readonly authService: AuthService;
  private readonly createServices: ServiceFactory;
  private readonly accessChain: AccessHandler;
  private readonly teacherChain: AccessHandler;
  private readonly routes: Route[];

  constructor(deps: {
    authService: AuthService;
    createServices: ServiceFactory;
    accessChain: AccessHandler;
    teacherChain: AccessHandler;
    routes?: Route[];
  }) {
    this.authService = deps.authService;
    this.createServices = deps.createServices;
    this.accessChain = deps.accessChain;
    this.teacherChain = deps.teacherChain;
    this.routes = deps.routes ?? API_ROUTES;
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
    const matches = this.routes
      .map((route) => ({ route, match: route.pattern.exec(request.path) }))
      .filter((m) => m.match);
    if (matches.length === 0) {
      throw new ServiceError(404, "Not found");
    }
    const found = matches.find((m) => m.route.method === request.method);
    if (!found || !found.match) {
      throw new ServiceError(405, "Method not allowed");
    }

    const user = this.authService.getCurrentUser(request.token);
    if (found.route.access !== "public") {
      const chain = found.route.access === "teacher" ? this.teacherChain : this.accessChain;
      await chain.handle(user, this.extractWordSetId(request.body));
    }

    return found.route.run({
      services: this.createServices(user),
      params: found.match.slice(1),
      body: request.body,
      token: request.token,
      user,
    });
  }

  /*The access chain checks the word set only when the request names one*/
  private extractWordSetId(body: unknown): string | null {
    const parsed = WordSetReference.safeParse(body);
    return parsed.success ? parsed.data.wordSetId : null;
  }
}
