import { describe, expect, test } from "vitest";
import { AbstractService } from "./abstract-service";
import { ServiceManager } from "./service-manager";

class FirstService extends AbstractService {
  getName() {
    return "first";
  }
}

class SecondService extends AbstractService {
  getName() {
    return "second";
  }
}

describe("ServiceManager", () => {
  test("returns a registered service by name", () => {
    const manager = new ServiceManager();
    const service = new FirstService();
    manager.register(service);

    expect(manager.getService("first", FirstService)).toBe(service);
  });

  test("rejects an unknown name with 404", () => {
    expect(() => new ServiceManager().getService("first", FirstService)).toThrowError(/not found/);
  });

  test("rejects a service of another type under the name", () => {
    const manager = new ServiceManager();
    manager.register(new FirstService());

    expect(() => manager.getService("first", SecondService)).toThrowError(/not found/);
  });

  test("rejects a second service with the same name", () => {
    const manager = new ServiceManager();
    manager.register(new FirstService());

    expect(() => manager.register(new FirstService())).toThrowError(/already registered/);
  });
});
