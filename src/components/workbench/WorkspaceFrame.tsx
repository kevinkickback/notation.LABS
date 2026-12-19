import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useState,
} from 'react';
import { cn } from '@/lib/utils';

const WorkspaceLayout = createContext<{
  main: HTMLElement | null;
  footer: HTMLElement | null;
  scroll: HTMLElement | null;
  artwork: HTMLDivElement | null;
}>({
  main: null,
  footer: null,
  scroll: null,
  artwork: null,
});

export function WorkspaceFrame({
  children,
  footer,
  header,
  className,
  ...props
}: ComponentProps<'main'> & { footer: ReactNode; header?: ReactNode }) {
  const [main, setMain] = useState<HTMLElement | null>(null);
  const [footerElement, setFooter] = useState<HTMLElement | null>(null);
  const [scroll, setScroll] = useState<HTMLElement | null>(null);
  const [artwork, setArtwork] = useState<HTMLDivElement | null>(null);
  return (
    <WorkspaceLayout.Provider
      value={{ main, footer: footerElement, scroll, artwork }}
    >
      <div
        className="workspace-scroll-area isolate flex min-h-0 flex-1 flex-col overflow-y-auto"
        ref={setScroll}
      >
        {header}
        <div
          ref={setArtwork}
          className="pointer-events-none sticky top-0 -z-10 h-0 shrink-0"
          aria-hidden="true"
        />
        <main
          className={cn('container mx-auto px-4 py-8 flex-1', className)}
          {...props}
          ref={setMain}
        >
          {children}
        </main>
      </div>
      <footer className="workspace-footer" ref={setFooter}>
        {footer}
      </footer>
    </WorkspaceLayout.Provider>
  );
}
export const useWorkspaceLayout = () => useContext(WorkspaceLayout);
