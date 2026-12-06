import { ServiceError } from "@/server/errors";
import type { AbstractService } from "./abstract-service";

/*Course project: Multiservice. The registry the ApiServer takes services from*/
export class ServiceManager {
  private readonly services = new Map<string, AbstractService>();

  register(service: AbstractService): void {
    const name = service.getName();
    if (this.services.has(name)) {
      throw new Error(`Service "${name}" is already registered`);
    }
    this.services.set(name, service);
  }

  /*type narrows the result, so callers do not cast*/
  getService<T extends AbstractService>(name: string, type: abstract new (...args: never[]) => T): T {
    const service = this.services.get(name);
    if (!(service instanceof type)) {
      throw new ServiceError(404, `Service "${name}" not found`);
    }
    return service;
  }
}
