export function ParahybaLogo({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label="Parahyba Padel Logo">
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#0A1F56" stroke="#F78812" strokeWidth="2.5" />
      <ellipse cx="26" cy="24" rx="11" ry="13" stroke="#F78812" strokeWidth="3.2" fill="#051338" />
      <circle cx="22" cy="20" r="1.6" fill="#F78812" />
      <circle cx="26" cy="20" r="1.6" fill="#F78812" />
      <circle cx="30" cy="20" r="1.6" fill="#F78812" />
      <circle cx="22" cy="25" r="1.6" fill="#F78812" />
      <circle cx="26" cy="25" r="1.6" fill="#F78812" />
      <circle cx="30" cy="25" r="1.6" fill="#F78812" />
      <circle cx="24" cy="30" r="1.6" fill="#F78812" />
      <circle cx="28" cy="30" r="1.6" fill="#F78812" />
      <rect x="23.5" y="37" width="5" height="14" rx="2" fill="#F78812" />
      <path d="M35 16 H45 C51 16 54 20 54 25.5 C54 31 51 35 45 35 H35" stroke="#FF9B1A" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="49" cy="47" r="5.5" fill="#D8F028" />
    </svg>
  );
}
