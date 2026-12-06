import { Logger } from '@nestjs/common';
import { EmailMessage, EmailSender } from '../domain/email-sender';

/**
 * Fallback cuando no hay RESEND_API_KEY: escribe el email en el log en vez
 * de enviarlo. En producción no se loguea el cuerpo, porque puede contener
 * enlaces con tokens de un solo uso.
 */
export class LogEmailSender extends EmailSender {
  private readonly logger = new Logger(LogEmailSender.name);

  constructor(private readonly includeBody: boolean) {
    super();
  }

  send(message: EmailMessage): Promise<void> {
    if (this.includeBody) {
      this.logger.log(
        `[email no enviado] to=${message.to} subject="${message.subject}"\n${message.text}`,
      );
    } else {
      this.logger.warn(
        `[email no enviado] RESEND_API_KEY no configurada; se descartó "${message.subject}" para ${message.to}`,
      );
    }
    return Promise.resolve();
  }
}
