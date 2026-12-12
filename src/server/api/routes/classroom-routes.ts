import { z } from "zod";
import { MAX_WORDS_PER_SET } from "@/features/classroom/contract";
import type { Route, RouteContext } from "@/server/api/types";
import { ClassroomService } from "@/server/services/classroom-service";
import { uuidParam } from "./params";

/*Course project: ClassroomService (Facade) behind the ApiServer. Teacher routes go through the teacher chain*/

const NameBody = z.object({ name: z.string().trim().min(1).max(100) });
const JoinBody = z.object({ inviteCode: z.string().trim().min(1).max(32) });
const ShareBody = z.object({ wordSetId: z.string().min(1) });
const WordSetBody = z.object({
  /*Given to replace an own set. The access chain checks it like any other wordSetId*/
  wordSetId: z.string().min(1).optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  isPublic: z.boolean(),
  words: z
    .array(
      z.object({
        englishWord: z.string().trim().min(1),
        ukrainianTranslation: z.string().trim().min(1),
        exampleSentence: z.string().trim().nullable().optional(),
        category: z.string().trim().max(100).nullable().optional(),
        difficulty: z.string().trim().max(50).nullable().optional(),
      })
    )
    .min(1)
    .max(MAX_WORDS_PER_SET),
});

const GROUP = "/classroom/groups/([^/]+)";

function classroom(context: RouteContext): ClassroomService {
  return context.services.getService("classroom", ClassroomService);
}

function groupId(context: RouteContext): string {
  return uuidParam(context, 0, "Group not found");
}

export const CLASSROOM_ROUTES: Route[] = [
  {
    method: "GET",
    pattern: /^\/classroom\/groups$/,
    access: "user",
    run: async (context) => ({ status: 200, body: await classroom(context).getGroups() }),
  },
  {
    method: "POST",
    pattern: /^\/classroom\/groups$/,
    access: "teacher",
    run: async (context) => {
      const body = NameBody.parse(context.body);
      return { status: 201, body: await classroom(context).createGroup(body.name) };
    },
  },
  {
    method: "POST",
    pattern: /^\/classroom\/groups\/join$/,
    access: "user",
    run: async (context) => {
      const body = JoinBody.parse(context.body);
      return { status: 200, body: await classroom(context).joinGroup(body.inviteCode) };
    },
  },
  {
    method: "POST",
    pattern: new RegExp(`^${GROUP}/invite-code$`),
    access: "teacher",
    run: async (context) => ({
      status: 200,
      body: { inviteCode: await classroom(context).renewInviteCode(groupId(context)) },
    }),
  },
  {
    method: "DELETE",
    pattern: new RegExp(`^${GROUP}/students/([^/]+)$`),
    access: "teacher",
    run: async (context) => {
      const studentId = uuidParam(context, 1, "Student is not in the group");
      await classroom(context).removeStudent(groupId(context), studentId);
      return { status: 204, body: null };
    },
  },
  {
    method: "POST",
    pattern: new RegExp(`^${GROUP}/word-sets$`),
    access: "teacher",
    run: async (context) => {
      const body = ShareBody.parse(context.body);
      await classroom(context).shareWordSet(groupId(context), body.wordSetId);
      return { status: 204, body: null };
    },
  },
  {
    method: "GET",
    pattern: new RegExp(`^${GROUP}/statistics$`),
    access: "teacher",
    run: async (context) => ({ status: 200, body: await classroom(context).getGroupStatistics(groupId(context)) }),
  },
  {
    method: "GET",
    pattern: /^\/classroom\/word-sets$/,
    access: "user",
    run: async (context) => ({ status: 200, body: await classroom(context).getAvailableWordSets() }),
  },
  {
    method: "POST",
    pattern: /^\/classroom\/word-sets$/,
    access: "teacher",
    run: async (context) => {
      const body = WordSetBody.parse(context.body);
      const wordSetId = await classroom(context).saveWordSet(body);
      return { status: body.wordSetId === undefined ? 201 : 200, body: { wordSetId } };
    },
  },
  {
    /*Word set ids are not uuids (the starter sets have readable ids), so the id is not checked as a uuid*/
    method: "DELETE",
    pattern: /^\/classroom\/word-sets\/([^/]+)$/,
    access: "teacher",
    run: async (context) => {
      await classroom(context).deleteWordSet(context.params[0]);
      return { status: 204, body: null };
    },
  },
];
