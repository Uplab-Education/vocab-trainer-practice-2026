import { z } from "zod";
import { ServiceError } from "@/server/errors";
import type { RouteContext } from "@/server/api/types";

const Uuid = z.uuid();

/*Ids in the path are uuids. Anything else cannot exist, so it is reported as not found*/
export function uuidParam(context: RouteContext, index: number, notFoundMessage: string): string {
  const parsed = Uuid.safeParse(context.params[index]);
  if (!parsed.success) {
    throw new ServiceError(404, notFoundMessage);
  }
  return parsed.data;
}
