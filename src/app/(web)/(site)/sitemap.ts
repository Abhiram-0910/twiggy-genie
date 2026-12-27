import type { MetadataRoute } from 'next';
import { getDocs } from '@/content/site/docs';

const BASE = 'https://twiggy-genie-abhiram.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPaths = [
    '',
    '/order',
    '/browse',
    '/group',
    '/how-it-works',
    '/ranking',
    '/safety',
    '/safety/try',
    '/problems',
    '/assistants',
    '/evals',
    '/status',
    '/changelog',
    '/about',
    '/privacy',
    '/terms',
    '/licence',
    '/login',
    '/signup',
  ];
  const docPaths = getDocs().map((d) => d.href);
  return [...staticPaths, ...docPaths].map((route) => ({
    url: `${BASE}${route}`,
    changeFrequency: route === '/status' ? 'always' : 'daily',
    priority: route === '' ? 1 : route.startsWith('/docs') ? 0.7 : 0.8,
  }));
}
