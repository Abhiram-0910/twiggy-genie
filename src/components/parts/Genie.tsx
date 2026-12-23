type GenieProps = {
  className?: string;
  /** 0 to 1: how far his eyes follow a line of text. Null when he looks at you. */
  reads?: number | null;
  happy?: boolean;
};

const BODY = (
  <>
    <path d="M94 154C78 150 80 134 94 126C68 124 48 106 50 78C52 48 78 44 88 26C92 18 90 9 82 3C110 3 127 20 124 40C146 46 158 62 154 86C151 110 132 123 112 127C126 135 124 150 110 154Z" />
    <path d="M42 170C46 146 76 146 100 146S154 146 158 170Z" /><path d="M34 168H166V190Q100 204 34 190Z" /><path d="M36 196Q100 210 164 196V218Q100 232 36 218Z" />
    <path d="M38 224Q100 238 162 224V244Q100 260 38 244Z" /><path d="M28 164h11v72q-5.500 7-11 0ZM161 164h11v72q-5.500 7-11 0Z" />
  </>
);

/** Our own figure: steam that rises from a tiffin box. */
export function Genie({ className = '', reads = null, happy = false }: GenieProps) {
  return (
    <svg className={`genie ${className}`} viewBox="0 0 200 262" aria-hidden="true" strokeLinejoin="round">
      <g fill="#fff" stroke="#fff" strokeWidth="24">{BODY}</g>
      <g fill="#fff" stroke="#171312" strokeWidth="4.500">{BODY}</g>
      <path d="M54 181q14 4 30 5M56 211q24 6 50 6M58 238q10 3 20 4" fill="none" stroke="#171312" strokeWidth="4" strokeLinecap="round" />
      <g fill="#fff" stroke="#171312" strokeWidth="4"><ellipse cx="87" cy="76" rx="13" ry="16" /><ellipse cx="119" cy="76" rx="13" ry="16" /></g>
      <g className="eyes" fill="#171312" style={{ translate: reads === null ? '0 0' : `${-5 + reads * 8}px 5px` }}><circle cx="87" cy="78" r="6.500" /><circle cx="119" cy="78" r="6.500" /></g>
      <path d={happy ? 'M90 101Q103 119 116 101Z' : 'M92 104Q103 112 114 103'} fill="none" stroke="#171312" strokeWidth="4.500" strokeLinecap="round" />
    </svg>
  );
}

/** Small, for the navigation. */
export const GenieMark = () => (
  <svg viewBox="20 0 160 262" aria-hidden="true"><g fill="#fff" stroke="var(--night)" strokeWidth="7">{BODY}</g><g fill="var(--night)"><circle cx="86" cy="78" r="8" /><circle cx="118" cy="78" r="8" /></g></svg>
);
