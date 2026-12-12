import type { AppUser } from "@/auth/users";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import { Student, createUser } from "@/server/domain/user";

/*Course project: the word sets a visitor may see, the same rule as the WordSetAccessHandler of the training.
  Guest: public sets. Student: public sets and the sets shared with their groups. Teacher: public sets and own sets*/
export async function filterVisibleWordSets<T extends { id: string; isPublic: boolean; ownerId: string | null }>(
  user: AppUser | null,
  sets: T[]
): Promise<T[]> {
  if (user === null) {
    return sets.filter((set) => set.isPublic);
  }
  const domainUser = createUser(user, null);
  if (!(domainUser instanceof Student)) {
    return sets.filter((set) => set.isPublic || set.ownerId === user.id);
  }
  const available = await WordSetRepository.getInstance().findAvailableFor(domainUser);
  const availableIds = new Set(available.map((set) => set.id));
  return sets.filter((set) => availableIds.has(set.id));
}
