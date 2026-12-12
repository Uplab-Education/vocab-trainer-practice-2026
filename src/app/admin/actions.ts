"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuth, sessionCookieName } from "@/auth/session";
import { MAX_WORDS_PER_SET, type WordInput, type WordSetInput } from "@/features/classroom/contract";
import { getWordSetById } from "@/features/word-sets/repository";
import { getApiServer } from "@/server";
import type { ApiResponse } from "@/server/api/types";

/*Course project: the admin panel is the teacher's UI for word sets. Saving goes through the ApiServer
  (teacher chain, then ClassroomService.saveWordSet), like every other change of the model.
  The teacher sees and changes own sets; starter sets (no owner) are only copied*/

type FormWord = { englishWord: string; ukrainianTranslation: string; exampleSentence?: string; category?: string; difficulty?: string };

type ImportedSet = {
  title: string;
  category: string;
  difficulty: string;
  rows: { englishWord: string; ukrainianTranslation: string }[];
};

function readForm(formData: FormData): Omit<WordSetInput, "wordSetId"> {
  const category = formData.get("category") as string;
  const difficulty = formData.get("difficulty") as string;
  const formWords = JSON.parse((formData.get("words") as string) || "[]") as FormWord[];

  /*The model keeps category and difficulty on every word. A word sent without them gets the set's values*/
  const words: WordInput[] = formWords.map((word) => ({
    englishWord: word.englishWord,
    ukrainianTranslation: word.ukrainianTranslation,
    exampleSentence: word.exampleSentence || null,
    category: word.category || category,
    difficulty: word.difficulty || difficulty,
  }));

  return {
    title: formData.get("title") as string,
    description: (formData.get("description") as string) || null,
    words,
  };
}

/*The ApiServer checks the session (also a logged-out token) and the teacher role, like for the /api/services routes*/
async function callApiServer(method: string, path: string, body: unknown): Promise<ApiResponse> {
  const token = (await cookies()).get(sessionCookieName)?.value;
  return getApiServer().handleRequest({ method, path, body, token });
}

function errorOf(response: ApiResponse): string {
  return (response.body as { error: string }).error;
}

async function saveThroughApiServer(input: WordSetInput): Promise<string> {
  const response = await callApiServer("POST", "/classroom/word-sets", input);
  if (response.status >= 400) {
    throw new Error(errorOf(response));
  }
  return (response.body as { wordSetId: string }).wordSetId;
}

function refreshCatalog(id: string) {
  revalidatePath("/admin");
  revalidatePath("/word-sets");
  revalidatePath(`/word-sets/${id}`);
}

/*A new set of the teacher is private: students get it when the teacher shares it with their group*/
export async function createWordSet(formData: FormData) {
  const id = await saveThroughApiServer(readForm(formData));
  refreshCatalog(id);
  redirect("/admin");
}

/*CSV import: the parsed rows become a new private set of the teacher, saved like a set made in the form.
  A rejected import returns its reason for the page to show; a saved one redirects to /admin*/
export async function importWordSet(imported: ImportedSet): Promise<{ error: string }> {
  const words: WordInput[] = imported.rows
    .filter((row) => row.englishWord && row.ukrainianTranslation)
    .map((row) => ({ ...row, category: imported.category, difficulty: imported.difficulty }));
  if (words.length === 0) {
    return { error: "The file has no rows with both an English word and a Ukrainian translation." };
  }
  if (words.length > MAX_WORDS_PER_SET) {
    return { error: `A set can have at most ${MAX_WORDS_PER_SET} words, the file has ${words.length}.` };
  }
  const response = await callApiServer("POST", "/classroom/word-sets", { title: imported.title, description: null, words });
  if (response.status >= 400) {
    return { error: errorOf(response) };
  }
  const id = (response.body as { wordSetId: string }).wordSetId;
  refreshCatalog(id);
  redirect("/admin");
}

/*An own set is replaced. A starter set stays the same for everyone, so the teacher's changes become a private copy*/
export async function updateWordSet(id: string, formData: FormData) {
  const user = await requireAuth();
  const existing = await getWordSetById(id);
  /*Only an own set or a starter set; a private set of another teacher is not found, as on the edit page*/
  if (!existing || (existing.ownerId !== null && existing.ownerId !== user.id)) {
    throw new Error("Word set not found");
  }
  const input = readForm(formData);
  const savedId =
    existing.ownerId === user.id
      ? await saveThroughApiServer({ ...input, wordSetId: id })
      : await saveThroughApiServer(input);
  refreshCatalog(savedId);
  redirect("/admin");
}

/*Only an own set can be deleted (ClassroomService.deleteWordSet), starter sets belong to everyone*/
export async function deleteWordSet(id: string) {
  const response = await callApiServer("DELETE", `/classroom/word-sets/${id}`, null);
  if (response.status >= 400) {
    throw new Error(errorOf(response));
  }
  refreshCatalog(id);
}
