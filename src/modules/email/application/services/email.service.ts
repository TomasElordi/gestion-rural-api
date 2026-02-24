import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend: Resend;
  private readonly fromEmail: string;
  private readonly frontendUrl: string;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    if (!apiKey) {
      this.logger.warn('RESEND_API_KEY is not set. Email functionality will not work.');
    }
    this.resend = new Resend(apiKey);
    this.fromEmail = this.configService.get<string>('EMAIL_FROM', 'noreply@gestionrural.com');
    this.frontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
  }

  async sendPasswordResetEmail(email: string, resetToken: string): Promise<void> {
    const resetUrl = `${this.frontendUrl}/reset-password?token=${resetToken}`;

    try {
      await this.resend.emails.send({
        from: this.fromEmail,
        to: email,
        subject: 'Recuperación de contraseña - Gestión Rural',
        html: this.getPasswordResetTemplate(resetUrl),
      });

      this.logger.log(`Password reset email sent to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send password reset email to ${email}`, error);
      throw new Error('Failed to send password reset email');
    }
  }

  async sendPasswordChangedNotification(email: string): Promise<void> {
    try {
      await this.resend.emails.send({
        from: this.fromEmail,
        to: email,
        subject: 'Tu contraseña ha sido cambiada - Gestión Rural',
        html: this.getPasswordChangedTemplate(),
      });

      this.logger.log(`Password changed notification sent to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send password changed notification to ${email}`, error);
      // No lanzamos error aquí porque el cambio de contraseña ya fue exitoso
    }
  }

  async sendWelcomeEmail(email: string, fullName: string): Promise<void> {
    try {
      await this.resend.emails.send({
        from: this.fromEmail,
        to: email,
        subject: '¡Bienvenido a Gestión Rural! 🌾',
        html: this.getWelcomeTemplate(fullName),
      });

      this.logger.log(`Welcome email sent to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send welcome email to ${email}`, error);
      // No lanzamos error aquí porque el registro ya fue exitoso
    }
  }

  private getPasswordResetTemplate(resetUrl: string): string {
    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #4CAF50; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
            .content { background-color: #f9f9f9; padding: 30px; border-radius: 0 0 5px 5px; }
            .button { display: inline-block; padding: 12px 30px; background-color: #4CAF50; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
            .footer { margin-top: 20px; font-size: 12px; color: #666; text-align: center; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Recuperación de Contraseña</h1>
            </div>
            <div class="content">
              <p>Hola,</p>
              <p>Recibimos una solicitud para restablecer tu contraseña en Gestión Rural.</p>
              <p>Haz clic en el siguiente botón para crear una nueva contraseña:</p>
              <div style="text-align: center;">
                <a href="${resetUrl}" class="button">Restablecer Contraseña</a>
              </div>
              <p>O copia y pega este enlace en tu navegador:</p>
              <p style="word-break: break-all; color: #666;">${resetUrl}</p>
              <p><strong>Este enlace expirará en 1 hora.</strong></p>
              <p>Si no solicitaste restablecer tu contraseña, puedes ignorar este correo de forma segura.</p>
            </div>
            <div class="footer">
              <p>Este es un correo automático, por favor no respondas a este mensaje.</p>
              <p>&copy; ${new Date().getFullYear()} Gestión Rural. Todos los derechos reservados.</p>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  private getPasswordChangedTemplate(): string {
    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #4CAF50; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
            .content { background-color: #f9f9f9; padding: 30px; border-radius: 0 0 5px 5px; }
            .alert { background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0; }
            .footer { margin-top: 20px; font-size: 12px; color: #666; text-align: center; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Contraseña Actualizada</h1>
            </div>
            <div class="content">
              <p>Hola,</p>
              <p>Te confirmamos que tu contraseña de Gestión Rural ha sido cambiada exitosamente.</p>
              <div class="alert">
                <strong>⚠️ Si no realizaste este cambio:</strong><br>
                Por favor contacta a nuestro equipo de soporte inmediatamente, ya que tu cuenta podría estar comprometida.
              </div>
              <p>Fecha y hora del cambio: ${new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}</p>
            </div>
            <div class="footer">
              <p>Este es un correo automático, por favor no respondas a este mensaje.</p>
              <p>&copy; ${new Date().getFullYear()} Gestión Rural. Todos los derechos reservados.</p>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  private getWelcomeTemplate(fullName: string): string {
    const loginUrl = `${this.frontendUrl}/login`;

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #4CAF50; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
            .content { background-color: #f9f9f9; padding: 30px; border-radius: 0 0 5px 5px; }
            .button { display: inline-block; padding: 12px 30px; background-color: #4CAF50; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
            .feature { background-color: white; padding: 15px; margin: 15px 0; border-left: 4px solid #4CAF50; border-radius: 3px; }
            .footer { margin-top: 20px; font-size: 12px; color: #666; text-align: center; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>¡Bienvenido a Gestión Rural! 🌾</h1>
            </div>
            <div class="content">
              <p>Hola <strong>${fullName}</strong>,</p>
              <p>¡Nos alegra tenerte con nosotros! Tu cuenta ha sido creada exitosamente.</p>

              <p>Gestión Rural es tu herramienta completa para administrar campos, potreros, eventos de pastoreo y grupos de animales de manera eficiente.</p>

              <div class="feature">
                <strong>🗺️ Gestión Geoespacial</strong><br>
                Visualiza y administra tus campos y potreros en mapas interactivos
              </div>

              <div class="feature">
                <strong>🐄 Control de Pastoreo</strong><br>
                Registra y monitorea eventos de pastoreo con métricas de producción
              </div>

              <div class="feature">
                <strong>💧 Puntos de Agua</strong><br>
                Gestiona los recursos hídricos de tu campo
              </div>

              <div class="feature">
                <strong>👥 Trabajo en Equipo</strong><br>
                Invita a tu equipo y colabora en la gestión del campo
              </div>

              <div style="text-align: center; margin: 30px 0;">
                <a href="${loginUrl}" class="button">Comenzar Ahora</a>
              </div>

              <p>Si tienes alguna pregunta o necesitas ayuda, no dudes en contactarnos.</p>

              <p>¡Que tengas un excelente día!</p>
            </div>
            <div class="footer">
              <p>Este es un correo automático, por favor no respondas a este mensaje.</p>
              <p>&copy; ${new Date().getFullYear()} Gestión Rural. Todos los derechos reservados.</p>
            </div>
          </div>
        </body>
      </html>
    `;
  }
}
