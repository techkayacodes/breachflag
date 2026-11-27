// The BreachFlag mark: three matching chevrons that fade in towards the tail.
const RED = "#E5484D";
const PIECES: [number, string][] = [
  [16.5, "0.4"],
  [32, "0.7"],
  [47.5, "1"],
];

export function LogoMark({ height = 16, className }: { height?: number; className?: string }) {
  const width = (height * 55) / 32;
  return (
    <svg aria-hidden="true" viewBox="4.5 16 55 32" width={width} height={height} className={className}>
      {PIECES.map(([a, o]) => (
        <polygon
          key={a}
          points={`${a},16 ${a + 12},16 ${a},32 ${a + 12},48 ${a},48 ${a - 12},32`}
          fill={RED}
          opacity={o}
        />
      ))}
    </svg>
  );
}
