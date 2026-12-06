import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/auth/session";
import { EmptyState } from "@/components/ui/empty-state";
import { TrainingDirection, TrainingMode } from "@/features/training/contract";
import { getWordSetById } from "@/features/word-sets/repository";
import { TrainingSessionRepository } from "@/server/repositories/training-session-repository";
import { PracticeClient } from "./PracticeClient";

type PageProps = {
  params: Promise<{ setId: string }>;
};

/*Course project: training through the Remote Proxy. The page checks the login and the set and reads the settings
  of an unfinished session, everything else goes through ITrainingApi (TrainingApiClient -> ApiServer -> TrainingService)*/
export default async function PracticePage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const { setId } = await params;
  const wordSet = await getWordSetById(setId);

  if (!wordSet || wordSet.words.length === 0) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-16">
        <EmptyState
          title={wordSet ? "No words yet" : "Set not found"}
          description={wordSet ? "This word set has no words to practice." : "The vocabulary set you are looking for does not exist."}
        />
        <div className="mt-6 flex justify-center">
          <Link href="/word-sets" className="text-sm font-medium text-blue-600 hover:underline">
            &larr; Back to Word Sets
          </Link>
        </div>
      </div>
    );
  }

  /*The form starts with the mode and direction of the unfinished session, so pressing Start resumes it*/
  const active = await TrainingSessionRepository.getInstance().findActiveByStudent(user.id, wordSet.id);

  return (
    <div className="min-h-full bg-slate-50/50">
      <PracticeClient
        wordSetId={wordSet.id}
        title={wordSet.title}
        initialMode={active?.mode ?? TrainingMode.QUIZ}
        initialDirection={active?.direction ?? TrainingDirection.EN_UA}
      />
    </div>
  );
}
