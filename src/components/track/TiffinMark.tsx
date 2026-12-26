/** Classic multi-tier Indian tiffin dabba of our own drawing for the route marker. */
export function TiffinMark({ moving = false }: { moving?: boolean }) {
  return (
    <svg className={`tiffin-svg ${moving ? 'moving' : ''}`} viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
      <circle cx="18" cy="18" r="16.5" fill="#1a1614" stroke="#ffc233" strokeWidth="2.2" />
      <path d="M13 10.5v-1.2a5 5 0 0 1 10 0v1.2" fill="none" stroke="#ffcf9f" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="11" y="10.5" width="14" height="4.2" rx="1.4" fill="#ff8a1f" />
      <rect x="11" y="15.5" width="14" height="4.2" rx="1.2" fill="#ffc233" />
      <rect x="11" y="20.5" width="14" height="4.8" rx="1.6" fill="#ff5230" />
      <path d="M10.5 11.5v11.5M25.5 11.5v11.5" stroke="#fffaf6" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
