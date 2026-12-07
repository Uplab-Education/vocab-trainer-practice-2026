import { db } from "@/db";
import { wordSets } from "@/db/schema/word-sets";
import { eq } from "drizzle-orm";

/*Fetch all word sets (including all associated words)*/
export async function getAllWordSets() {
  return await db.query.wordSets.findMany({
    with: {
      words: true,
    },
    orderBy: (sets, { desc }) => [desc(sets.createdAt)],
  });
}

/*Fetch a specific word set by ID (including all its words)*/
export async function getWordSetById(id: string) {
  const result = await db.query.wordSets.findFirst({
    where: eq(wordSets.id, id),
    with: {
      words: true,
    },
  });
  
  return result || null;
}

/*Delete a word set and its associated words (cascade delete)*/
export async function deleteWordSetById(id: string) {
  await db.delete(wordSets).where(eq(wordSets.id, id));
}
