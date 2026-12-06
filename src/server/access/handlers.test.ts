import { describe, expect, test, vi } from "vitest";
import { Student, Teacher } from "@/server/domain/user";
import { WordSet } from "@/server/domain/word-set";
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
