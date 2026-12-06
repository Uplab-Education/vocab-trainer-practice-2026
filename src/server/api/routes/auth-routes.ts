import { z } from "zod";
import type { Route, RouteContext } from "@/server/api/types";
import { ServiceError } from "@/server/errors";
import { AuthService } from "@/server/services/auth-service";

/*Course project: AuthService behind the ApiServer. Same rules as the /api/auth routes of the login form*/

const RegisterBody = z.object({
  name: z.string().trim().min(2),
  email: z.email(),
  password: z.string().min(6),
});
const LoginBody = z.object({
  email: z.email(),
  password: z.string().min(1),
});

function auth(context: RouteContext): AuthService {
  return context.services.getService("auth", AuthService);
}

async function startSession(context: RouteContext, email: string, password: string, status: number) {
  const token = await auth(context).login(email, password);
  const user = auth(context).getCurrentUser(token);
  if (!user) {
    throw new Error("A fresh session token was rejected");
  }
  return { status, body: { user: user.toAppUser() }, session: { action: "set" as const, token } };
}

export const AUTH_ROUTES: Route[] = [
  {
    method: "POST",
    pattern: /^\/auth\/register$/,
    access: "public",
    run: async (context) => {
      const body = RegisterBody.parse(context.body);
      await auth(context).register(body.name, body.email, body.password);
      return startSession(context, body.email, body.password, 201);
    },
  },
  {
    method: "POST",
    pattern: /^\/auth\/login$/,
    access: "public",
    run: async (context) => {
      const body = LoginBody.parse(context.body);
      return startSession(context, body.email, body.password, 200);
    },
  },
  {
    method: "POST",
    pattern: /^\/auth\/logout$/,
    access: "user",
    run: async (context) => {
      if (context.token !== undefined) {
        auth(context).logout(context.token);
      }
      return { status: 204, body: null, session: { action: "clear" } };
    },
  },
  {
    method: "GET",
    pattern: /^\/auth\/me$/,
    access: "user",
    run: async (context) => {
      if (!context.user) {
        throw new ServiceError(401, "Unauthorized");
      }
      return { status: 200, body: { user: context.user.toAppUser() } };
    },
  },
];
