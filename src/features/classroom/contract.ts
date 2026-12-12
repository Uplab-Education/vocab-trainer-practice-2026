/*Course project: JSON structures of the classroom part of the REST API. Pure types, no server imports*/

export type StudyGroupView = {
  id: string;
  name: string;
  /*Only the teacher of the group sees the code*/
  inviteCode: string | null;
  studentCount: number;
  sharedWordSetIds: string[];
};

export type WordSetView = {
  id: string;
  title: string;
  description: string | null;
  isPublic: boolean;
  wordCount: number;
};

export type WordInput = {
  englishWord: string;
  ukrainianTranslation: string;
  exampleSentence?: string | null;
  category?: string | null;
  difficulty?: string | null;
};

/*The most words one set may have; the ApiServer rejects a bigger set*/
export const MAX_WORDS_PER_SET = 500;

/*wordSetId is given to replace an own set, left out to create a new one.
  Visibility is not part of the input: a new set is always private (ClassroomService)*/
export type WordSetInput = {
  wordSetId?: string;
  title: string;
  description?: string | null;
  words: WordInput[];
};

export type StudentResult = {
  studentId: string;
  name: string;
  answered: number;
  correct: number;
  learnedWords: number;
  accuracy: number;
};

/*Results of the students on the word sets shared with the group*/
export type GroupStatistics = {
  groupId: string;
  name: string;
  accuracy: number;
  students: StudentResult[];
};
