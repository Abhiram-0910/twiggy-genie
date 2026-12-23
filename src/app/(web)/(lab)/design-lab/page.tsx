import { notFound } from 'next/navigation';
import { Lab } from '@/components/lab/Lab';

/** Three directions to choose from. Exists only in development. */
export default function DesignLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Lab />;
}
