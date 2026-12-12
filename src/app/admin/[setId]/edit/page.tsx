import { PageHeader } from "@/components/ui/page-header";
import { WordSetForm } from "@/components/WordSetForm";
import { EmptyState } from "@/components/ui/empty-state";
import { getWordSetById } from "@/features/word-sets/repository";
import { requireAuth } from "@/auth/session";
import Link from "next/link";

type PageProps = {
  params: Promise<{
    setId: string;
  }>;
};

export default async function EditWordSetPage({ params }: PageProps) {
  const resolvedParams = await params;
  const user = await requireAuth();
  const found = await getWordSetById(resolvedParams.setId);
  /*A teacher opens own sets and starter sets; a private set of another teacher is not found*/
  const wordSet = found && (found.ownerId === null || found.ownerId === user.id) ? found : null;

  if (!wordSet) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-16">
        <EmptyState
          title="Set not found"
          description="The vocabulary set you want to edit does not exist in the database."
        />
        <div className="mt-6 flex justify-center">
          <Link href="/admin" className="text-sm font-medium text-blue-600 hover:underline">
            &larr; Back to Admin Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const firstWord = wordSet.words && wordSet.words.length > 0 ? wordSet.words[0] : null;
  
  /*Form the initial data for the form, including title, description, category, difficulty, and words*/
  const initialData = {
    title: wordSet.title,
    description: wordSet.description || "",
    category: firstWord?.category || "",
    difficulty: (firstWord?.difficulty || "") as "easy" | "medium" | "hard" | "",
    words: wordSet.words && wordSet.words.length > 0 
      ? wordSet.words.map(w => ({
          englishWord: w.englishWord,
          ukrainianTranslation: w.ukrainianTranslation,
          exampleSentence: w.exampleSentence || "",
          category: w.category || undefined,
          difficulty: w.difficulty || undefined
        }))
      : [] 
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Link href="/admin" className="mb-6 inline-block text-sm font-medium text-blue-600 hover:underline">
        &larr; Back to Admin Dashboard
      </Link>
      
      {wordSet.ownerId === user.id ? (
        <PageHeader
          eyebrow="Admin"
          title="Edit Word Set"
          description="Update the details of an existing vocabulary set."
        />
      ) : (
        <PageHeader
          eyebrow="Admin"
          title="Copy Starter Set"
          description="Starter sets stay the same for everyone. Saving creates your own private copy, share it with a group on the Groups page."
        />
      )}
      
      <div className="mt-8">
        <WordSetForm initialData={initialData} isEditMode={true} wordSetId={wordSet.id} />
      </div>
    </div>
  );
}