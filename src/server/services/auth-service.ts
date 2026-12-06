import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createSessionToken, verifySessionToken } from "@/auth/session";
import { createUser, type User } from "@/server/domain/user";
import { ServiceError } from "@/server/errors";
import { UserRepository } from "@/server/repositories/user-repository";
import { AbstractService } from "./abstract-service";

const PASSWORD_HASH_ROUNDS = 10;

/*Registration, login and the current user. The token is the existing HMAC session token.
  The token is stateless, so logout is only the removal of the cookie in the route layer*/
export class AuthService extends AbstractService {
  private readonly users = UserRepository.getInstance();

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

  getCurrentUser(token: string | undefined): User | null {
    const appUser = verifySessionToken(token);
    return appUser ? createUser(appUser, null) : null;
  }
}
