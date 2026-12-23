/** The delivery scooter, drawn in the design reference. */
export function Scooter({ rolls }: { rolls: boolean }) {
  return (
    <svg viewBox="0 0 120 84" className="scoot" role="img" aria-label="Delivery scooter">
      <g className={rolls ? 'rolls' : ''}>
        <rect x="6" y="14" width="36" height="32" rx="3" fill="#D9261C" stroke="#3A0F3D" strokeWidth="3"/>
        <path d="M14 62Q14 46 32 46H62Q68 60 80 60L92 30H102" fill="none" stroke="#3A0F3D" strokeWidth="4"/>
        <path d="M14 62Q14 46 32 46H60Q68 62 82 60L88 44 98 62Z" fill="#0B5A48"/>
        <circle cx="58" cy="12" r="10" fill="#E23B77" stroke="#3A0F3D" strokeWidth="3"/>
        <path d="M50 46L52 24H64L70 34 88 32" fill="#FFB716" stroke="#3A0F3D" strokeWidth="3" strokeLinejoin="round"/>
      </g>
      <g fill="#FFFDF6" stroke="#3A0F3D" strokeWidth="5">
        <circle cx="28" cy="68" r="12"/>
        <circle cx="96" cy="68" r="12"/>
      </g>
    </svg>
  );
}
