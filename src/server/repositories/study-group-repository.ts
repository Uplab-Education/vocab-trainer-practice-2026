import { and, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { studyGroups, studyGroupStudents, studyGroupWordSets } from "@/db/schema/study-groups";
import { normalizeInviteCode, StudyGroup } from "@/server/domain/study-group";
import type { Student, Teacher } from "@/server/domain/user";

type GroupRow = typeof studyGroups.$inferSelect;

/*Course project: Singleton repository for study_groups and its two link tables*/
export class StudyGroupRepository {
  private static instance: StudyGroupRepository | undefined;

  private constructor() {}

  static getInstance(): StudyGroupRepository {
    if (!StudyGroupRepository.instance) {
      StudyGroupRepository.instance = new StudyGroupRepository();
    }
    return StudyGroupRepository.instance;
  }

  async findById(id: string): Promise<StudyGroup | null> {
    const rows = await db.select().from(studyGroups).where(eq(studyGroups.id, id));
    return (await this.assemble(rows))[0] ?? null;
  }

  async findByInviteCode(code: string): Promise<StudyGroup | null> {
    const rows = await db.select().from(studyGroups).where(eq(studyGroups.inviteCode, normalizeInviteCode(code)));
    return (await this.assemble(rows))[0] ?? null;
  }

  async findByStudent(student: Student): Promise<StudyGroup[]> {
    const rows = await db
      .select()
      .from(studyGroups)
      .where(inArray(studyGroups.id, this.groupIdsOf(student.id)))
      .orderBy(studyGroups.name);
    return this.assemble(rows);
  }

  async findByTeacher(teacher: Teacher): Promise<StudyGroup[]> {
    const rows = await db.select().from(studyGroups).where(eq(studyGroups.teacherId, teacher.id)).orderBy(studyGroups.name);
    return this.assemble(rows);
  }

  /*Only the ids: the GroupStatisticsObserver needs them after every answer*/
  async findGroupIdsOfStudent(studentId: string): Promise<string[]> {
    const rows = await this.groupIdsOf(studentId);
    return rows.map((row) => row.groupId);
  }

  /*Groups a word set is shared with: their statistics change when the set is deleted*/
  async findGroupIdsSharing(wordSetId: string): Promise<string[]> {
    const rows = await db
      .select({ groupId: studyGroupWordSets.groupId })
      .from(studyGroupWordSets)
      .where(eq(studyGroupWordSets.wordSetId, wordSetId));
    return rows.map((row) => row.groupId);
  }

  /*Insert or update the group, then bring both link tables in line with it*/
  async save(group: StudyGroup): Promise<void> {
    const studentIds = group.getStudentIds();
    const wordSetIds = group.getSharedWordSetIds();

    await db.transaction(async (tx) => {
      await tx
        .insert(studyGroups)
        .values({ id: group.id, name: group.name, inviteCode: group.getInviteCode(), teacherId: group.teacherId })
        .onConflictDoUpdate({ target: studyGroups.id, set: { name: group.name, inviteCode: group.getInviteCode() } });

      await tx
        .delete(studyGroupStudents)
        .where(
          and(
            eq(studyGroupStudents.groupId, group.id),
            studentIds.length > 0 ? notInArray(studyGroupStudents.studentId, studentIds) : undefined
          )
        );
      if (studentIds.length > 0) {
        await tx
          .insert(studyGroupStudents)
          .values(studentIds.map((studentId) => ({ groupId: group.id, studentId })))
          .onConflictDoNothing();
      }

      await tx
        .delete(studyGroupWordSets)
        .where(
          and(
            eq(studyGroupWordSets.groupId, group.id),
            wordSetIds.length > 0 ? notInArray(studyGroupWordSets.wordSetId, wordSetIds) : undefined
          )
        );
      if (wordSetIds.length > 0) {
        await tx
          .insert(studyGroupWordSets)
          .values(wordSetIds.map((wordSetId) => ({ groupId: group.id, wordSetId })))
          .onConflictDoNothing();
      }
    });
  }

  async delete(id: string): Promise<void> {
    await db.delete(studyGroups).where(eq(studyGroups.id, id));
  }

  private groupIdsOf(studentId: string) {
    return db
      .select({ groupId: studyGroupStudents.groupId })
      .from(studyGroupStudents)
      .where(eq(studyGroupStudents.studentId, studentId));
  }

  /*Two queries for any number of groups instead of two per group*/
  private async assemble(rows: GroupRow[]): Promise<StudyGroup[]> {
    if (rows.length === 0) {
      return [];
    }
    const ids = rows.map((row) => row.id);
    const [members, shared] = await Promise.all([
      db.select().from(studyGroupStudents).where(inArray(studyGroupStudents.groupId, ids)),
      db.select().from(studyGroupWordSets).where(inArray(studyGroupWordSets.groupId, ids)),
    ]);

    return rows.map(
      (row) =>
        new StudyGroup({
          id: row.id,
          name: row.name,
          teacherId: row.teacherId,
          inviteCode: row.inviteCode,
          studentIds: members.filter((member) => member.groupId === row.id).map((member) => member.studentId),
          sharedWordSetIds: shared.filter((link) => link.groupId === row.id).map((link) => link.wordSetId),
        })
    );
  }
}
