import type { Metadata } from 'next';
import { connection } from 'next/server';
import { AccountPage } from '@/components/account/AccountPage';
import { auth } from '@/server/auth';
import { canSend } from '@/server/mail';

export const metadata: Metadata = { title: 'Log in' };

export default async function Page() {
  await connection(); // the variables of the running server decide, not those of the build
  return <AccountPage isNew={false} canReset={canSend()} minPassword={auth.options.emailAndPassword.minPasswordLength} />;
}
