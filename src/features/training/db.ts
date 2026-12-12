import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import { trainingSessions } from "@/db/schema/progress";
import { wordSets, words } from "@/db/schema/word-sets";

/*Fetch all active sessions for a user directly from DB(PostgreSQL)*/
export async function getActiveSessionsForUser(userId: string) {
  const active = await db
    .select({
      id: wordSets.id,
      title: wordSets.title,
      currentIndex: trainingSessions.currentIndex,
      mode: trainingSessions.mode,
      direction: trainingSessions.direction,
    })
    .from(trainingSessions)
    .innerJoin(wordSets, eq(trainingSessions.wordSetId, wordSets.id))
    .where(
      and(
        eq(trainingSessions.userId, userId),
        eq(trainingSessions.status, "in_progress")
      )
    );

  /*Fetch total words for each active session*/
  const sessionsWithTotals = await Promise.all(
    active.map(async (session) => {
      const setWords = await db.select().from(words).where(eq(words.wordSetId, session.id));
      return {
        ...session,
        totalWords: setWords.length > 0 ? setWords.length : 1
      };
    })
  );

  return sessionsWithTotals;
}
