import { cn } from "cn";
import type { BannerTone, Pool } from "@/lib/data";
import { hashSeed } from "@/lib/series";

const tones: Record<BannerTone, [string, string, string, string, string]> = {
  ink: ["#101820", "#1b3a42", "#d39255", "#f0e2cc", "#7ecfc4"],
  sea: ["#121a24", "#24384c", "#c5d2df", "#f4f7fa", "#8aa0b5"],
  coast: ["#102824", "#1d6a58", "#d7efe6", "#f7f3ea", "#0f4e46"],
  harbor: ["#101820", "#1a4c86", "#b9ddf2", "#f6f3ec", "#16324f"],
  cell: ["#1a1712", "#3c3326", "#e2b45e", "#f7f2e8", "#6d5836"],
  ash: ["#1b1b1b", "#3a3a3a", "#c4beb4", "#f3f1ed", "#6d6963"],
};

export function AbstractBanner({
  tone,
  seed,
  className,
  scrim = false,
}: {
  tone: BannerTone;
  seed: string;
  className?: string;
  scrim?: boolean;
}) {
  const [deep, mid, metal, light, wake] = tones[tone];
  const shift = hashSeed(seed) % 80;
  const id = `cw-${seed.replace(/[^a-z0-9-]/gi, "")}`;

  return (
    <svg
      viewBox="0 0 800 480"
      preserveAspectRatio="xMidYMid slice"
      className={cn("h-full w-full", className)}
      aria-hidden
    >
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={metal} />
          <stop offset="0.45" stopColor={light} />
          <stop offset="1" stopColor={wake} />
        </linearGradient>
        <linearGradient id={`${id}-scrim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.35" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.78" />
        </linearGradient>
        <filter id={`${id}-blur`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
      </defs>
      <rect width="800" height="480" fill={deep} />
      <g
        className="animate-wake-drift-alt motion-reduce:animate-none [transform-box:fill-box]"
      >
        <ellipse cx={160 + shift} cy="60" rx="280" ry="150" fill={mid} filter={`url(#${id}-blur)`} opacity="0.95" />
        <ellipse cx={640 - shift} cy="420" rx="240" ry="120" fill={wake} filter={`url(#${id}-blur)`} opacity="0.35" />
      </g>
      <g
        className="animate-wake-drift motion-reduce:animate-none [transform-box:fill-box]"
      >
        <path
          d={`M-40 ${300 - shift * 0.4} C 180 ${120 + shift}, 360 ${420 - shift}, 560 ${190} S 860 ${80 + shift} 880 210`}
          fill="none"
          stroke={`url(#${id}-metal)`}
          strokeWidth="54"
          strokeLinecap="round"
        />
        <path
          d={`M-20 ${250 - shift * 0.2} C 200 ${80 + shift * 0.3}, 420 ${360}, 640 ${160} S 900 40 940 150`}
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.55"
        />
      </g>
      <path
        className="animate-wake-flow motion-reduce:animate-none"
        strokeDasharray="8 16"
        d="M40 400c80-28 140-28 190 0s120 28 190 0 130-28 210 0"
        fill="none"
        stroke={light}
        strokeWidth="1.2"
        opacity="0.7"
      />
      {scrim ? <rect width="800" height="480" fill={`url(#${id}-scrim)`} /> : null}
    </svg>
  );
}

export function AbstractPlayer({ pool }: { pool: Pool }) {
  return (
    <div className="overflow-hidden rounded-xl bg-black" aria-hidden>
      <AbstractBanner tone={pool.tone} seed={`${pool.id}-stage`} className="aspect-[16/9]" />
    </div>
  );
}
