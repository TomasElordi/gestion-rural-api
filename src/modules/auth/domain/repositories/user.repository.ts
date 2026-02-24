import { User } from '@prisma/client';

export abstract class UserRepository {
  abstract findByEmail(email: string): Promise<User | null>;
  abstract findById(id: string): Promise<User | null>;

  abstract createUserWithOrg(input: {
    email: string;
    fullName?: string;
    passwordHash: string;
    organizationName: string;
  }): Promise<{ userId: string; organizationId: string }>;

  abstract setRefreshTokenHash(
    userId: string,
    hash: string | null,
  ): Promise<void>;

  abstract setPasswordHash(
    userId: string,
    hash: string,
  ): Promise<void>;

  abstract getOrganizationForUser(
    userId: string,
  ): Promise<{ organizationId: string; role: string } | null>;

  abstract setResetToken(
    userId: string,
    token: string,
    expiry: Date,
  ): Promise<void>;

  abstract findByResetToken(token: string): Promise<User | null>;

  abstract clearResetToken(userId: string): Promise<void>;
}
