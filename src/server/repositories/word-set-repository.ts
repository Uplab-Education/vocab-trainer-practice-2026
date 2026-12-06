import { deleteWordSetById, getAllWordSets, getWordSetById } from "@/features/word-sets/repository";
import { Word, WordSet } from "@/server/domain/word-set";

type WordSetRow = NonNullable<Awaited<ReturnType<typeof getWordSetById>>>;

function toWordSet(row: WordSetRow): WordSet {
  const words = row.words.map((w) => new Word(w.id, w.englishWord, w.ukrainianTranslation, w.exampleSentence));
  return new WordSet(row.id, row.title, row.description, words);
}

/*Course project: Singleton repository. Reuses the existing Drizzle functions, adds only the mapping to domain classes*/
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

  async delete(id: string): Promise<void> {
    await deleteWordSetById(id);
  }
}
