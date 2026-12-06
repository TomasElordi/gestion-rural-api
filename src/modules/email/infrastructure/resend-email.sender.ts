import { Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { EmailMessage, EmailSender } from '../domain/email-sender';

export class ResendEmailSender extends EmailSender {
  private readonly logger = new Logger(ResendEmailSender.name);
  private readonly resend: Resend;

  constructor(
    apiKey: string,
    private readonly from: string,
  ) {
    super();
    this.resend = new Resend(apiKey);
  }

  async send(message: EmailMessage): Promise<void> {
    // El SDK de Resend no lanza en errores de la API: devuelve { error }.
    const { data, error } = await this.resend.emails.send({
      from: this.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });

    if (error) {
      throw new Error(`Resend error (${error.name}): ${error.message}`);
    }

    this.logger.log(`Email "${message.subject}" sent (id: ${data?.id})`);
  }
}
