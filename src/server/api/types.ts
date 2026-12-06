import type { User } from "@/server/domain/user";
import type { ServiceManager } from "@/server/services/service-manager";

export type ApiRequest = {
  method: string;
  /*Path inside the API without a prefix, for example /training/sessions*/
  path: string;
  body: unknown;
  token: string | undefined;
};

/*The ApiServer knows nothing about cookies: it only says that the session starts or ends, the Next.js route applies it*/
export type SessionChange = { action: "set"; token: string } | { action: "clear" };

export type ApiResponse = { status: number; body: unknown; session?: SessionChange };

/*public: no access chain (login, register). user: the access chain. teacher: the teacher chain with the role check*/
export type RouteAccess = "public" | "user" | "teacher";

export type RouteContext = {
  services: ServiceManager;
  params: string[];
  body: unknown;
  token: string | undefined;
  user: User | null;
};

export type Route = {
  method: string;
  pattern: RegExp;
  access: RouteAccess;
  run: (context: RouteContext) => Promise<ApiResponse>;
};
