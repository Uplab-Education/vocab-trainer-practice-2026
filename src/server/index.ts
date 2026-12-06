import { AccessHandler, AuthenticationHandler, TeacherRoleHandler, WordSetAccessHandler } from "@/server/access/handlers";
import { ApiServer } from "@/server/api/api-server";
import { AuthService } from "@/server/services/auth-service";
import { ServiceManager } from "@/server/services/service-manager";
import { TrainingService } from "@/server/services/training-service";

/*Composition root of the course architecture: the only place that knows all the pieces*/
export function createApiServer(): ApiServer {
  const authService = new AuthService();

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
      /*Without a user the access chain has already rejected the request, the training service is never reached*/
      if (user) {
        services.register(new TrainingService(user));
      }
      return services;
    },
  });
}
