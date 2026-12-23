/** The dosa plate of the home page, drawn by hand in the design reference. The steam is a layer of its own, see home.css. */
export function Plate() {
  return (
    <div className="plate" aria-hidden="true">
      <svg viewBox="0 0 640 600" className="plate-drawing">
        <defs>
          <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff"/>
            <stop offset=".45" stopColor="#c9d2d8"/>
            <stop offset=".6" stopColor="#f7fafb"/>
            <stop offset="1" stopColor="#9eabb4"/>
          </linearGradient>
          <linearGradient id="dosa" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#F7B94B"/>
            <stop offset=".5" stopColor="#E0862A"/>
            <stop offset="1" stopColor="#B4551A"/>
          </linearGradient>
        </defs>
        <circle cx="320" cy="310" r="282" fill="#7f8d97"/>
        <circle cx="320" cy="304" r="280" fill="url(#steel)"/>
        <circle cx="320" cy="304" r="246" fill="#aeb9c1"/>
        <circle cx="320" cy="307" r="243" fill="#e6ecef"/>
        <path d="M112 300C130 150 330 78 520 186C566 300 490 470 330 520C190 500 116 420 112 300Z" fill="#1F7A3D"/>
        <path d="M118 318C240 300 400 250 520 190" stroke="#6CB65A" strokeWidth="7" fill="none"/>
        <g stroke="#2F9450" strokeWidth="4" fill="none">
          <path d="M190 306L170 210M260 292L250 150M340 266L346 126M420 236L440 142M210 312L240 440M290 296L330 510M370 266L440 470M440 230L510 360"/>
        </g>
        <g transform="rotate(-19 320 330)">
          <path d="M70 372Q60 300 120 292L520 282Q584 290 580 344Q576 396 520 402L128 420Q78 420 70 372Z" fill="#7d3510" transform="translate(4 12)" opacity=".45"/>
          <path d="M70 366Q60 294 120 286L520 276Q584 284 580 338Q576 390 520 396L128 414Q78 414 70 366Z" fill="url(#dosa)"/>
          <path d="M92 338Q300 306 566 312" stroke="#FFDF8E" strokeWidth="10" fill="none" strokeLinecap="round" opacity=".8"/>
          <path d="M110 380Q320 366 560 356" stroke="#8E3F12" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".6"/>
          <g fill="#A84E17" opacity=".65">
            <ellipse cx="180" cy="346" rx="26" ry="6"/>
            <ellipse cx="300" cy="336" rx="34" ry="6"/>
            <ellipse cx="430" cy="342" rx="28" ry="6"/>
            <ellipse cx="248" cy="374" rx="20" ry="4"/>
            <ellipse cx="470" cy="372" rx="24" ry="4"/>
          </g>
          <ellipse cx="575" cy="338" rx="17" ry="52" fill="#8E3F12"/>
          <ellipse cx="577" cy="338" rx="11" ry="40" fill="#F2C335"/>
          <g fill="#C5281C">
            <circle cx="575" cy="318" r="5"/>
            <circle cx="580" cy="346" r="5"/>
          </g>
        </g>
        <g transform="translate(212 172)">
          <circle r="62" fill="#8d9aa3"/>
          <circle r="57" fill="#eef2f4"/>
          <circle r="49" fill="#F7F6EA"/>
          <path d="M-32-14Q-8-36 24-24" stroke="#fff" strokeWidth="7" fill="none" strokeLinecap="round" opacity=".7"/>
          <g fill="#2F7A33">
            <ellipse cx="14" cy="16" rx="17" ry="6" transform="rotate(24 14 16)"/>
            <ellipse cx="22" cy="2" rx="14" ry="5" transform="rotate(-30 22 2)"/>
          </g>
          <path d="M8 12L30 22M12 10L32-6" stroke="#6CB65A" strokeWidth="2"/>
          <g fill="#7A3B12">
            <circle cx="-24" cy="16" r="3"/>
            <circle cx="-16" cy="24" r="3"/>
            <circle cx="-27" cy="25" r="2.5"/>
            <circle cx="-10" cy="32" r="3"/>
          </g>
        </g>
        <g transform="translate(352 142)">
          <circle r="62" fill="#8d9aa3"/>
          <circle r="57" fill="#eef2f4"/>
          <circle r="49" fill="#D9421C"/>
          <path d="M-32-14Q-8-36 24-24" stroke="#FF8A52" strokeWidth="7" fill="none" strokeLinecap="round" opacity=".7"/>
        </g>
        <g transform="translate(436 452)">
          <circle r="62" fill="#8d9aa3"/>
          <circle r="57" fill="#eef2f4"/>
          <circle r="49" fill="#D98A1E"/>
          <path d="M-32-14Q-8-36 24-24" stroke="#FFC65C" strokeWidth="7" fill="none" strokeLinecap="round" opacity=".7"/>
          <g fill="#B93A16">
            <circle cx="-12" cy="6" r="9"/>
            <circle cx="16" cy="14" r="7"/>
          </g>
          <ellipse cx="4" cy="-10" rx="13" ry="5" fill="#2F7A33"/>
        </g>
      </svg>
      <svg viewBox="0 0 640 600" className="steam">
        <path d="M250 270c-30-40 30-70 0-110s20-70 0-110"/>
        <path d="M330 240c-30-40 30-70 0-110s20-70 0-110"/>
        <path d="M410 220c-30-40 30-70 0-110s20-70 0-110"/>
      </svg>
    </div>
  );
}
