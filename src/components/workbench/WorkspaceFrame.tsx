import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useState,
} from 'react';
import {
  useWorkspacePageTransition,
  type WorkspacePage,
} from '@/hooks/useWorkspacePageTransition';

const WorkspaceLayout = createContext<{
  main: HTMLElement | null;
  footer: HTMLElement | null;
  scroll: HTMLElement | null;
  artwork: HTMLDivElement | null;
  header: HTMLDivElement | null;
}>({
  main: null,
  footer: null,
  scroll: null,
  artwork: null,
  header: null,
});

export function WorkspaceFrame({
  children,
  footer,
  header,
  page,
  scrollRef,
  ...props
}: ComponentProps<'main'> & {
  footer: ReactNode;
  header?: ReactNode;
  page: WorkspacePage;
  scrollRef?: RefObject<HTMLDivElement | null>;
}) {
  const [main, setMain] = useState<HTMLElement | null>(null);
  const [footerElement, setFooter] = useState<HTMLElement | null>(null);
  const [scroll, setScroll] = useState<HTMLElement | null>(null);
  const [artwork, setArtwork] = useState<HTMLDivElement | null>(null);
  const [headerElement, setHeader] = useState<HTMLDivElement | null>(null);
  const attachScroll = useCallback(
    (element: HTMLDivElement | null) => {
      setScroll(element);
      if (scrollRef) scrollRef.current = element;
    },
    [scrollRef],
  );
  useWorkspacePageTransition(main, footerElement, page);
  return (
    <WorkspaceLayout.Provider
      value={{
        main,
        footer: footerElement,
        scroll,
        artwork,
        header: headerElement,
      }}
    >
      <div
        className="workspace-scroll-area isolate flex min-h-0 flex-1 flex-col overflow-y-auto"
        ref={attachScroll}
      >
        {header && (
          <div ref={setHeader} className="sticky top-0 z-50 shrink-0">
            {header}
          </div>
        )}
        <div
          ref={setArtwork}
          className="pointer-events-none sticky top-0 -z-10 h-0 shrink-0"
          aria-hidden="true"
          hidden={page === 'settings'}
        />
        <main
          className="container mx-auto px-4 py-8 flex-1"
          {...props}
          ref={setMain}
        >
          {children}
        </main>
      </div>
      <footer className="workspace-footer" ref={setFooter}>
        <div className="workspace-footer-transition" aria-hidden="true">
          <span data-status-transition />
        </div>
        {footer}
      </footer>
    </WorkspaceLayout.Provider>
  );
}
export const useWorkspaceLayout = () => useContext(WorkspaceLayout);
