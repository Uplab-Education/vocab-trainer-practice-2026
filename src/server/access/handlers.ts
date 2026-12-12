import { Student, Teacher, type User } from "@/server/domain/user";
import type { WordSet } from "@/server/domain/word-set";
import { ServiceError } from "@/server/errors";
import { StudyGroupRepository } from "@/server/repositories/study-group-repository";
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

/*404: the word set in the request does not exist. 403: the user may not use it.
  A set is open when it is public, owned by the teacher or shared with a group of the student. Requests without a word set pass*/
export class WordSetAccessHandler extends AccessHandler {
  private readonly wordSets = WordSetRepository.getInstance();

  protected async check(user: User | null, wordSetId: string | null): Promise<void> {
    if (wordSetId === null) {
      return;
    }
    const wordSet = await this.wordSets.findById(wordSetId);
    if (!wordSet) {
      throw new ServiceError(404, "Word set not found");
    }
    if (!(await canUseWordSet(user, wordSet))) {
      throw new ServiceError(403, "No access to this word set");
    }
  }
}

/*The access rule for a word set, also used when a stored training session is loaded:
  a student removed from a group loses its sets at once, also in sessions started before*/
export async function canUseWordSet(user: User | null, wordSet: WordSet): Promise<boolean> {
  if (wordSet.isPublic) {
    return true;
  }
  if (user instanceof Teacher) {
    return wordSet.isOwnedBy(user);
  }
  if (user instanceof Student) {
    return (await StudyGroupRepository.getInstance().findByStudent(user)).some((group) => group.hasAccessTo(wordSet));
  }
  return false;
}
