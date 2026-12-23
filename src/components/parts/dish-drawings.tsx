import type { ReactNode } from 'react';

const BOWL = 'M14 46H106C104 70 86 82 60 82S16 70 14 46Z';

/** One drawing for each kind of dish, 120 x 90. A drawing of the kind, never a picture of the dish itself. */
export const DRAWINGS: Record<string, ReactNode> = {
  plate: <><ellipse cx="60" cy="50" rx="52" ry="30" /><ellipse cx="60" cy="48" rx="32" ry="17" fill="none" /></>,
  dosa: <>
    <path fill="var(--turmeric)" d="M12 56C7 43 17 33 30 36L104 17C117 15 120 32 108 37L36 63C25 68 15 65 12 56Z" />
    <path fill="none" d="M19 54C16 46 24 41 29 46C33 51 26 57 23 53M48 41L52 52M66 36L70 46M85 31L88 40" />
    <path d="M52 66H88C87 78 79 83 70 83S53 78 52 66Z" /><ellipse cx="70" cy="66" rx="18" ry="5" />
    <path d="M92 58H116C115 67 110 71 104 71S93 67 92 58Z" /><ellipse cx="104" cy="58" rx="12" ry="4" />
  </>,
  curry: <>
    <path d="M20 44C6 40 6 56 22 56M100 44C114 40 114 56 98 56" fill="none" /><path d="M18 42H102C100 70 84 80 60 80S20 70 18 42Z" />
    <ellipse cx="60" cy="42" rx="42" ry="12" fill="var(--saffron)" /><path d="M38 36L50 31L56 40L44 45ZM58 44L70 40L75 48L64 52ZM70 30L82 33L79 42L67 38Z" />
    <path d="M46 20C42 14 50 12 46 5M62 18C58 12 66 10 62 3" fill="none" />
  </>,
  bhature: <>
    <path fill="var(--turmeric)" d="M8 56C4 22 30 8 52 14C76 20 82 46 72 62C60 76 14 76 8 56Z" /><path d="M22 34C26 26 34 23 40 24M56 30C60 34 62 40 61 46" fill="none" />
    <path d="M62 54H114C112 74 102 82 88 82S64 74 62 54Z" /><ellipse cx="88" cy="54" rx="26" ry="8" fill="var(--saffron)" />
    <circle cx="80" cy="53" r="3.4" /><circle cx="90" cy="56" r="3.4" /><circle cx="98" cy="52" r="3.4" />
  </>,
  puri: <>
    <circle cx="34" cy="58" r="22" fill="var(--turmeric)" /><circle cx="86" cy="58" r="22" fill="var(--turmeric)" /><circle cx="60" cy="32" r="23" fill="var(--turmeric)" />
    <ellipse cx="60" cy="20" rx="11" ry="6" /><ellipse cx="34" cy="47" rx="10" ry="5.5" /><ellipse cx="86" cy="47" rx="10" ry="5.5" /><path d="M54 20q6-8 12 0M29 47q5-7 10 0" fill="none" />
  </>,
  idli: <>
    <path d="M6 60C8 74 34 82 60 82S112 74 114 60Z" /><path d="M14 54C14 38 28 32 42 32S70 38 70 54C70 64 14 64 14 54Z" />
    <path d="M48 46C48 30 62 24 76 24S104 30 104 46C104 58 48 58 48 46Z" /><path d="M62 38h.1M80 34h.1M90 42h.1M30 46h.1M40 42h.1M4 60H116" fill="none" />
  </>,
  rice: <>
    <path d="M8 62C12 76 34 82 60 82S108 76 112 62Z" /><path fill="var(--turmeric)" d="M20 62C22 30 42 18 60 18S98 30 100 62Z" />
    <path d="M40 44l5-4M56 32l6 2M72 46l5-5M50 54l6-1M80 56l5-3M62 48l1-6M4 62H116" fill="none" />
  </>,
  noodles: <>
    <path d="M66 30L102 5M76 34L112 13" fill="none" /><path fill="var(--turmeric)" d="M18 47C14 34 28 28 38 34C42 22 56 22 62 32C68 24 80 24 86 34C98 30 104 38 102 47Z" />
    <path d="M30 45c4-7 9-7 12 0M48 43c4-8 10-8 13 0M70 44c4-7 10-7 13 0" fill="none" /><path d={BOWL} />
  </>,
  salad: <>
    <path fill="var(--leaf-night)" d="M16 47C8 30 26 18 40 28C46 12 68 12 74 27C88 16 110 28 104 47Z" /><path d="M36 40C38 34 42 32 46 32M80 40C80 34 84 32 88 32" fill="none" />
    <circle cx="58" cy="36" r="8" fill="var(--chilli)" /><path d={BOWL} />
  </>,
  bowl: <>
    <path d="M18 47C22 28 42 22 58 26V47Z" /><path fill="var(--saffron)" d="M54 47L60 24L78 20L80 47ZM74 47L82 24L100 30L102 47Z" />
    <path d="M62 32l14-3M62 40l15-3M84 34l14 3M83 42l16 2M30 38l5-3M42 34l5 2M38 43l5-2" fill="none" /><path d={BOWL} />
  </>,
  chaat: <>
    <path fill="var(--turmeric)" d="M20 47L34 18L52 40ZM68 40L88 14L100 47Z" /><path fill="var(--saffron)" d="M30 47C32 32 46 26 60 26S88 32 90 47Z" />
    <circle cx="50" cy="38" r="4" /><circle cx="64" cy="34" r="4" fill="var(--leaf-night)" /><circle cx="76" cy="41" r="4" /><path d={BOWL} />
  </>,
  bun: <>
    <path fill="var(--turmeric)" d="M18 42C18 20 38 10 60 10S102 20 102 42Z" /><path fill="var(--saffron)" d="M20 42H100C108 42 108 55 100 55H20C12 55 12 42 20 42Z" />
    <path fill="var(--turmeric)" d="M20 55H100V62C100 72 92 78 82 78H38C28 78 20 72 20 62Z" /><path d="M44 24h.1M58 19h.1M74 25h.1M60 31h.1" fill="none" />
  </>,
  flatbread: <>
    <ellipse cx="60" cy="58" rx="52" ry="24" fill="var(--turmeric)" /><ellipse cx="60" cy="46" rx="50" ry="23" fill="var(--turmeric)" />
    <path d="M34 44q6-5 12 0M72 52q6-5 12 0M80 36q5-4 9 0" fill="none" /><path d="M52 38L64 34L72 40L60 45Z" />
  </>,
  roll: <>
    <path fill="var(--turmeric)" d="M16 60L70 12C80 5 104 24 95 36L42 82C28 90 8 74 16 60Z" /><ellipse cx="83" cy="24" rx="8" ry="16" transform="rotate(-47 83 24)" fill="var(--saffron)" />
    <path d="M16 60L46 33C56 38 64 48 68 59L42 82C28 90 8 74 16 60Z" /><path d="M34 46C44 50 52 58 56 68" fill="none" />
  </>,
  vada: <>
    <ellipse cx="60" cy="48" rx="50" ry="32" fill="var(--turmeric)" /><ellipse cx="60" cy="43" rx="16" ry="9" /><path d="M28 42h.1M36 60h.1M62 66h.1M88 58h.1M92 40h.1M46 28h.1M74 28h.1" fill="none" />
  </>,
  sweet: <>
    <circle cx="42" cy="38" r="19" fill="var(--saffron)" /><circle cx="78" cy="38" r="19" fill="var(--saffron)" /><path d="M32 30q4-6 10-6M68 30q4-6 10-6" fill="none" />
    <path d="M8 48H112C108 70 88 80 60 80S12 70 8 48Z" /><path d="M20 58C34 64 86 64 100 58" fill="none" />
  </>,
  bar: <>
    <path fill="var(--turmeric)" d="M12 38L62 16L108 32L58 56Z" /><path fill="var(--saffron)" d="M12 38V58L58 80V56Z" /><path fill="var(--saffron)" d="M108 32V52L58 80V56Z" />
    <path d="M36 38h.1M54 30h.1M58 44h.1M78 32h.1M74 42h.1" fill="none" />
  </>,
  cup: <>
    <path d="M30 26H90L82 76C81 84 39 84 38 76Z" /><path fill="var(--turmeric)" d="M32 40H88L82 76C81 84 39 84 38 76Z" />
    <circle cx="46" cy="28" r="9" fill="var(--chilli)" /><circle cx="64" cy="24" r="9" fill="var(--leaf-night)" /><path d="M76 34L92 6" fill="none" /><path d="M50 54h.1M66 60h.1M56 70h.1" fill="none" />
  </>,
  fish: <>
    <path fill="var(--turmeric)" d="M8 48C26 20 66 18 86 42L112 24V72L86 54C66 78 26 76 8 48Z" /><path d="M34 30C42 40 42 56 34 66M52 38v18M64 38v18M76 42v12" fill="none" /><circle cx="24" cy="44" r="2.5" fill="#171312" />
  </>,
  crab: <>
    <path d="M36 62L14 72M38 70L22 84M84 62L106 72M82 70L98 84" fill="none" />
    <path fill="var(--saffron)" d="M34 46C16 46 6 28 18 10C20 20 28 22 34 14C42 26 42 36 40 44ZM86 46C104 46 114 28 102 10C100 20 92 22 86 14C78 26 78 36 80 44Z" />
    <ellipse cx="60" cy="56" rx="32" ry="22" fill="var(--saffron)" /><path d="M50 34V26M70 34V26M50 62q10 8 20 0" fill="none" /><circle cx="50" cy="24" r="4" /><circle cx="70" cy="24" r="4" />
  </>,
  thali: <>
    <ellipse cx="60" cy="50" rx="56" ry="34" /><ellipse cx="60" cy="48" rx="48" ry="27" fill="none" />
    <circle cx="36" cy="38" r="11" fill="var(--saffron)" /><circle cx="62" cy="33" r="11" fill="var(--leaf-night)" /><circle cx="87" cy="42" r="11" fill="var(--turmeric)" />
    <path d="M34 66C36 52 62 50 66 66Z" /><path fill="var(--turmeric)" d="M72 66C76 56 92 56 94 62Z" />
  </>,
};
