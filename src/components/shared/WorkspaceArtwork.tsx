import type { ComponentProps } from 'react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CoverImage } from '@/components/shared/CoverImage';
import { useWorkspaceLayout } from '@/components/workbench/WorkspaceFrame';
import { useSettings } from '@/context/SettingsContext';
import '@/styles/workspace-artwork.css';

export function useArtworkPreview<Entry extends { id: string }>(
  entries: readonly Entry[],
) {
  const [previewId, setPreviewId] = useState<string>();

  const previewCard = (target: EventTarget) => {
    if (!(target instanceof Element)) return;
    const id = target
      .closest('[data-artwork-entry]')
      ?.getAttribute('data-artwork-entry');
    if (id) setPreviewId(id);
  };

  return {
    preview: entries.find((entry) => entry.id === previewId) ?? entries[0],
    previewEvents: {
      onPointerOver: (event: React.PointerEvent) => {
        if (event.pointerType !== 'touch') previewCard(event.target);
      },
      onFocus: (event: React.FocusEvent) => previewCard(event.target),
    },
  };
}

type WorkspaceArtworkProps = Omit<
  ComponentProps<typeof CoverImage>,
  'frameAspect'
>;

export function WorkspaceArtwork(image: WorkspaceArtworkProps) {
  const { artwork } = useWorkspaceLayout();
  const artworkEnabled = useSettings().showArtworkBackground ?? true;
  const frame = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(1);

  useEffect(() => {
    const element = frame.current;
    if (!artwork || !artworkEnabled || !element) return;
    const measure = () => {
      if (element.clientHeight > 0) {
        setAspect(element.clientWidth / element.clientHeight);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [artwork, artworkEnabled]);

  if (!artwork || !artworkEnabled) return null;
  return createPortal(
    <div className="workspace-artwork" ref={frame}>
      <CoverImage
        key={image.src}
        {...image}
        frameAspect={aspect}
        className="workspace-artwork-image absolute inset-0"
      />
    </div>,
    artwork,
  );
}
