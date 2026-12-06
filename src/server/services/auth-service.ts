import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createSessionToken, verifySessionToken } from "@/auth/session";
import { createUser, type User } from "@/server/domain/user";
import { ServiceError } from "@/server/errors";
import { UserRepository } from "@/server/repositories/user-repository";
import { AbstractService } from "./abstract-service";

const PASSWORD_HASH_ROUNDS = 10;

/*Registration, login, logout and the current user. The token is the existing HMAC session token.
  The token is stateless, so logout puts it on a revocation list of this process; the route layer also removes the cookie.
  One instance per process, created in the composition root*/
export class AuthService extends AbstractService {
  private readonly users = UserRepository.getInstance();
  private readonly revokedTokens = new Set<string>();

  getName(): string {
    return "auth";
  }

  async register(name: string, email: string, password: string): Promise<User> {
    if (await this.users.findByEmail(email)) {
      throw new ServiceError(409, "Email is already registered");
    }

    const user = createUser({ id: randomUUID(), name, email, role: "user" }, null);
    await this.users.save(user, await bcrypt.hash(password, PASSWORD_HASH_ROUNDS));
    return user;
  }

  /*Returns the session token*/
  async login(email: string, password: string): Promise<string> {
    const user = await this.users.findByEmail(email);
    if (!user || !(await user.verifyPassword(password))) {
      throw new ServiceError(401, "Invalid email or password");
    }
    return createSessionToken(user.toAppUser());
  }

  logout(token: string): void {
    this.revokedTokens.add(token);
    /*An expired token is rejected by its signature check anyway, so the list keeps only live tokens*/
    for (const revoked of this.revokedTokens) {
      if (!verifySessionToken(revoked)) {
        this.revokedTokens.delete(revoked);
      }
    }
  }

  getCurrentUser(token: string | undefined): User | null {
    if (token === undefined || this.revokedTokens.has(token)) {
      return null;
    }
    const appUser = verifySessionToken(token);
    return appUser ? createUser(appUser, null) : null;
  }
}
