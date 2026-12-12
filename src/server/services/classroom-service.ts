import { randomUUID } from "node:crypto";
import type { GroupStatistics, StudyGroupView, WordSetInput, WordSetView } from "@/features/classroom/contract";
import { generateInviteCode, StudyGroup } from "@/server/domain/study-group";
import { Student, Teacher, type User } from "@/server/domain/user";
import { Word, WordSet } from "@/server/domain/word-set";
import { ServiceError } from "@/server/errors";
import { StudyGroupRepository } from "@/server/repositories/study-group-repository";
import { UserRepository } from "@/server/repositories/user-repository";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import type { GroupStatisticsObserver } from "@/server/training/observer";
import { AbstractService } from "./abstract-service";

function toGroupView(group: StudyGroup, viewer: User): StudyGroupView {
  const isTeacher = viewer instanceof Teacher && group.isTaughtBy(viewer);
  return {
    id: group.id,
    name: group.name,
    inviteCode: isTeacher ? group.getInviteCode() : null,
    studentCount: group.getStudentIds().length,
    sharedWordSetIds: group.getSharedWordSetIds(),
  };
}

function toWordSetView(wordSet: WordSet): WordSetView {
  return {
    id: wordSet.id,
    title: wordSet.title,
    description: wordSet.description,
    isPublic: wordSet.isPublic,
    wordCount: wordSet.getWordCount(),
  };
}

/*Course project: Facade. One entry point for the classroom: groups, invite codes, the teacher's word sets
  and the group statistics. A group of another teacher is reported as not found*/
export class ClassroomService extends AbstractService {
  private readonly groups = StudyGroupRepository.getInstance();
  private readonly wordSets = WordSetRepository.getInstance();
  private readonly users = UserRepository.getInstance();
  private readonly currentUser: User;
  private readonly groupStatistics: GroupStatisticsObserver;

  constructor(currentUser: User, groupStatistics: GroupStatisticsObserver) {
    super();
    this.currentUser = currentUser;
    this.groupStatistics = groupStatistics;
  }

  getName(): string {
    return "classroom";
  }

  async createGroup(name: string): Promise<StudyGroupView> {
    const teacher = this.requireTeacher();
    const group = new StudyGroup({
      id: randomUUID(),
      name,
      teacherId: teacher.id,
      inviteCode: generateInviteCode(),
      studentIds: [],
      sharedWordSetIds: [],
    });
    await this.groups.save(group);
    return toGroupView(group, teacher);
  }

  async renewInviteCode(groupId: string): Promise<string> {
    const group = await this.ownGroup(groupId);
    const code = group.renewInviteCode();
    await this.groups.save(group);
    return code;
  }

  /*Joining twice is not an error, the student simply stays in the group*/
  async joinGroup(inviteCode: string): Promise<StudyGroupView> {
    const student = this.requireStudent();
    const group = await this.groups.findByInviteCode(inviteCode);
    if (!group || !group.matchesInviteCode(inviteCode)) {
      throw new ServiceError(404, "Invalid invite code");
    }
    if (!group.hasStudent(student)) {
      group.addStudent(student);
      await this.groups.save(group);
      this.groupStatistics.invalidate(group.id);
    }
    return toGroupView(group, student);
  }

  async removeStudent(groupId: string, studentId: string): Promise<void> {
    const group = await this.ownGroup(groupId);
    const student = await this.users.findById(studentId);
    if (!(student instanceof Student) || !group.hasStudent(student)) {
      throw new ServiceError(404, "Student is not in the group");
    }
    group.removeStudent(student);
    await this.groups.save(group);
    this.groupStatistics.invalidate(group.id);
  }

  /*Creates a set of the teacher or replaces one of the teacher's own sets. Returns the id of the set.
    Starter sets stay the same for everyone: a teacher changes a copy, saved here as a new own set.
    A new set is private; a replaced set keeps the visibility stored in the database*/
  async saveWordSet(input: WordSetInput): Promise<string> {
    const teacher = this.requireTeacher();
    const wordSetId = input.wordSetId ?? randomUUID();
    let isPublic = false;
    if (input.wordSetId !== undefined) {
      const existing = await this.wordSets.findById(input.wordSetId);
      if (!existing || !existing.isOwnedBy(teacher)) {
        throw new ServiceError(404, "Word set not found");
      }
      isPublic = existing.isPublic;
    }

    const wordSet = new WordSet(wordSetId, input.title, input.description ?? null, [], teacher.id, isPublic);
    for (const word of input.words) {
      wordSet.addWord(
        new Word(
          randomUUID(),
          word.englishWord,
          word.ukrainianTranslation,
          word.exampleSentence ?? null,
          word.category ?? null,
          word.difficulty ?? null
        )
      );
    }
    await this.wordSets.save(wordSet);
    return wordSet.id;
  }

  /*A teacher shares an own set or a public one*/
  async shareWordSet(groupId: string, wordSetId: string): Promise<void> {
    const group = await this.ownGroup(groupId);
    const wordSet = await this.wordSets.findById(wordSetId);
    if (!wordSet || !(wordSet.isPublic || wordSet.isOwnedBy(this.requireTeacher()))) {
      throw new ServiceError(404, "Word set not found");
    }
    group.shareWordSet(wordSet);
    await this.groups.save(group);
    this.groupStatistics.invalidate(group.id);
  }

  /*Only an own set can be deleted, starter sets belong to everyone*/
  async deleteWordSet(wordSetId: string): Promise<void> {
    const teacher = this.requireTeacher();
    const wordSet = await this.wordSets.findById(wordSetId);
    if (!wordSet || !wordSet.isOwnedBy(teacher)) {
      throw new ServiceError(404, "Word set not found");
    }
    /*The database removes the set from every group it was shared with, so their statistics change too*/
    const groupIds = await this.groups.findGroupIdsSharing(wordSetId);
    await this.wordSets.delete(wordSetId);
    for (const groupId of groupIds) {
      this.groupStatistics.invalidate(groupId);
    }
  }

  /*Student: public sets and the sets of the student's groups. Teacher: the teacher's own sets*/
  async getAvailableWordSets(): Promise<WordSetView[]> {
    const user = this.currentUser;
    const sets = user instanceof Teacher ? await this.wordSets.findByOwner(user) : await this.wordSets.findAvailableFor(this.requireStudent());
    return sets.map(toWordSetView);
  }

  async getGroups(): Promise<StudyGroupView[]> {
    const user = this.currentUser;
    const groups = user instanceof Teacher ? await this.groups.findByTeacher(user) : await this.groups.findByStudent(this.requireStudent());
    return groups.map((group) => toGroupView(group, user));
  }

  async getGroupStatistics(groupId: string): Promise<GroupStatistics> {
    await this.ownGroup(groupId);
    return this.groupStatistics.getStudentResults(groupId);
  }

  private requireTeacher(): Teacher {
    if (!(this.currentUser instanceof Teacher)) {
      throw new ServiceError(403, "Teacher role is required");
    }
    return this.currentUser;
  }

  private requireStudent(): Student {
    if (!(this.currentUser instanceof Student)) {
      throw new ServiceError(403, "Student role is required");
    }
    return this.currentUser;
  }

  private async ownGroup(groupId: string): Promise<StudyGroup> {
    const teacher = this.requireTeacher();
    const group = await this.groups.findById(groupId);
    if (!group || !group.isTaughtBy(teacher)) {
      throw new ServiceError(404, "Group not found");
    }
    return group;
  }
}
