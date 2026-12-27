import type { Metadata } from 'next';
import { KitchenPage } from '@/components/kitchen/KitchenPage';

export const metadata: Metadata = {
  title: 'Kitchen screen',
  description: 'Demo kitchen ticket view for answering cooking requests on one running order.',
};

export default function Page() {
  return <KitchenPage />;
}
