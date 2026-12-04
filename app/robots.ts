import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: ['*', 'Googlebot', 'Google-Extended', 'GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot'],
      allow: '/',
      disallow: ['/admin', '/api/', '/auth/', '/conta', '/carrinho', '/modelos-3d/projetos/', '/modelos-3d/biblioteca', '/modelos-3d/favoritos'],
    },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
