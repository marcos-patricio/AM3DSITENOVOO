import Image from 'next/image';
import { BRAND_LOGO_URL } from '@/lib/constants';
import { cn } from '@/lib/utils';

const sizes = {
  compact: { className: 'h-9 w-9', imageSizes: '36px' },
  header: { className: 'h-12 w-12 md:h-14 md:w-14', imageSizes: '(min-width: 768px) 56px, 48px' },
  mobile: { className: 'h-32 w-32 sm:h-36 sm:w-36', imageSizes: '(min-width: 640px) 144px, 128px' },
  footer: { className: 'h-24 w-24', imageSizes: '96px' },
  hero: { className: 'h-64 w-64 md:h-80 md:w-80 lg:h-96 lg:w-96', imageSizes: '(min-width: 1024px) 384px, (min-width: 768px) 320px, 256px' },
  admin: { className: 'h-10 w-10', imageSizes: '40px' },
  login: { className: 'h-20 w-20', imageSizes: '80px' },
} as const;

/** Recognizes only our logo assets; custom panel images keep their own framing. */
export function isBrandLogoSource(source?: string | null): boolean {
  if (!source?.trim()) return true;
  try {
    const url = new URL(source.trim(), 'https://am3dimpressoes.com.br');
    return ['https://am3dimpressoes.com.br', 'https://www.am3dimpressoes.com.br'].includes(url.origin)
      && ['/images/am3d-logo.svg', '/images/am3d-logo.png', '/images/am3d-logo.webp'].includes(url.pathname);
  } catch { return false; }
}

export default function BrandLogo({ size = 'header', priority = false, shadow = false, className }: {
  size?: keyof typeof sizes;
  priority?: boolean;
  shadow?: boolean;
  className?: string;
}) {
  const preset = sizes[size];
  return (
    <span
      data-brand-logo={size}
      className={cn('relative block aspect-square shrink-0 overflow-hidden rounded-full bg-[#292c34]', preset.className, shadow && 'shadow-[0_8px_24px_rgba(0,0,0,0.12)]', className)}
    >
      <Image
        src={BRAND_LOGO_URL}
        alt="AM3DBR Impressões"
        fill
        sizes={preset.imageSizes}
        className="object-contain object-center"
        priority={priority}
      />
    </span>
  );
}
