import type { Metadata } from 'next';
import { ResetPage } from '@/components/account/NewPassword';
import { auth } from '@/server/auth';

export const metadata: Metadata = { title: 'New password', robots: { index: false }, referrer: 'no-referrer' };

export default function Page() {
  return <ResetPage minPassword={auth.options.emailAndPassword.minPasswordLength} />;
}
