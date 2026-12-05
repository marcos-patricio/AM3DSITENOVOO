import type { NextConfig } from "next";

const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kyzpcxawbnmztichlwrl.supabase.co');
const supabaseWs = `${supabaseUrl.protocol === 'http:' ? 'ws:' : 'wss:'}//${supabaseUrl.host}`;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingRoot: process.cwd(),
  redirects: async () => [
    { source: '/:path*', has: [{ type: 'host', value: 'www.am3dimpressoes.com.br' }], destination: 'https://am3dimpressoes.com.br/:path*', statusCode: 301 },
    { source: '/catalogo', destination: '/produtos', statusCode: 301 },
    { source: '/suportecelular', destination: '/modelos-3d/chaveiro-suporte-de-celular-personalizavel-com-abridor-de-latas-com-e-sem-nfc', statusCode: 307 },
    { source: '/images/am3d-logo.svg', destination: '/images/am3d-logo.webp', statusCode: 301 },
    { source: '/images/am3d-logo.png', destination: '/images/am3d-logo.webp', statusCode: 301 },
    ...['cat-articulados', 'cat-chaveiros', 'cat-decoracoes', 'cat-default', 'mobile-hero-3d', 'mobile-banner-3d'].map(name => ({ source: `/images/${name}.svg`, destination: `/images/${name}.webp`, statusCode: 301 })),
    { source: '/modelos', destination: '/modelos-3d', statusCode: 301 },
    { source: '/modelos/:slug', destination: '/modelos-3d/:slug', statusCode: 301 },
    { source: '/admin/modelos', destination: '/admin/studio', permanent: true },
  ],
  headers: async () => {
    return [
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: '(.*\\.)?am3dimpressoes\\.com\\.br',
          },
        ],
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Permitted-Cross-Domain-Policies',
            value: 'none',
          },
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: ${supabaseUrl.origin} https://www.gstatic.com https://media.base44.com; connect-src 'self' blob: ${supabaseUrl.origin} ${supabaseWs} https://api4.ipify.org https://viacep.com.br; frame-ancestors 'none'; base-uri 'self'; form-action 'self';`,
          },
        ],
      },
      {
        source: '/:path*',
        missing: [
          {
            type: 'host',
            value: '(.*\\.)?am3dimpressoes\\.com\\.br',
          },
        ],
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Permitted-Cross-Domain-Policies',
            value: 'none',
          },
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: ${supabaseUrl.origin} https://www.gstatic.com https://media.base44.com; connect-src 'self' blob: ${supabaseUrl.origin} ${supabaseWs} https://api4.ipify.org https://viacep.com.br; frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com; base-uri 'self'; form-action 'self';`,
          },
        ],
      },
      {
        source: '/((?!_next/static|_next/image|favicon.ico).*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, max-age=0, must-revalidate',
          },
          {
            key: 'Pragma',
            value: 'no-cache',
          },
          {
            key: 'Expires',
            value: '0',
          },
          {
            key: 'X-LiteSpeed-Cache-Control',
            value: 'no-cache',
          },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/auth/:path*',
        headers: [
          { key: 'Cache-Control', value: 'private, no-store, max-age=0, must-revalidate' },
          { key: 'CDN-Cache-Control', value: 'no-store' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/images/am3d-email-logo.png',
        headers: [
          { key: 'Content-Type', value: 'image/png' },
          { key: 'Cache-Control', value: 'no-cache, no-store, max-age=0, must-revalidate, no-transform' },
          { key: 'CDN-Cache-Control', value: 'no-store, no-transform' },
        ],
      },
    ];
  },
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      config.plugins = config.plugins || [];
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource: { request: string }) => {
          resource.request = resource.request.replace(/^node:/, '');
        })
      );
      config.resolve = config.resolve || {};
      config.resolve.fallback = {
        ...(config.resolve.fallback || {}),
        fs: false,
        path: false,
        module: false,
        url: false,
      };
    }
    return config;
  },
  images: {
    formats: ['image/webp'],
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: supabaseUrl.protocol === 'http:' ? 'http' : 'https',
        hostname: supabaseUrl.hostname,
        port: supabaseUrl.port,
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'www.gstatic.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'media.base44.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
