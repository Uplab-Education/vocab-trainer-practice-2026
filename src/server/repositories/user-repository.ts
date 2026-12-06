import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { createUser, type User } from "@/server/domain/user";

type UserRow = typeof users.$inferSelect;

function toUser(row: UserRow): User {
  return createUser(row, row.passwordHash);
}

/*Course project: Singleton repository. One instance per process, created on first use*/
export class UserRepository {
  private static instance: UserRepository | undefined;

  private constructor() {}

  static getInstance(): UserRepository {
    if (!UserRepository.instance) {
      UserRepository.instance = new UserRepository();
    }
    return UserRepository.instance;
  }

  async findById(id: string): Promise<User | null> {
    const [row] = await db.select().from(users).where(eq(users.id, id));
    return row ? toUser(row) : null;
  }

  async findByIds(ids: string[]): Promise<User[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await db.select().from(users).where(inArray(users.id, ids));
    return rows.map(toUser);
  }

  async findByEmail(email: string): Promise<User | null> {
    const [row] = await db.select().from(users).where(eq(users.email, email));
    return row ? toUser(row) : null;
  }

  /*Insert or update by id. The hash is written only when the entity is created, so it is passed explicitly*/
  async save(user: User, passwordHash: string): Promise<void> {
    const values = { id: user.id, name: user.name, email: user.email, role: user.getRole(), passwordHash };
    await db.insert(users).values(values).onConflictDoUpdate({ target: users.id, set: values });
  }

  async delete(id: string): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }
}
