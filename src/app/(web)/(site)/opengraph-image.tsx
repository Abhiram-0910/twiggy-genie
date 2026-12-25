import { ImageResponse } from 'next/og';

export const alt = 'Twiggy Genie: say what you want to eat, see the bill, then say yes.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background: '#1a1614',
          color: '#fffaf6',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '0.04em', color: '#ffcf9f' }}>
            TWIGGY GENIE
          </div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              padding: '10px 22px',
              borderRadius: 999,
              background: '#fffdfb',
              color: '#171312',
            }}
          >
            9 MCP tools · 5 receipt checks
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: 960 }}>
          <div style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.02 }}>
            Say what you want to eat. See the bill. Then say yes.
          </div>
          <div style={{ fontSize: 30, color: '#c1b7b1', lineHeight: 1.35 }}>
            Dietary, allergen, budget, and confirmation guardrails enforced in code across web chat and any MCP assistant.
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, color: '#a0958e' }}>
          <span>120 restaurants · 3,000 dishes · 6 Indian cities</span>
          <span>India AI Open demo</span>
        </div>
      </div>
    ),
    size,
  );
}
