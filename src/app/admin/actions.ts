"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuth, sessionCookieName } from "@/auth/session";
import type { WordInput, WordSetInput } from "@/features/classroom/contract";
import { getWordSetById } from "@/features/word-sets/repository";
import { getApiServer } from "@/server";
import { WordSetRepository } from "@/server/repositories/word-set-repository";

/*Course project: the admin panel is the teacher's UI for word sets. Saving goes through the ApiServer
  (teacher chain, then ClassroomService.saveWordSet), like every other change of the model.
  The teacher sees and changes own sets; starter sets (no owner) are only copied*/

type FormWord = { englishWord: string; ukrainianTranslation: string; exampleSentence?: string };

type ImportedSet = {
  title: string;
  category: string;
  difficulty: string;
  rows: { englishWord: string; ukrainianTranslation: string }[];
};

function readForm(formData: FormData): Omit<WordSetInput, "isPublic" | "wordSetId"> {
  const category = formData.get("category") as string;
  const difficulty = formData.get("difficulty") as string;
  const formWords = JSON.parse((formData.get("words") as string) || "[]") as FormWord[];

  /*The form sets the category and difficulty for the whole set, the model keeps them on every word*/
  const words: WordInput[] = formWords.map((word) => ({
    englishWord: word.englishWord,
    ukrainianTranslation: word.ukrainianTranslation,
    exampleSentence: word.exampleSentence || null,
    category,
    difficulty,
  }));

  return {
    title: formData.get("title") as string,
    description: (formData.get("description") as string) || null,
    words,
  };
}

async function saveThroughApiServer(input: WordSetInput): Promise<string> {
  const token = (await cookies()).get(sessionCookieName)?.value;
  const response = await getApiServer().handleRequest({ method: "POST", path: "/classroom/word-sets", body: input, token });
  if (response.status >= 400) {
    throw new Error((response.body as { error: string }).error);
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
  const id = await saveThroughApiServer({ ...readForm(formData), isPublic: false });
  refreshCatalog(id);
  redirect("/admin");
}

/*CSV import: the parsed rows become a new private set of the teacher, saved like a set made in the form*/
export async function importWordSet(imported: ImportedSet) {
  const words: WordInput[] = imported.rows
    .filter((row) => row.englishWord && row.ukrainianTranslation)
    .map((row) => ({ ...row, category: imported.category, difficulty: imported.difficulty }));
  const id = await saveThroughApiServer({ title: imported.title, description: null, isPublic: false, words });
  refreshCatalog(id);
  redirect("/admin");
}

/*An own set is replaced. A starter set stays the same for everyone, so the teacher's changes become a private copy*/
export async function updateWordSet(id: string, formData: FormData) {
  const user = await requireAuth();
  const existing = await getWordSetById(id);
  if (!existing) {
    throw new Error("Word set not found");
  }
  const input = readForm(formData);
  const savedId =
    existing.ownerId === user.id
      ? await saveThroughApiServer({ ...input, wordSetId: id, isPublic: existing.isPublic })
      : await saveThroughApiServer({ ...input, isPublic: false });
  refreshCatalog(savedId);
  redirect("/admin");
}

/*Only an own set can be deleted, starter sets belong to everyone*/
export async function deleteWordSet(id: string) {
  const user = await requireAuth();
  const wordSets = WordSetRepository.getInstance();
  const existing = await wordSets.findById(id);
  if (!existing || existing.ownerId !== user.id) {
    throw new Error("Word set not found");
  }
  await wordSets.delete(id);
  refreshCatalog(id);
}
