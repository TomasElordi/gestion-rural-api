import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { UserRepository } from '../../domain/repositories/user.repository';
import { PasswordService } from '../services/password.service';
import { EmailService } from '../../../email/application/services/email.service';

@Injectable()
export class ResetPasswordUseCase {
  private readonly logger = new Logger(ResetPasswordUseCase.name);

  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordService: PasswordService,
    private readonly emailService: EmailService,
  ) {}

  async execute(
    token: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    // Buscar usuario por token
    const user = await this.userRepository.findByResetToken(token);

    if (!user) {
      throw new NotFoundException(
        'Token de restablecimiento inválido o expirado',
      );
    }

    // Verificar que el token no haya expirado
    if (!user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
      // Limpiar el token expirado
      await this.userRepository.clearResetToken(user.id);
      throw new BadRequestException('El token de restablecimiento ha expirado');
    }

    // Hashear la nueva contraseña
    const passwordHash = await this.passwordService.hash(newPassword);

    // Actualizar la contraseña
    await this.userRepository.setPasswordHash(user.id, passwordHash);

    // Limpiar el token de reset (ya fue usado)
    await this.userRepository.clearResetToken(user.id);

    // Invalidar todos los refresh tokens por seguridad
    // Esto obliga al usuario a hacer login de nuevo en todos los dispositivos
    await this.userRepository.setRefreshTokenHash(user.id, null);

    this.logger.log(`Password reset successful for user: ${user.id}`);

    // Enviar notificación de cambio de contraseña
    try {
      await this.emailService.sendPasswordChangedNotification(user.email);
    } catch (error) {
      // No fallamos la operación si el email no se puede enviar
      this.logger.error(
        `Failed to send password changed notification to ${user.email}`,
        error,
      );
    }

    return {
      message:
        'Tu contraseña ha sido cambiada exitosamente. Por favor inicia sesión con tu nueva contraseña.',
    };
  }
}
