import type { Metadata } from 'next';
import { AccountPage } from '@/components/account/AccountPage';
import { auth } from '@/server/auth';

export const metadata: Metadata = { title: 'Sign up' };

export default function Page() {
  return <AccountPage isNew={true} minPassword={auth.options.emailAndPassword.minPasswordLength} />;
}
