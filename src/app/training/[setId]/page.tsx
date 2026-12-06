import { redirect } from "next/navigation";
import { practiceHref } from "@/features/training/practice-ui";

type PageProps = {
  params: Promise<{
    setId: string;
  }>;
};

/*Training of a set now runs on /practice through ITrainingApi (Quiz or Flashcards, both directions).
  This address only forwards there, so old links keep working*/
export default async function TrainingSessionPage({ params }: PageProps) {
  const { setId } = await params;
  redirect(practiceHref(setId));
}
