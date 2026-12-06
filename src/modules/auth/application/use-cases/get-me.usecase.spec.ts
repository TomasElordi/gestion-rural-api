import { UnauthorizedException } from '@nestjs/common';
import type { User } from '@prisma/client';
import type { UserRepository } from '../../domain/repositories/user.repository';
import { GetMeUseCase } from './get-me.usecase';

const jwtUser = {
  sub: 'user-1',
  email: 'ana@example.com',
  orgId: 'org-1',
  role: 'owner',
};

const buildUseCase = (user: Partial<User> | null) => {
  const users = { findById: jest.fn().mockResolvedValue(user) };
  return {
    users,
    useCase: new GetMeUseCase(users as unknown as UserRepository),
  };
};

describe('GetMeUseCase', () => {
  it('returns the token claims plus the full name from the database', async () => {
    const { users, useCase } = buildUseCase({
      id: 'user-1',
      email: 'ana@example.com',
      fullName: 'Ana Pérez',
    });

    await expect(useCase.execute(jwtUser)).resolves.toEqual({
      ...jwtUser,
      id: 'user-1',
      fullName: 'Ana Pérez',
    });
    expect(users.findById).toHaveBeenCalledWith('user-1');
  });

  it('returns a null full name when the user has none', async () => {
    const { useCase } = buildUseCase({
      id: 'user-1',
      email: 'ana@example.com',
      fullName: null,
    });
    await expect(useCase.execute(jwtUser)).resolves.toMatchObject({
      fullName: null,
    });
  });

  it('rejects a token whose user no longer exists', async () => {
    const { useCase } = buildUseCase(null);
    await expect(useCase.execute(jwtUser)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
