import { beforeEach, describe, expect, test, vi } from "vitest";
import { StudyGroup } from "@/server/domain/study-group";
import { Student, Teacher } from "@/server/domain/user";
import { WordSet } from "@/server/domain/word-set";
import { StudyGroupRepository } from "@/server/repositories/study-group-repository";
import { UserRepository } from "@/server/repositories/user-repository";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import { GroupStatisticsObserver } from "@/server/training/observer";
import { ClassroomService } from "./classroom-service";

vi.mock("@/db", () => ({ db: {} }));

const GROUP_ID = "7d4f1f0e-2b6a-4c3e-8a51-0f6f1f2b3c4d";
const teacher = new Teacher("t1", "Tom", "tom@example.com", null);
const otherTeacher = new Teacher("t2", "Kate", "kate@example.com", null);
const student = new Student("s1", "Ann", "ann@example.com", null);

const groups = StudyGroupRepository.getInstance();
const wordSets = WordSetRepository.getInstance();
const users = UserRepository.getInstance();

function createGroup(overrides: Partial<ConstructorParameters<typeof StudyGroup>[0]> = {}) {
  return new StudyGroup({
    id: GROUP_ID,
    name: "7-A",
    teacherId: teacher.id,
    inviteCode: "ABCD2345",
    studentIds: [],
    sharedWordSetIds: [],
    ...overrides,
  });
}

function serviceFor(user: Teacher | Student) {
  const statistics = new GroupStatisticsObserver();
  return { service: new ClassroomService(user, statistics), statistics };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("ClassroomService groups", () => {
  test("a teacher creates a group with an invite code", async () => {
    const save = vi.spyOn(groups, "save").mockResolvedValue(undefined);

    const view = await serviceFor(teacher).service.createGroup("7-A");

    expect(view.name).toBe("7-A");
    expect(view.inviteCode).toMatch(/^[A-Z2-9]{8}$/);
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][0].isTaughtBy(teacher)).toBe(true);
  });

  test("a student cannot create a group", async () => {
    const save = vi.spyOn(groups, "save").mockResolvedValue(undefined);

    await expect(serviceFor(student).service.createGroup("7-A")).rejects.toMatchObject({ status: 403 });
    expect(save).not.toHaveBeenCalled();
  });

  test("a student joins by an invite code and does not see the code", async () => {
    vi.spyOn(groups, "findByInviteCode").mockResolvedValue(createGroup());
    const save = vi.spyOn(groups, "save").mockResolvedValue(undefined);

    const view = await serviceFor(student).service.joinGroup("abcd2345");

    expect(view).toMatchObject({ id: GROUP_ID, studentCount: 1, inviteCode: null });
    expect(save.mock.calls[0][0].hasStudent(student)).toBe(true);
  });

  test("joining twice changes nothing", async () => {
    vi.spyOn(groups, "findByInviteCode").mockResolvedValue(createGroup({ studentIds: [student.id] }));
    const save = vi.spyOn(groups, "save").mockResolvedValue(undefined);

    await serviceFor(student).service.joinGroup("ABCD2345");

    expect(save).not.toHaveBeenCalled();
  });

  test("an unknown invite code is 404, a teacher cannot join", async () => {
    vi.spyOn(groups, "findByInviteCode").mockResolvedValue(null);

    await expect(serviceFor(student).service.joinGroup("NOPE")).rejects.toMatchObject({ status: 404 });
    await expect(serviceFor(teacher).service.joinGroup("ABCD2345")).rejects.toMatchObject({ status: 403 });
  });

  test("the group of another teacher is not found", async () => {
    vi.spyOn(groups, "findById").mockResolvedValue(createGroup({ teacherId: otherTeacher.id }));

    await expect(serviceFor(teacher).service.renewInviteCode(GROUP_ID)).rejects.toMatchObject({ status: 404 });
    await expect(serviceFor(teacher).service.getGroupStatistics(GROUP_ID)).rejects.toMatchObject({ status: 404 });
  });

  test("a renewed invite code is saved", async () => {
    vi.spyOn(groups, "findById").mockResolvedValue(createGroup());
    const save = vi.spyOn(groups, "save").mockResolvedValue(undefined);

    const code = await serviceFor(teacher).service.renewInviteCode(GROUP_ID);

    expect(code).not.toBe("ABCD2345");
    expect(save.mock.calls[0][0].getInviteCode()).toBe(code);
  });

  test("the teacher removes a student of the group and the cached statistics are dropped", async () => {
    vi.spyOn(groups, "findById").mockResolvedValue(createGroup({ studentIds: [student.id] }));
    vi.spyOn(users, "findById").mockResolvedValue(student);
    const save = vi.spyOn(groups, "save").mockResolvedValue(undefined);
    const { service, statistics } = serviceFor(teacher);
    const invalidate = vi.spyOn(statistics, "invalidate");

    await service.removeStudent(GROUP_ID, student.id);

    expect(save.mock.calls[0][0].hasStudent(student)).toBe(false);
    expect(invalidate).toHaveBeenCalledWith(GROUP_ID);
  });

  test("removing someone who is not a student of the group is 404", async () => {
    vi.spyOn(groups, "findById").mockResolvedValue(createGroup());
    vi.spyOn(users, "findById").mockResolvedValue(student);

    await expect(serviceFor(teacher).service.removeStudent(GROUP_ID, student.id)).rejects.toMatchObject({ status: 404 });
  });

  test("the group statistics come from the GroupStatisticsObserver", async () => {
    vi.spyOn(groups, "findById").mockResolvedValue(createGroup());
    const { service, statistics } = serviceFor(teacher);
    const results = { groupId: GROUP_ID, name: "7-A", accuracy: 75, students: [] };
    vi.spyOn(statistics, "getStudentResults").mockResolvedValue(results);

    await expect(service.getGroupStatistics(GROUP_ID)).resolves.toBe(results);
  });
});

