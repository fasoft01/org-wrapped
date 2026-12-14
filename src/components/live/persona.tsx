/**
 * An anonymous avatar: a GitHub-style identicon drawn from the visitor hash. The same visitor
 * gets the same face all day, and it says nothing about who they are.
 */

function hashOf(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h >>> 0;
}

const HUES = [12, 28, 45, 160, 190, 215, 255, 290, 330, 350];

export function personaColor(seed: string) {
  return `hsl(${HUES[hashOf(seed) % HUES.length]} 85% 62%)`;
}

export function Persona({ seed, size = 32, className = "" }: { seed: string; size?: number; className?: string }) {
  const h = hashOf(seed);
  const color = personaColor(seed);
  // 5×5, mirrored down the middle: 15 bits decide the pattern.
  const cells: [number, number][] = [];
  for (let i = 0; i < 15; i++) {
    if ((h >>> (i + 4)) & 1) {
      const x = Math.floor(i / 5);
      const y = i % 5;
      cells.push([x, y]);
      if (x !== 2) cells.push([4 - x, y]);
    }
  }
  if (cells.length < 4) cells.push([2, 1], [1, 3], [3, 3], [2, 2]);
  return (
    <svg viewBox="-1 -1 7 7" width={size} height={size} className={className} aria-hidden="true">
      <rect x="-1" y="-1" width="7" height="7" fill="#f3eee6" />
      {cells.map(([x, y]) => (
        <rect key={`${x}:${y}`} x={x} y={y} width="1.02" height="1.02" fill={color} />
      ))}
    </svg>
  );
}

/** A country's flag emoji, drawn with the bundled Twemoji flag font where the system has none. */
export function Flag({ code, className = "" }: { code: string | null; className?: string }) {
  if (!code || !/^[A-Z]{2}$/.test(code)) return <span className={`flag ${className}`}>🌐</span>;
  const flag = String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
  return (
    <span className={`flag ${className}`} role="img" aria-label={code}>
      {flag}
    </span>
  );
}
