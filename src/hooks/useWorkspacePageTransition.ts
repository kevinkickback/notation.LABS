import { useLayoutEffect, useRef } from 'react';

const pageOrder = { library: 0, roster: 1, combos: 2, settings: 3 };
export type WorkspacePage = keyof typeof pageOrder;

export function useWorkspacePageTransition(
  main: HTMLElement | null,
  footer: HTMLElement | null,
  page: WorkspacePage,
) {
  const previousPage = useRef<WorkspacePage>(null);

  useLayoutEffect(() => {
    if (!main || !footer) return;
    const previous = previousPage.current;
    previousPage.current = page;
    if (
      !previous ||
      previous === page ||
      typeof Element.prototype.animate !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const goingDeeper = pageOrder[page] > pageOrder[previous];
    const footerAnimation = footer
      .querySelector('[data-status-transition]')
      ?.animate(
        [
          { opacity: 0, translate: goingDeeper ? '-80% 0' : '180% 0' },
          { opacity: 0.65, translate: '50% 0' },
          { opacity: 0, translate: goingDeeper ? '180% 0' : '-80% 0' },
        ],
        { duration: 360, easing: 'ease-in-out' },
      );

    const activePage = main.querySelector(':scope > :not([hidden])') ?? main;
    const title =
      activePage.querySelector('[data-library-heading-text]') ??
      activePage.querySelector('h2');
    const titleAnimation = title?.animate(
      [
        { opacity: 0, translate: '0 6px' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 360, easing, fill: 'backwards' },
    );
    const accent = activePage.querySelector('[data-library-accent]');
    const accentExit = accent?.parentElement?.animate(
      [
        { opacity: 1, translate: '0 0' },
        { opacity: 0, translate: goingDeeper ? '-100% 0' : '100% 0' },
      ],
      { duration: 145, easing: 'ease-in', pseudoElement: '::before' },
    );
    const accentEntry = accent?.animate(
      [
        { opacity: 0, translate: goingDeeper ? '100% 0' : '-100% 0' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 260, delay: 70, easing, fill: 'backwards' },
    );
    const entryAnimation = activePage
      .querySelector('[data-library-entries]')
      ?.animate(
        [
          { opacity: 0, translate: goingDeeper ? '10px 0' : '-10px 0' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 420, delay: 50, easing, fill: 'backwards' },
      );

    return () => {
      footerAnimation?.cancel();
      titleAnimation?.cancel();
      accentExit?.cancel();
      accentEntry?.cancel();
      entryAnimation?.cancel();
    };
  }, [main, footer, page]);
}
