export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Puerto de envío de emails. La implementación concreta (Resend o log)
 * se elige en EmailModule según la configuración.
 */
export abstract class EmailSender {
  abstract send(message: EmailMessage): Promise<void>;
}
