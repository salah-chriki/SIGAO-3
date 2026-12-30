import Image from 'next/image';
import { cn } from '@/lib/utils';

/** Third-party products and formats named in the app (public/images/brands). Artwork: Icons8, except pdf (our own). */
const BRANDS = {
  excel: { name: 'Excel', src: '/images/brands/excel.png' },
  word: { name: 'Word', src: '/images/brands/word.png' },
  pdf: { name: 'PDF', src: '/images/brands/pdf.png' },
  claude: { name: 'Claude', src: '/images/brands/claude.png' },
} as const;

export type Brand = keyof typeof BRANDS;

interface BrandLogoProps {
  brand: Brand;
  /** The brand's name is written beside the logo: hide the logo from screen readers so it isn't read twice */
  decorative?: boolean;
  /** 16 px by default, like the icons */
  className?: string;
}

/** A brand's logo in place of its name; the name stays as the image's accessible name. */
export function BrandLogo({ brand, decorative = false, className }: BrandLogoProps) {
  const { name, src } = BRANDS[brand];
  return (
    <Image
      src={src}
      alt={decorative ? '' : name}
      title={decorative ? undefined : name}
      width={32}
      height={32}
      className={cn('inline-block size-4 shrink-0 object-contain', className)}
    />
  );
}
