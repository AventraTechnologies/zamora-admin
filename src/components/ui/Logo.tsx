export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#2A9D8F" />
      <path d="M10.5 9.5c-2.2 0-3.5 1.8-3.5 4.2 0 2.6 1.3 4.3 2 7.3.4 1.8.7 3.5 1.9 3.5 1.3 0 1.5-2.2 2-4 .3-1.2.7-1.8 1.6-1.8h1c.9 0 1.3.6 1.6 1.8.5 1.8.7 4 2 4 1.2 0 1.5-1.7 1.9-3.5.7-3 2-4.7 2-7.3 0-2.4-1.3-4.2-3.5-4.2-1.8 0-2.7 1-4.5 1s-2.7-1-4.5-1Z" fill="#fff" />
    </svg>
  )
}
