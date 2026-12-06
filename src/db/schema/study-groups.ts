import { pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";
import { wordSets } from "./word-sets";

/*Course project: a teacher's group of students. The invite code is how a student joins*/
export const studyGroups = pgTable("study_groups", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  teacherId: uuid("teacher_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/*Students of a group (StudyGroup.students on the class diagram)*/
export const studyGroupStudents = pgTable(
  "study_group_students",
  {
    groupId: uuid("group_id")
      .references(() => studyGroups.id, { onDelete: "cascade" })
      .notNull(),
    studentId: uuid("student_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.studentId] })]
);

/*Word sets shared with a group (StudyGroup.sharedSets on the class diagram)*/
export const studyGroupWordSets = pgTable(
  "study_group_word_sets",
  {
    groupId: uuid("group_id")
      .references(() => studyGroups.id, { onDelete: "cascade" })
      .notNull(),
    wordSetId: text("word_set_id")
      .references(() => wordSets.id, { onDelete: "cascade" })
      .notNull(),
    sharedAt: timestamp("shared_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.wordSetId] })]
);
