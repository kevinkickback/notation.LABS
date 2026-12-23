import { useLayoutEffect, useRef } from 'react';

interface LibraryEntry {
  id: string;
  favorite?: boolean;
}

interface CardPosition {
  card: HTMLElement;
  x: number;
  y: number;
  width: number;
  height: number;
  favorite: boolean;
}

function animateExit(
  layer: HTMLDivElement,
  id: string,
  position: CardPosition,
  deleted: boolean,
) {
  const { card, x, y, width, height } = position;
  const snapshot = card.cloneNode(true) as HTMLElement;
  snapshot.removeAttribute('data-artwork-entry');
  snapshot.removeAttribute('data-combo-entry');
  snapshot.removeAttribute('data-slot');
  snapshot.dataset.gameExit = id;
  snapshot.dataset.libraryMotion = deleted ? 'delete' : 'search-exit';
  Object.assign(snapshot.style, {
    position: 'absolute',
    left: `${x}px`,
    top: `${y}px`,
    width: `${width}px`,
    height: `${height}px`,
    margin: '0',
  });
  layer.append(snapshot);
  const animation = deleted
    ? snapshot.animate(
        [
          {
            opacity: 1,
            scale: '1',
            boxShadow: 'inset 0 0 0 0 var(--destructive)',
          },
          {
            opacity: 1,
            scale: '1.015',
            boxShadow: 'inset 0 0 0 2px var(--destructive)',
            offset: 0.22,
          },
          { opacity: 0, scale: '0.88', translate: '0 12px' },
        ],
        { duration: 290, easing: 'ease-out', fill: 'forwards' },
      )
    : snapshot.animate(
        [
          { opacity: 1, translate: '0 0' },
          { opacity: 0, translate: '-20px 0' },
        ],
        { duration: 175, easing: 'ease-in', fill: 'forwards' },
      );
  const removeSnapshot = () => snapshot.remove();
  void animation.finished.then(removeSnapshot, removeSnapshot);
}

export function useLibraryMotion(
  entries: readonly LibraryEntry[],
  visible: readonly LibraryEntry[],
  {
    filterKey,
    layout = 'list',
    cardSize,
    scope,
    entryAttribute = 'data-artwork-entry',
  }: {
    filterKey: string;
    layout?: 'grid' | 'list';
    cardSize?: number;
    scope?: string;
    entryAttribute?: 'data-artwork-entry' | 'data-combo-entry';
  },
) {
  const exitLayer = useRef<HTMLDivElement>(null);
  const previous = useRef<{
    filterKey: string;
    layout: typeof layout;
    cardSize?: number;
    scope?: string;
    width: number;
    positions: Map<string, CardPosition>;
  }>(null);

  useLayoutEffect(() => {
    const layer = exitLayer.current;
    if (!layer) return;
    const favorites = new Map(
      visible.map((entry) => [entry.id, !!entry.favorite]),
    );
    const positions = new Map<string, CardPosition>();
    for (const card of layer.parentElement?.querySelectorAll<HTMLElement>(
      `[${entryAttribute}]`,
    ) ?? []) {
      const id = card.getAttribute(entryAttribute);
      if (!id) continue;
      positions.set(id, {
        card,
        x: card.offsetLeft,
        y: card.offsetTop,
        width: card.offsetWidth,
        height: card.offsetHeight,
        favorite: favorites.get(id) ?? false,
      });
    }

    const width = layer.clientWidth;
    const last = previous.current;
    previous.current = { filterKey, layout, cardSize, scope, width, positions };
    if (
      !last ||
      last.layout !== layout ||
      last.scope !== scope ||
      typeof Element.prototype.animate !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      layer.replaceChildren();
      return;
    }

    for (const snapshot of Array.from(layer.children)) {
      if (positions.has(snapshot.getAttribute('data-game-exit') ?? ''))
        snapshot.remove();
    }

    const searchChanged = last.filterKey !== filterKey;
    const liveIds = new Set(entries.map((entry) => entry.id));
    const viewport = layer
      .closest('.workspace-scroll-area')
      ?.getBoundingClientRect();
    const origin = layer.getBoundingClientRect().top;
    for (const [id, before] of last.positions) {
      if (positions.has(id)) continue;
      const deleted = !liveIds.has(id);
      if (!deleted && !searchChanged) continue;
      const top = origin + before.y;
      if (
        viewport &&
        (top + before.height <= viewport.top || top >= viewport.bottom)
      )
        continue;
      // Keep only a visual copy. The committed data and interactive elements update immediately.
      animateExit(layer, id, before, deleted);
    }

    const reorder =
      last.width === width &&
      last.cardSize === cardSize &&
      (searchChanged ||
        last.positions.size !== positions.size ||
        visible.some(
          ({ id, favorite }) =>
            last.positions.has(id) &&
            last.positions.get(id)?.favorite !== !!favorite,
        ));
    for (const [id, after] of positions) {
      const before = last.positions.get(id);
      if (!before) {
        if (searchChanged) {
          after.card.animate(
            [
              { opacity: 0, translate: '-20px 0' },
              { opacity: 1, translate: '0 0' },
            ],
            { duration: 200, easing: 'ease-out' },
          );
        }
        continue;
      }
      const dx = before.x - after.x;
      const dy = before.y - after.y;
      if (reorder && (dx || dy)) {
        after.card.animate(
          [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
          { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
      if (before.favorite !== after.favorite) {
        after.card
          .querySelector('.favorite-star')
          ?.animate(
            [
              { scale: '0.8' },
              { scale: after.favorite ? '1.35' : '0.65', offset: 0.48 },
              { scale: '1' },
            ],
            { duration: 260, easing: 'ease-out' },
          );
      }
    }
  }, [entries, visible, filterKey, layout, cardSize, scope, entryAttribute]);

  return exitLayer;
}
