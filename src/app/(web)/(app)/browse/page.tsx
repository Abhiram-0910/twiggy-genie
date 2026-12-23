import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BrowsePage } from '@/components/browse/BrowsePage';

export const metadata: Metadata = { title: 'Browse' };

export default function Browse() {
  return <Suspense><BrowsePage /></Suspense>;
}
