import bcrypt from "bcryptjs";
import type { AppUser, UserRole } from "@/auth/users";

/*Roles of the course model are stored in users.role: Student = "user", Teacher = "admin"*/
export abstract class User {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  /*null for a user restored from the session token: the hash never leaves the database*/
  private readonly passwordHash: string | null;

  constructor(id: string, name: string, email: string, passwordHash: string | null) {
    this.id = id;
    this.name = name;
    this.email = email;
    this.passwordHash = passwordHash;
  }

  abstract getRole(): UserRole;

  async verifyPassword(password: string): Promise<boolean> {
    if (this.passwordHash === null) {
      return false;
    }
    return bcrypt.compare(password, this.passwordHash);
  }

  toAppUser(): AppUser {
    return { id: this.id, name: this.name, email: this.email, role: this.getRole() };
  }
}

export class Student extends User {
  getRole(): UserRole {
    return "user";
  }
}

export class Teacher extends User {
  getRole(): UserRole {
    return "admin";
  }
}

export function createUser(
  record: { id: string; name: string; email: string; role: UserRole },
  passwordHash: string | null
): User {
  return record.role === "admin"
    ? new Teacher(record.id, record.name, record.email, passwordHash)
    : new Student(record.id, record.name, record.email, passwordHash);
}
