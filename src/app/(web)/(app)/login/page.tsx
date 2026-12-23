import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { auth } from '@/server/auth';

export const metadata: Metadata = { title: 'Log in' };

export default function Page() {
  return <AccountPage isNew={false} minPassword={auth.options.emailAndPassword.minPasswordLength} />;
}
