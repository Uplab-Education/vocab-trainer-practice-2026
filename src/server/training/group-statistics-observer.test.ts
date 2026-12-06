import { beforeEach, describe, expect, test, vi } from "vitest";
import { StudyGroup } from "@/server/domain/study-group";
import { Student } from "@/server/domain/user";
import { StudyGroupRepository } from "@/server/repositories/study-group-repository";
import { TrainingSessionRepository } from "@/server/repositories/training-session-repository";
import { UserRepository } from "@/server/repositories/user-repository";
import { GroupStatisticsObserver } from "./observer";

vi.mock("@/db", () => ({ db: {} }));

const groups = StudyGroupRepository.getInstance();
const sessions = TrainingSessionRepository.getInstance();
const users = UserRepository.getInstance();

const ann = new Student("s1", "Ann", "ann@example.com", null);
const bob = new Student("s2", "Bob", "bob@example.com", null);

function mockGroup() {
  const group = new StudyGroup({
    id: "g1",
    name: "7-A",
    teacherId: "t1",
    inviteCode: "ABCD2345",
    studentIds: [ann.id, bob.id],
    sharedWordSetIds: ["set"],
  });
  const findById = vi.spyOn(groups, "findById").mockResolvedValue(group);
  vi.spyOn(users, "findByIds").mockResolvedValue([bob, ann]);
  const stats = vi
    .spyOn(sessions, "getAnswerStatsByStudents")
    .mockResolvedValue(new Map([[ann.id, { answered: 4, correct: 3, learned: 3 }]]));
  return { findById, stats };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("GroupStatisticsObserver", () => {
  test("computes the results of every student on the shared sets", async () => {
    const { stats } = mockGroup();

    const result = await new GroupStatisticsObserver().getStudentResults("g1");

    expect(stats).toHaveBeenCalledWith([ann.id, bob.id], ["set"]);
    expect(result).toEqual({
      groupId: "g1",
      name: "7-A",
      accuracy: 75,
      students: [
        { studentId: "s1", name: "Ann", answered: 4, correct: 3, learnedWords: 3, accuracy: 75 },
        { studentId: "s2", name: "Bob", answered: 0, correct: 0, learnedWords: 0, accuracy: 0 },
      ],
    });
  });

  test("keeps the result until a student of the group answers", async () => {
    const { findById } = mockGroup();
    const findGroupIds = vi.spyOn(groups, "findGroupIdsOfStudent").mockResolvedValue(["g1"]);
    const observer = new GroupStatisticsObserver();

    await observer.getStudentResults("g1");
    await observer.getGroupAccuracy("g1");
    expect(findById).toHaveBeenCalledTimes(1);

    await observer.update("session", ann.id);
    await observer.getStudentResults("g1");

    expect(findGroupIds).toHaveBeenCalledWith(ann.id);
    expect(findById).toHaveBeenCalledTimes(2);
  });

  test("recomputes after the time to live", async () => {
    const { findById } = mockGroup();
    let now = 1_000;
    const observer = new GroupStatisticsObserver(100, () => now);

    await observer.getStudentResults("g1");
    now += 101;
    await observer.getStudentResults("g1");

    expect(findById).toHaveBeenCalledTimes(2);
  });

  test("an unknown group is 404", async () => {
    vi.spyOn(groups, "findById").mockResolvedValue(null);

    await expect(new GroupStatisticsObserver().getStudentResults("missing")).rejects.toMatchObject({ status: 404 });
  });
});
