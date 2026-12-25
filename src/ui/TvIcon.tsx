export function TvIcon({ size }: { size: number }) {
  return (
    <svg
      data-tv-icon="1"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="#D8F028"
      strokeWidth={size >= 17 ? 2.1 : 2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <rect x="2.5" y="5" width="19" height="13" rx="2" />
      <path d="M8.5 21h7" />
    </svg>
  );
}
