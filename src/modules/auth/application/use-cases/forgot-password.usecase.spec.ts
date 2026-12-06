import { ConfigService } from '@nestjs/config';
import { ForgotPasswordUseCase } from './forgot-password.usecase';
import { UserRepository } from '../../domain/repositories/user.repository';
import { EmailService } from '../../../email/application/services/email.service';

describe('ForgotPasswordUseCase', () => {
  const user = { id: 'user-1', email: 'a@b.com' };
  let repo: { findByEmail: jest.Mock; setResetToken: jest.Mock };
  let email: { sendPasswordResetEmail: jest.Mock };
  let useCase: ForgotPasswordUseCase;

  beforeEach(() => {
    repo = {
      findByEmail: jest.fn(),
      setResetToken: jest.fn().mockResolvedValue(undefined),
    };
    email = { sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined) };
    const config = new ConfigService({ PASSWORD_RESET_TTL: '30m' });
    useCase = new ForgotPasswordUseCase(
      repo as unknown as UserRepository,
      email as unknown as EmailService,
      config,
    );
  });

  it('guarda el token y envía el email con el mismo token', async () => {
    repo.findByEmail.mockResolvedValue(user);

    await useCase.execute(user.email);

    const [userId, token, expiry] = repo.setResetToken.mock.calls[0] as [
      string,
      string,
      Date,
    ];
    expect(userId).toBe(user.id);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(expiry.getTime() - Date.now()).toBeGreaterThan(29 * 60 * 1000);
    expect(email.sendPasswordResetEmail).toHaveBeenCalledWith(
      user.email,
      token,
      30 * 60 * 1000,
    );
  });

  it('no envía nada si el email no existe, y responde igual', async () => {
    repo.findByEmail.mockResolvedValue(null);

    const res = await useCase.execute('nadie@b.com');

    expect(repo.setResetToken).not.toHaveBeenCalled();
    expect(email.sendPasswordResetEmail).not.toHaveBeenCalled();
    expect(res.message).toContain('Si el correo existe');
  });

  it('no expone un fallo del envío', async () => {
    repo.findByEmail.mockResolvedValue(user);
    email.sendPasswordResetEmail.mockRejectedValue(new Error('resend down'));

    await expect(useCase.execute(user.email)).resolves.toHaveProperty(
      'message',
    );
  });
});
