import { createTransport } from 'nodemailer';
import { homeUrl } from './home-url';

export type Mail = { to: string; subject: string; text: string; html: string };

export { homeUrl };
/** Without the two variables no mail is sent, and the page does not offer one. */
export const canSend = () => Boolean(process.env.MAIL_USER && process.env.MAIL_APP_PASSWORD && homeUrl());

/** One mail over Gmail. Any later kind of mail takes the same way. */
export async function sendMail(mail: Mail): Promise<void> {
  const { MAIL_USER: user = '', MAIL_APP_PASSWORD: pass = '' } = process.env;
  await createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    disableFileAccess: true, disableUrlAccess: true,
  }).sendMail({ from: { name: 'Twiggy Genie', address: user }, ...mail });
}
