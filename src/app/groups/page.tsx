import { PageHeader } from "@/components/ui/page-header";
import { requireAuth } from "@/auth/session";
import { getAllWordSets } from "@/features/word-sets/repository";
import { GroupsClient, type ShareableWordSet } from "./GroupsClient";

/*Course project: study groups. The teacher creates groups and shares sets, the student joins by an invite code.
  All changes go through the ApiServer to the ClassroomService*/
export default async function GroupsPage() {
  const user = await requireAuth();
  const isTeacher = user.role === "admin";

  /*A teacher may share public sets and own sets, the same rule as ClassroomService.shareWordSet.
    Only these reach the page, private sets of other teachers stay on the server*/
  const shareableWordSets: ShareableWordSet[] = (isTeacher ? await getAllWordSets() : [])
    .filter((set) => set.isPublic || set.ownerId === user.id)
    .map((set) => ({ id: set.id, title: set.title }));

  return (
    <>
      <PageHeader
        eyebrow="Classroom"
        title="Study groups"
        description={
          isTeacher
            ? "Create groups, give students the invite code, share word sets and follow the results."
            : "Join a group with the invite code from your teacher to get its word sets."
        }
      />
      <GroupsClient isTeacher={isTeacher} shareableWordSets={shareableWordSets} />
    </>
  );
}
