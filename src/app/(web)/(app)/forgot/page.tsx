import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { ForgotPage } from '@/components/account/NewPassword';
import { canSend } from '@/server/mail';

export const metadata: Metadata = { title: 'Forgot your password?' };

export default async function Page() {
  await connection();
  if (!canSend()) notFound();
  return <ForgotPage />;
}
