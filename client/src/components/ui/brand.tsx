export function Brand({ href = "#home" }: { href?: string }) {
  return (
    <a className="brand" href={href} aria-label="Global SMS home">
      <span className="brand__mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none">
          <path
            d="M11 27.5a12.5 12.5 0 0 1 0-15M16 24a7 7 0 0 1 0-8"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.4"
          />
          <circle cx="21" cy="20" r="2.7" fill="currentColor" />
          <path
            d="M26 16a7 7 0 0 1 0 8m5-11.5a12.5 12.5 0 0 1 0 15"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.4"
          />
        </svg>
      </span>
      <span className="brand__text">
        <span className="brand__name">Global SMS</span>
        <span className="brand__descriptor">Management platform</span>
      </span>
    </a>
  );
}
