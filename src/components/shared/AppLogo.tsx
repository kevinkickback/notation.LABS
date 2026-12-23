import splashLogo from '@/assets/branding/splash-logo.png';

export function AppLogo({
  className,
  variant = 'compact',
}: {
  className: string;
  variant?: 'compact' | 'splash';
}) {
  if (variant === 'compact') {
    return (
      <svg
        data-slot="app-mark"
        viewBox="0 0 32 32"
        width="32"
        height="32"
        aria-hidden="true"
        className={className}
      >
        <rect width="32" height="32" rx="7" fill="#1b2535" />
        <path d="M4 28V7h4l10 12-3 3-7-9v15Z" fill="#fff" />
        <path
          d="M17 6h9v3h-1v6l4.8 8.9c.9 1.6-.2 4.1-2.1 4.1H15.3c-1.9 0-3-2.5-2.1-4.1L18 15V9h-1Z"
          fill="#fff"
        />
        <path
          d="M20 9h3v6.5l4.6 8.5c.3.6-.1 1.5-.8 1.5H16.2c-.7 0-1.1-.9-.8-1.5l4.6-8.5Z"
          fill="#1b2535"
        />
        <path
          data-slot="app-mark-liquid"
          d="M19.1 18h4.8l3.3 6.1c.2.4-.1.9-.5.9H16.3c-.4 0-.7-.5-.5-.9Z"
          fill="var(--accent-color, #29b6f6)"
        />
      </svg>
    );
  }
  return (
    <img
      src={splashLogo}
      width={512}
      height={512}
      alt=""
      aria-hidden="true"
      draggable={false}
      fetchPriority="high"
      className={className}
    />
  );
}
