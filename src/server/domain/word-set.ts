import { TrainingDirection } from "@/features/training/contract";
import { ServiceError } from "@/server/errors";
import type { Teacher } from "./user";

export class Word {
  readonly id: string;
  readonly englishWord: string;
  readonly ukrainianTranslation: string;
  readonly exampleSentence: string | null;
  /*Topic and level of the word, as the words table keeps them. The catalog shows them on the set card*/
  readonly category: string | null;
  readonly difficulty: string | null;

  constructor(
    id: string,
    englishWord: string,
    ukrainianTranslation: string,
    exampleSentence: string | null,
    category: string | null = null,
    difficulty: string | null = null
  ) {
    this.id = id;
    this.englishWord = englishWord;
    this.ukrainianTranslation = ukrainianTranslation;
    this.exampleSentence = exampleSentence;
    this.category = category;
    this.difficulty = difficulty;
  }

  getPrompt(direction: TrainingDirection): string {
    return direction === TrainingDirection.EN_UA ? this.englishWord : this.ukrainianTranslation;
  }

  getAnswer(direction: TrainingDirection): string {
    return direction === TrainingDirection.EN_UA ? this.ukrainianTranslation : this.englishWord;
  }
}

/*Composition: a word set owns its words, a word does not exist without its set*/
export class WordSet {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly words: Word[];
  /*The teacher who owns the set (WordSet.owner on the class diagram). Null for the starter sets*/
  readonly ownerId: string | null;
  readonly isPublic: boolean;

  constructor(
    id: string,
    title: string,
    description: string | null,
    words: Word[],
    ownerId: string | null = null,
    isPublic: boolean = true
  ) {
    this.id = id;
    this.title = title;
    this.description = description;
    this.words = [...words];
    this.ownerId = ownerId;
    this.isPublic = isPublic;
  }

  addWord(word: Word): void {
    if (this.words.some((existing) => existing.id === word.id)) {
      throw new ServiceError(409, "The word is already in the set");
    }
    this.words.push(word);
  }

  removeWord(wordId: string): void {
    const index = this.words.findIndex((word) => word.id === wordId);
    if (index === -1) {
      throw new ServiceError(404, "Word not found");
    }
    this.words.splice(index, 1);
  }

  getWordCount(): number {
    return this.words.length;
  }

  isOwnedBy(teacher: Teacher): boolean {
    return this.ownerId === teacher.id;
  }
}
