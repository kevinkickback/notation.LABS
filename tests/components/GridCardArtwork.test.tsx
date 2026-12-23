import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { GridCardArtwork } from '@/components/shared/GridCardArtwork';

it('uses a decorative title mark when no artwork is available', () => {
  const { container } = render(<GridCardArtwork name="Street Fighter 6" frameAspect={3 / 4} />);
  expect(screen.getByText('SF6').closest('[aria-hidden]')?.getAttribute('aria-hidden')).toBe('true');
  expect(container.querySelector('[data-slot="cover-image"]')).toBeNull();
});

it('uses configured artwork and preserves its focal point', () => {
  const { container } = render(
    <GridCardArtwork
      name="Chun-Li"
      src="/portrait.jpg"
      frameAspect={4 / 3}
      focalX={72}
      focalY={35}
    />,
  );
  const cover = container.querySelector<HTMLElement>('[data-slot="cover-image"]');
  expect(cover?.style.backgroundImage).toContain('/portrait.jpg');
  expect(cover?.style.backgroundPosition).toBe('72% 35%');
  expect(container.querySelector('.grid-card-fallback')).toBeNull();
});