describe("ClassroomService word sets", () => {
  test("the teacher shares an own private set", async () => {
    vi.spyOn(groups, "findById").mockResolvedValue(createGroup());
    vi.spyOn(wordSets, "findById").mockResolvedValue(new WordSet("set", "Set", null, [], teacher.id, false));
    const save = vi.spyOn(groups, "save").mockResolvedValue(undefined);

    await serviceFor(teacher).service.shareWordSet(GROUP_ID, "set");

    expect(save.mock.calls[0][0].getSharedWordSetIds()).toEqual(["set"]);
  });

  test("the teacher deletes an own set, not a set of someone else or a starter set", async () => {
    const remove = vi.spyOn(wordSets, "delete").mockResolvedValue(undefined);
    const findById = vi.spyOn(wordSets, "findById");

    vi.spyOn(groups, "findGroupIdsSharing").mockResolvedValue([GROUP_ID]);
    findById.mockResolvedValue(new WordSet("own", "Own", null, [], teacher.id, false));
    const own = serviceFor(teacher);
    const invalidate = vi.spyOn(own.statistics, "invalidate");
    await own.service.deleteWordSet("own");
    expect(remove).toHaveBeenCalledWith("own");
    expect(invalidate).toHaveBeenCalledWith(GROUP_ID);

    findById.mockResolvedValue(new WordSet("other", "Other", null, [], otherTeacher.id, false));
    await expect(serviceFor(teacher).service.deleteWordSet("other")).rejects.toMatchObject({ status: 404 });
    findById.mockResolvedValue(new WordSet("starter", "Starter", null, []));
    await expect(serviceFor(teacher).service.deleteWordSet("starter")).rejects.toMatchObject({ status: 404 });
    await expect(serviceFor(student).service.deleteWordSet("own")).rejects.toMatchObject({ status: 403 });
    expect(remove).toHaveBeenCalledOnce();
  });

  test("a private set of another teacher cannot be shared", async () => {
    vi.spyOn(groups, "findById").mockResolvedValue(createGroup());
    vi.spyOn(wordSets, "findById").mockResolvedValue(new WordSet("set", "Set", null, [], otherTeacher.id, false));

    await expect(serviceFor(teacher).service.shareWordSet(GROUP_ID, "set")).rejects.toMatchObject({ status: 404 });
  });

  test("saveWordSet creates a set owned by the teacher", async () => {
    const save = vi.spyOn(wordSets, "save").mockResolvedValue(undefined);

    const id = await serviceFor(teacher).service.saveWordSet({
      title: "Animals",
      words: [{ englishWord: "cat", ukrainianTranslation: "кіт" }],
    });

    const saved = save.mock.calls[0][0];
    expect(saved.id).toBe(id);
    expect(saved.isOwnedBy(teacher)).toBe(true);
    expect(saved.isPublic).toBe(false);
    expect(saved.words.map((w) => w.englishWord)).toEqual(["cat"]);
  });

  test("saveWordSet keeps an own public set public and never makes a new set public", async () => {
    vi.spyOn(wordSets, "findById").mockResolvedValue(new WordSet("mine", "Mine", null, [], teacher.id, true));
    const save = vi.spyOn(wordSets, "save").mockResolvedValue(undefined);
    const body = { title: "Set", words: [{ englishWord: "cat", ukrainianTranslation: "кіт" }], isPublic: true };

    await serviceFor(teacher).service.saveWordSet({ ...body, wordSetId: "mine" });
    await serviceFor(teacher).service.saveWordSet(body);

    expect(save.mock.calls.map(([saved]) => saved.isPublic)).toEqual([true, false]);
  });

  test("saveWordSet does not replace a set of someone else", async () => {
    vi.spyOn(wordSets, "findById").mockResolvedValue(new WordSet("set", "Set", null, [], otherTeacher.id));
    const save = vi.spyOn(wordSets, "save").mockResolvedValue(undefined);

    await expect(
      serviceFor(teacher).service.saveWordSet({ wordSetId: "set", title: "X", words: [] })
    ).rejects.toMatchObject({ status: 404 });
    expect(save).not.toHaveBeenCalled();
  });

  test("saveWordSet does not replace a starter set and stores category and difficulty of a new set", async () => {
    vi.spyOn(wordSets, "findById").mockResolvedValue(new WordSet("starter", "Old", null, []));
    const save = vi.spyOn(wordSets, "save").mockResolvedValue(undefined);
    const words = [{ englishWord: "hello", ukrainianTranslation: "привіт", category: "Basics", difficulty: "easy" }];

    await expect(
      serviceFor(teacher).service.saveWordSet({ wordSetId: "starter", title: "Greetings", words })
    ).rejects.toMatchObject({ status: 404 });
    await serviceFor(teacher).service.saveWordSet({ title: "Greetings", words });

    const saved = save.mock.calls[0][0];
    expect(saved.ownerId).toBe(teacher.id);
    expect(saved.words.map((w) => [w.category, w.difficulty])).toEqual([["Basics", "easy"]]);
  });

  test("a student gets the available sets, a teacher gets own sets", async () => {
    const available = vi.spyOn(wordSets, "findAvailableFor").mockResolvedValue([new WordSet("a", "A", null, [])]);
    const owned = vi.spyOn(wordSets, "findByOwner").mockResolvedValue([]);

    const forStudent = await serviceFor(student).service.getAvailableWordSets();
    const forTeacher = await serviceFor(teacher).service.getAvailableWordSets();

    expect(forStudent).toEqual([{ id: "a", title: "A", description: null, isPublic: true, wordCount: 0 }]);
    expect(forTeacher).toEqual([]);
    expect(available).toHaveBeenCalledWith(student);
    expect(owned).toHaveBeenCalledWith(teacher);
  });
});
