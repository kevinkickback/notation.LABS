import type { ReactNode, Ref } from 'react';

interface LibraryPageHeaderProps {
  title: string;
  titleId?: string;
  titleRef?: Ref<HTMLHeadingElement>;
  controlsLabel?: string;
  controls?: ReactNode;
}

export function LibraryPageHeader({
  title,
  titleId,
  titleRef,
  controlsLabel,
  controls,
}: LibraryPageHeaderProps) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
      <h2
        id={titleId}
        ref={titleRef}
        tabIndex={titleRef ? -1 : undefined}
        data-library-title
        className="flex shrink-0 items-baseline gap-[0.2em] self-start whitespace-nowrap text-[clamp(1.75rem,7vw,3rem)] font-black leading-none tracking-[-0.06em] outline-none lg:self-end lg:text-[clamp(2.65rem,4.2vw,4rem)]"
      >
        <span
          aria-hidden="true"
          className="library-heading-accent text-accent-text"
        >
          <span data-library-accent>{'//'}</span>
        </span>
        <span data-library-heading-text>{title}</span>
      </h2>
      {controls && (
        <section
          aria-label={controlsLabel}
          className="w-full min-w-0 rounded-lg border border-border bg-card/70 p-2 shadow-lg backdrop-blur-xl sm:px-3 lg:max-w-[47rem]"
        >
          {controls}
        </section>
      )}
    </header>
  );
}
