import type { Route } from "@/server/api/types";
import { AUTH_ROUTES } from "./auth-routes";
import { CLASSROOM_ROUTES } from "./classroom-routes";
import { TRAINING_ROUTES } from "./training-routes";

/*One table per service: a new service brings its own routes, the ApiServer stays the same*/
export const API_ROUTES: Route[] = [...AUTH_ROUTES, ...TRAINING_ROUTES, ...CLASSROOM_ROUTES];
