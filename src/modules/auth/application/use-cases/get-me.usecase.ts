import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UserRepository } from '../../domain/repositories/user.repository';
import type { JwtUser } from '../../../../common/decorators/current-user.decorator';

export type MeResponse = JwtUser & {
  id: string;
  fullName: string | null;
};

@Injectable()
export class GetMeUseCase {
  constructor(private readonly users: UserRepository) {}

  /**
   * The access token only carries id, email, org and role, so the
   * profile fields (fullName) are read from the database.
   */
  async execute(jwtUser: JwtUser): Promise<MeResponse> {
    const user = await this.users.findById(jwtUser.sub);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      ...jwtUser,
      id: user.id,
      email: user.email,
      fullName: user.fullName ?? null,
    };
  }
}
