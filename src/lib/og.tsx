import { ImageResponse } from "next/og";

// The social preview card used when BreachFlag links are shared (X, Reddit,
// Hacker News, WhatsApp, Slack). Black, white and grey with the red mark.

export const OG_SIZE = { width: 1200, height: 630 };
const RED = "#dc2626";
const PIECES: [number, number][] = [
  [16.5, 0.35],
  [32, 0.65],
  [47.5, 1],
];

function Mark({ height }: { height: number }) {
  const width = (height * 55) / 32;
  return (
    <svg viewBox="4.5 16 55 32" width={width} height={height}>
      {PIECES.map(([a, opacity]) => (
        <polygon
          key={a}
          points={`${a},16 ${a + 12},16 ${a},32 ${a + 12},48 ${a},48 ${a - 12},32`}
          fill={RED}
          fillOpacity={opacity}
        />
      ))}
    </svg>
  );
}

export function ogImage({ eyebrow, title, footer }: { eyebrow?: string; title: string; footer?: string }) {
  const size = title.length > 70 ? 54 : title.length > 40 ? 64 : 76;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#000",
          color: "#ededed",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <Mark height={34} />
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }}>BreachFlag</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {eyebrow ? (
            <div style={{ fontSize: 26, color: RED, textTransform: "uppercase", letterSpacing: 3 }}>{eyebrow}</div>
          ) : null}
          <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5, maxWidth: 1040 }}>
            {title}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#8b8b95" }}>
          <div>{footer ?? "Compliance and security checks for AI-built apps"}</div>
          <div style={{ color: "#ededed" }}>npx breachflag</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
