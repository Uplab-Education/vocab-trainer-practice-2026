import { boolean, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users";

/*Table for Word Sets*/
export const wordSets = pgTable("word_sets", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  /*Course project: the teacher who owns the set. Null for the starter sets and the sets made in the admin panel*/
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  /*A public set is open to everyone, a private one to its owner and to the groups it is shared with*/
  isPublic: boolean("is_public").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/*Table for Words*/
export const words = pgTable("words", {
  id: text("id").primaryKey(),
  wordSetId: text("word_set_id")
    .references(() => wordSets.id, { onDelete: "cascade" })
    .notNull(),
  englishWord: text("english_word").notNull(),
  ukrainianTranslation: text("ukrainian_translation").notNull(),
  category: text("category"),
  difficulty: text("difficulty"),
  exampleSentence: text("example_sentence"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/*Define Relations (for easy querying later)*/
export const wordSetsRelations = relations(wordSets, ({ many }) => ({
  words: many(words),
}));

export const wordsRelations = relations(words, ({ one }) => ({
  wordSet: one(wordSets, {
    fields: [words.wordSetId],
    references: [wordSets.id],
  }),
}));
