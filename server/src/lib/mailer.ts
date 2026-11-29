import nodemailer from 'nodemailer';
import { env } from '../config/env';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  if (!env.smtp.host) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user
        ? { user: env.smtp.user, pass: env.smtp.pass }
        : undefined,
    });
  }
  return transporter;
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const client = getTransporter();
  if (!client) {
    if (env.nodeEnv !== 'test') {
      console.log(`[mailer:dev] To=${to} Subject="${subject}" Body="${text}"`);
    }
    return;
  }
  await client.sendMail({
    from: env.smtp.from,
    to,
    subject,
    text,
  });
}
