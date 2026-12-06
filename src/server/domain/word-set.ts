import { TrainingDirection } from "@/features/training/contract";

export class Word {
  readonly id: string;
  readonly englishWord: string;
  readonly ukrainianTranslation: string;
  readonly exampleSentence: string | null;

  constructor(id: string, englishWord: string, ukrainianTranslation: string, exampleSentence: string | null) {
    this.id = id;
    this.englishWord = englishWord;
    this.ukrainianTranslation = ukrainianTranslation;
    this.exampleSentence = exampleSentence;
  }

  getPrompt(direction: TrainingDirection): string {
    return direction === TrainingDirection.EN_UA ? this.englishWord : this.ukrainianTranslation;
  }

  getAnswer(direction: TrainingDirection): string {
    return direction === TrainingDirection.EN_UA ? this.ukrainianTranslation : this.englishWord;
  }
}

/*Composition: a word set owns its words*/
export class WordSet {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly words: Word[];

  constructor(id: string, title: string, description: string | null, words: Word[]) {
    this.id = id;
    this.title = title;
    this.description = description;
    this.words = words;
  }

  getWordCount(): number {
    return this.words.length;
  }
}
