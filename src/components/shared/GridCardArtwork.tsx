import type { ComponentProps } from 'react';
import { ArtworkPlaceholder } from '@/components/shared/ArtworkPlaceholder';
import { CoverImage } from '@/components/shared/CoverImage';

type GridCardArtworkProps = Pick<
  ComponentProps<typeof CoverImage>,
  'fit' | 'zoom' | 'focalX' | 'focalY' | 'frameAspect'
> & {
  name: string;
  src?: string;
};

export function GridCardArtwork({ name, src, ...crop }: GridCardArtworkProps) {
  if (src)
    return <CoverImage src={src} {...crop} className="absolute inset-0" />;

  return <ArtworkPlaceholder name={name} className="grid-card-fallback" />;
}
