import type { User } from "@/server/domain/user";
import { ServiceError } from "@/server/errors";
import { WordSetRepository } from "@/server/repositories/word-set-repository";

/*Course project: Chain of Responsibility. Each handler checks one rule and passes the request on.
  handle() returns true when the whole chain passed and throws a ServiceError with the status of the first failed rule*/
export abstract class AccessHandler {
  private nextHandler: AccessHandler | null = null;

  /*Returns the handler it was given, so a chain is built as a.setNext(b).setNext(c)*/
  setNext(next: AccessHandler): AccessHandler {
    this.nextHandler = next;
    return next;
  }

  async handle(user: User | null, wordSetId: string | null): Promise<boolean> {
    await this.check(user, wordSetId);
    return this.nextHandler ? this.nextHandler.handle(user, wordSetId) : true;
  }

  protected abstract check(user: User | null, wordSetId: string | null): Promise<void>;
}

/*401: no valid session*/
export class AuthenticationHandler extends AccessHandler {
  protected async check(user: User | null): Promise<void> {
    if (!user) {
      throw new ServiceError(401, "Unauthorized");
    }
  }
}

/*403: the operation is for teachers only*/
export class TeacherRoleHandler extends AccessHandler {
  protected async check(user: User | null): Promise<void> {
    if (user?.getRole() !== "admin") {
      throw new ServiceError(403, "Teacher role is required");
    }
  }
}

/*404: the word set in the request does not exist. Requests without a word set pass*/
export class WordSetAccessHandler extends AccessHandler {
  private readonly wordSets = WordSetRepository.getInstance();

  protected async check(_user: User | null, wordSetId: string | null): Promise<void> {
    if (wordSetId !== null && !(await this.wordSets.findById(wordSetId))) {
      throw new ServiceError(404, "Word set not found");
    }
  }
}
