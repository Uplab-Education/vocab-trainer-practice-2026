import { randomInt } from "node:crypto";
import type { Student, Teacher } from "./user";
import type { WordSet } from "./word-set";

/*No 0/O and 1/I, so a code read aloud in class is not mistyped*/
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_LENGTH = 8;

export function generateInviteCode(): string {
  let code = "";
  for (let i = 0; i < INVITE_LENGTH; i += 1) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

/*Codes are compared without case and surrounding spaces*/
export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}

/*Course project: a teacher's group. It links the teacher, the students and the word sets shared with them.
  The group keeps ids, not objects: the repository loads only the group row and two id lists*/
export class StudyGroup {
  readonly id: string;
  readonly name: string;
  readonly teacherId: string;
  private inviteCode: string;
  private readonly studentIds: Set<string>;
  private readonly sharedWordSetIds: Set<string>;

  constructor(init: {
    id: string;
    name: string;
    teacherId: string;
    inviteCode: string;
    studentIds: string[];
    sharedWordSetIds: string[];
  }) {
    this.id = init.id;
    this.name = init.name;
    this.teacherId = init.teacherId;
    this.inviteCode = normalizeInviteCode(init.inviteCode);
    this.studentIds = new Set(init.studentIds);
    this.sharedWordSetIds = new Set(init.sharedWordSetIds);
  }

  getInviteCode(): string {
    return this.inviteCode;
  }

  /*The old code stops working at once, for example after it leaked outside the class*/
  renewInviteCode(): string {
    this.inviteCode = generateInviteCode();
    return this.inviteCode;
  }

  matchesInviteCode(code: string): boolean {
    return normalizeInviteCode(code) === this.inviteCode;
  }

  isTaughtBy(teacher: Teacher): boolean {
    return this.teacherId === teacher.id;
  }

  addStudent(student: Student): void {
    this.studentIds.add(student.id);
  }

  removeStudent(student: Student): void {
    this.studentIds.delete(student.id);
  }

  hasStudent(student: Student): boolean {
    return this.studentIds.has(student.id);
  }

  shareWordSet(wordSet: WordSet): void {
    this.sharedWordSetIds.add(wordSet.id);
  }

  hasAccessTo(wordSet: WordSet): boolean {
    return this.sharedWordSetIds.has(wordSet.id);
  }

  getStudentIds(): string[] {
    return [...this.studentIds];
  }

  getSharedWordSetIds(): string[] {
    return [...this.sharedWordSetIds];
  }
}
