import { AccessHandler, AuthenticationHandler, TeacherRoleHandler, WordSetAccessHandler } from "@/server/access/handlers";
import { ApiServer } from "@/server/api/api-server";
import { AuthService } from "@/server/services/auth-service";
import { ClassroomService } from "@/server/services/classroom-service";
import { ServiceManager } from "@/server/services/service-manager";
import { TrainingService } from "@/server/services/training-service";
import { GroupStatisticsObserver } from "@/server/training/observer";

/*Composition root of the course architecture: the only place that knows all the pieces*/
export function createApiServer(): ApiServer {
  /*Process-wide objects: the revocation list of the AuthService and the cache of the group statistics live here*/
  const authService = new AuthService();
  const groupStatistics = new GroupStatisticsObserver();

  const accessChain: AccessHandler = new AuthenticationHandler();
  accessChain.setNext(new WordSetAccessHandler());

  const teacherChain: AccessHandler = new AuthenticationHandler();
  teacherChain.setNext(new TeacherRoleHandler()).setNext(new WordSetAccessHandler());

  return new ApiServer({
    authService,
    accessChain,
    teacherChain,
    createServices: (user) => {
      const services = new ServiceManager();
      services.register(authService);
      /*Without a user only the public auth routes are reachable, the access chain rejects the rest*/
      if (user) {
        services.register(new TrainingService(user, [groupStatistics]));
        services.register(new ClassroomService(user, groupStatistics));
      }
      return services;
    },
  });
}

let sharedApiServer: ApiServer | undefined;

/*One ApiServer per process, so the API route and the admin Server Actions share the AuthService and its revocation list*/
export function getApiServer(): ApiServer {
  sharedApiServer ??= createApiServer();
  return sharedApiServer;
}
