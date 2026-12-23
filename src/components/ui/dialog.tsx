import { XIcon } from '@phosphor-icons/react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { type ComponentProps, useRef } from 'react';

import { cn } from '@/lib/utils';

function Dialog({ ...props }: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({
  ...props
}: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({
  ...props
}: ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({
  ...props
}: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/65 backdrop-blur-sm',
        className,
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  hideCloseButton,
  initialFocus = 'title',
  portalContainer,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onKeyDownCapture,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  hideCloseButton?: boolean;
  initialFocus?: 'title' | 'first-control';
  portalContainer?: ComponentProps<typeof DialogPrimitive.Portal>['container'];
}) {
  const openerRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const initialTitleRef = useRef<HTMLElement | null>(null);
  return (
    <DialogPortal data-slot="dialog-portal" container={portalContainer}>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          'bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-1rem)] w-[calc(100%-2rem)] max-w-[605px] translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto rounded-lg border p-4 shadow-lg duration-200 sm:max-h-[calc(100dvh-2rem)] sm:p-6',
          className,
        )}
        {...props}
        onOpenAutoFocus={(event) => {
          openerRef.current =
            document.activeElement instanceof HTMLElement &&
            document.activeElement !== document.body
              ? document.activeElement
              : null;
          onOpenAutoFocus?.(event);
          initialTitleRef.current = null;
          if (
            event.defaultPrevented ||
            initialFocus !== 'title' ||
            !(event.target instanceof HTMLElement)
          ) {
            return;
          }
          const title = event.target.querySelector<HTMLElement>(
            '[data-slot="dialog-title"]',
          );
          if (!title) return;
          event.preventDefault();
          initialTitleRef.current = title;
          title.focus({ preventScroll: true });
        }}
        onKeyDownCapture={(event) => {
          onKeyDownCapture?.(event);
          // Enter from the static title before Radix handles the tab loop.
          if (
            !event.defaultPrevented &&
            event.target === initialTitleRef.current &&
            event.key === 'Tab' &&
            event.shiftKey &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey
          ) {
            const close =
              closeRef.current ??
              event.currentTarget.querySelector<HTMLButtonElement>(
                '[data-dialog-dismiss]:enabled',
              );
            if (!close) return;
            event.preventDefault();
            event.stopPropagation();
            close.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event);
          // Controlled dialogs can open without a DialogTrigger. Return focus
          // to the invoking control unless the caller handles it explicitly.
          if (!event.defaultPrevented && openerRef.current?.isConnected) {
            event.preventDefault();
            openerRef.current.focus();
          }
        }}
      >
        {children}
        {!hideCloseButton && (
          <DialogPrimitive.Close
            ref={closeRef}
            data-slot="dialog-close"
            className="ring-offset-background focus-visible:ring-ring absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogBody({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain',
        className,
      )}
      {...props}
    />
  );
}

function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex flex-col gap-2 text-center sm:text-left', className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  );
}

function DialogTitle({
  accented,
  children,
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title> & { accented?: boolean }) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      data-accented={accented || undefined}
      tabIndex={-1}
      className={cn(
        'text-lg leading-none font-semibold outline-none',
        className,
      )}
      {...props}
    >
      {accented ? (
        <>
          <span aria-hidden="true" className="mr-1.5 text-accent-text">
            {'//'}
          </span>
          {children}
        </>
      ) : (
        children
      )}
    </DialogPrimitive.Title>
  );
}

function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
