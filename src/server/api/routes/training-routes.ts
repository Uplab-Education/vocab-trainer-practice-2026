import { z } from "zod";
import { TrainingDirection, TrainingMode } from "@/features/training/contract";
import type { Route, RouteContext } from "@/server/api/types";
import { TrainingService } from "@/server/services/training-service";
import { uuidParam } from "./params";

/*Course project: TrainingService (Facade) behind the ApiServer*/

const StartSessionBody = z.object({
  wordSetId: z.string().min(1),
  mode: z.enum(TrainingMode),
  direction: z.enum(TrainingDirection),
});
const AnswerBody = z.object({ answer: z.string().min(1) });

const SESSION = "/training/sessions/([^/]+)";

function training(context: RouteContext): TrainingService {
  return context.services.getService("training", TrainingService);
}

function sessionId(context: RouteContext): string {
  return uuidParam(context, 0, "Session not found");
}

export const TRAINING_ROUTES: Route[] = [
  {
    method: "POST",
    pattern: /^\/training\/sessions$/,
    access: "user",
    run: async (context) => {
      const body = StartSessionBody.parse(context.body);
      const id = await training(context).startSession(body.wordSetId, body.mode, body.direction);
      return { status: 201, body: { sessionId: id } };
    },
  },
  {
    method: "GET",
    pattern: new RegExp(`^${SESSION}/question$`),
    access: "user",
    run: async (context) => ({ status: 200, body: await training(context).getQuestion(sessionId(context)) }),
  },
  {
    method: "POST",
    pattern: new RegExp(`^${SESSION}/answers$`),
    access: "user",
    run: async (context) => {
      const body = AnswerBody.parse(context.body);
      return { status: 200, body: await training(context).submitAnswer(sessionId(context), body.answer) };
    },
  },
  {
    method: "POST",
    pattern: new RegExp(`^${SESSION}/next$`),
    access: "user",
    run: async (context) => {
      await training(context).nextQuestion(sessionId(context));
      return { status: 204, body: null };
    },
  },
  {
    method: "POST",
    pattern: new RegExp(`^${SESSION}/restart$`),
    access: "user",
    run: async (context) => {
      await training(context).restartSession(sessionId(context));
      return { status: 204, body: null };
    },
  },
  {
    method: "GET",
    pattern: new RegExp(`^${SESSION}/summary$`),
    access: "user",
    run: async (context) => ({ status: 200, body: await training(context).getSummary(sessionId(context)) }),
  },
  {
    method: "GET",
    pattern: /^\/training\/progress$/,
    access: "user",
    run: async (context) => ({ status: 200, body: await training(context).getProgress() }),
  },
];
