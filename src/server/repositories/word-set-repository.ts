import { desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { studyGroupStudents, studyGroupWordSets } from "@/db/schema/study-groups";
import { words, wordSets } from "@/db/schema/word-sets";
import { deleteWordSetById, getAllWordSets, getWordSetById } from "@/features/word-sets/repository";
import type { Student, Teacher } from "@/server/domain/user";
import { Word, WordSet } from "@/server/domain/word-set";

type WordSetRow = NonNullable<Awaited<ReturnType<typeof getWordSetById>>>;

function toWordSet(row: WordSetRow): WordSet {
  const items = row.words.map((w) => new Word(w.id, w.englishWord, w.ukrainianTranslation, w.exampleSentence, w.category, w.difficulty));
  return new WordSet(row.id, row.title, row.description, items, row.ownerId, row.isPublic);
}

/*Course project: Singleton repository. Reuses the existing Drizzle functions, adds the mapping to domain classes
  and the queries of the classroom (owner, sets shared with the student's groups)*/
export class WordSetRepository {
  private static instance: WordSetRepository | undefined;

  private constructor() {}

  static getInstance(): WordSetRepository {
    if (!WordSetRepository.instance) {
      WordSetRepository.instance = new WordSetRepository();
    }
    return WordSetRepository.instance;
  }

  async findById(id: string): Promise<WordSet | null> {
    const row = await getWordSetById(id);
    return row ? toWordSet(row) : null;
  }

  async findAll(): Promise<WordSet[]> {
    return (await getAllWordSets()).map(toWordSet);
  }

  /*Public sets and the sets shared with any group of the student*/
  async findAvailableFor(student: Student): Promise<WordSet[]> {
    const sharedWithStudent = db
      .select({ wordSetId: studyGroupWordSets.wordSetId })
      .from(studyGroupWordSets)
      .innerJoin(studyGroupStudents, eq(studyGroupStudents.groupId, studyGroupWordSets.groupId))
      .where(eq(studyGroupStudents.studentId, student.id));

    const rows = await db.query.wordSets.findMany({
      where: or(eq(wordSets.isPublic, true), inArray(wordSets.id, sharedWithStudent)),
      with: { words: true },
      orderBy: [desc(wordSets.createdAt)],
    });
    return rows.map(toWordSet);
  }

  async findByOwner(teacher: Teacher): Promise<WordSet[]> {
    const rows = await db.query.wordSets.findMany({
      where: eq(wordSets.ownerId, teacher.id),
      with: { words: true },
      orderBy: [desc(wordSets.createdAt)],
    });
    return rows.map(toWordSet);
  }

  /*Insert or update the set and replace its words in one transaction (composition: the words go with the set)*/
  async save(wordSet: WordSet): Promise<void> {
    const values = {
      title: wordSet.title,
      description: wordSet.description,
      ownerId: wordSet.ownerId,
      isPublic: wordSet.isPublic,
    };

    await db.transaction(async (tx) => {
      await tx
        .insert(wordSets)
        .values({ id: wordSet.id, ...values })
        .onConflictDoUpdate({ target: wordSets.id, set: values });
      await tx.delete(words).where(eq(words.wordSetId, wordSet.id));
      if (wordSet.words.length > 0) {
        await tx.insert(words).values(
          wordSet.words.map((word) => ({
            id: word.id,
            wordSetId: wordSet.id,
            englishWord: word.englishWord,
            ukrainianTranslation: word.ukrainianTranslation,
            exampleSentence: word.exampleSentence,
            category: word.category,
            difficulty: word.difficulty,
          }))
        );
      }
    });
  }

  async delete(id: string): Promise<void> {
    await deleteWordSetById(id);
  }
}
