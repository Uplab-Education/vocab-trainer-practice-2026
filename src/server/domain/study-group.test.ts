import { describe, expect, test } from "vitest";
import { generateInviteCode, StudyGroup } from "./study-group";
import { Student, Teacher } from "./user";
import { WordSet } from "./word-set";

const teacher = new Teacher("t1", "Tom", "tom@example.com", null);
const otherTeacher = new Teacher("t2", "Kate", "kate@example.com", null);
const student = new Student("s1", "Ann", "ann@example.com", null);

function createGroup() {
  return new StudyGroup({
    id: "g1",
    name: "7-A",
    teacherId: teacher.id,
    inviteCode: "abcd2345",
    studentIds: [],
    sharedWordSetIds: [],
  });
}

describe("StudyGroup", () => {
  test("generates readable invite codes without 0, O, 1 and I", () => {
    for (let i = 0; i < 50; i += 1) {
      expect(generateInviteCode()).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    }
  });

  test("matches an invite code regardless of case and spaces", () => {
    const group = createGroup();

    expect(group.getInviteCode()).toBe("ABCD2345");
    expect(group.matchesInviteCode("  abcd2345 ")).toBe(true);
    expect(group.matchesInviteCode("ABCD2346")).toBe(false);
  });

  test("a renewed invite code replaces the old one", () => {
    const group = createGroup();

    const code = group.renewInviteCode();

    expect(group.matchesInviteCode(code)).toBe(true);
    expect(group.matchesInviteCode("ABCD2345")).toBe(false);
  });

  test("adds and removes students", () => {
    const group = createGroup();

    group.addStudent(student);
    group.addStudent(student);
    expect(group.hasStudent(student)).toBe(true);
    expect(group.getStudentIds()).toEqual(["s1"]);

    group.removeStudent(student);
    expect(group.hasStudent(student)).toBe(false);
  });

  test("gives access only to the shared word sets", () => {
    const group = createGroup();
    const shared = new WordSet("set-1", "Animals", null, [], teacher.id, false);
    const other = new WordSet("set-2", "Food", null, [], teacher.id, false);

    group.shareWordSet(shared);

    expect(group.hasAccessTo(shared)).toBe(true);
    expect(group.hasAccessTo(other)).toBe(false);
  });

  test("knows its teacher", () => {
    expect(createGroup().isTaughtBy(teacher)).toBe(true);
    expect(createGroup().isTaughtBy(otherTeacher)).toBe(false);
  });
});
