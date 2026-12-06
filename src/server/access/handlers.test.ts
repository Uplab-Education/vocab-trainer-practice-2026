import { describe, expect, test, vi } from "vitest";
import { Student, Teacher } from "@/server/domain/user";
import { WordSet } from "@/server/domain/word-set";
import { StudyGroup } from "@/server/domain/study-group";
import { StudyGroupRepository } from "@/server/repositories/study-group-repository";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import { AuthenticationHandler, TeacherRoleHandler, WordSetAccessHandler } from "./handlers";

vi.mock("@/db", () => ({ db: {} }));

const student = new Student("1", "Ann", "ann@example.com", null);
const teacher = new Teacher("2", "Tom", "tom@example.com", null);

function teacherChain() {
  const head = new AuthenticationHandler();
  head.setNext(new TeacherRoleHandler()).setNext(new WordSetAccessHandler());
  return head;
}

describe("access chain", () => {
  test("rejects a request without a user with 401", async () => {
    await expect(teacherChain().handle(null, null)).rejects.toMatchObject({ status: 401 });
  });

  test("rejects a student with 403 where a teacher is required", async () => {
    await expect(teacherChain().handle(student, null)).rejects.toMatchObject({ status: 403 });
  });

  test("passes a teacher when the request names no word set", async () => {
    await expect(teacherChain().handle(teacher, null)).resolves.toBe(true);
  });

  test("rejects an unknown word set with 404", async () => {
    vi.spyOn(WordSetRepository.getInstance(), "findById").mockResolvedValue(null);

    await expect(teacherChain().handle(teacher, "missing")).rejects.toMatchObject({ status: 404 });
  });

  test("passes an existing word set", async () => {
    vi.spyOn(WordSetRepository.getInstance(), "findById").mockResolvedValue(new WordSet("set", "Set", null, []));

    await expect(teacherChain().handle(teacher, "set")).resolves.toBe(true);
  });

  test("setNext returns the handler it was given, so the chain can be extended", () => {
    const first = new AuthenticationHandler();
    const second = new TeacherRoleHandler();

    expect(first.setNext(second)).toBe(second);
  });
});

describe("word set access", () => {
  const otherTeacher = new Teacher("3", "Kate", "kate@example.com", null);
  const privateSet = new WordSet("private", "Private", null, [], teacher.id, false);

  function sharedWith(wordSetIds: string[]) {
    return new StudyGroup({ id: "g1", name: "7-A", teacherId: teacher.id, inviteCode: "ABCD2345", studentIds: [student.id], sharedWordSetIds: wordSetIds });
  }

  function accessChain() {
    const head = new AuthenticationHandler();
    head.setNext(new WordSetAccessHandler());
    return head;
  }

  test("the owner uses a private set, another teacher gets 403", async () => {
    vi.spyOn(WordSetRepository.getInstance(), "findById").mockResolvedValue(privateSet);

    await expect(accessChain().handle(teacher, "private")).resolves.toBe(true);
    await expect(accessChain().handle(otherTeacher, "private")).rejects.toMatchObject({ status: 403 });
  });

  test("a student uses a private set only when it is shared with the student's group", async () => {
    vi.spyOn(WordSetRepository.getInstance(), "findById").mockResolvedValue(privateSet);
    const findByStudent = vi.spyOn(StudyGroupRepository.getInstance(), "findByStudent");

    findByStudent.mockResolvedValue([sharedWith(["private"])]);
    await expect(accessChain().handle(student, "private")).resolves.toBe(true);

    findByStudent.mockResolvedValue([sharedWith(["other"])]);
    await expect(accessChain().handle(student, "private")).rejects.toMatchObject({ status: 403 });
  });
});
