export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-[0.18em] text-ink ${className}`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="9.25" stroke="#0e7490" strokeWidth="1.8" />
        <ellipse cx="12" cy="12" rx="9.25" ry="3.6" stroke="#06b6d4" strokeWidth="1.5" transform="rotate(-24 12 12)" />
        <circle cx="12" cy="12" r="2.2" fill="#0e7490" />
      </svg>
      COSMOS
    </span>
  );
}
