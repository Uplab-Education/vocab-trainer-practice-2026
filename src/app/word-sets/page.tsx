import { PageHeader } from "@/components/ui/page-header";
import { WordSetsClient } from "./WordSetsClient";
import { getAllWordSets } from "@/features/word-sets/repository";
import { filterVisibleWordSets } from "@/features/word-sets/visibility";
import { getCurrentUser } from "@/auth/session";

export default async function WordSetsPage() {
  /*Only the sets the visitor may train on: a student does not see private sets of other groups*/
  const wordSets = await filterVisibleWordSets(await getCurrentUser(), await getAllWordSets());

  return (
    <>
      <PageHeader
        eyebrow="Vocabulary"
        title="Word Sets"
        description="Browse curated vocabulary sets by topic, difficulty, and learning goal."
      />
      
      {/* Pass the database sets to the interactive client component */}
      <WordSetsClient wordSets={wordSets} />
    </>
  );
}
