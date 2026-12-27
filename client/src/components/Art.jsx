// Original vector artwork: stadium, floodlights, neon swoosh and a generic batter. No real players or teams.
const FIGURES = {
  batter: ['0 -24 200 240', (
    <g stroke="#45ff3f" strokeWidth="2.5" fill="#04202a" strokeLinejoin="round">
      <path d="M44 62 C20 80 16 120 24 150 L4 214 H30 L52 162 L76 214 H102 L84 142 C96 112 92 80 72 64 Z" />
      <circle cx="60" cy="40" r="21" /><path d="M38 40 q22 -34 46 -4 l6 6 h-18" fill="#0a3b33" />
      <path d="M70 76 L112 58 L122 70 L84 98 Z" />
      <path d="M108 58 L176 -18 L192 -6 L124 70 Z" fill="#0d4a2b" />
    </g>
  )],
  ball: ['-56 -62 204 144', (
    <g>
      <circle r="46" fill="#a8121f" stroke="#ff6b6b" strokeWidth="2" /><path d="M-30 -35 Q10 0 -30 35 M-18 -42 Q24 0 -18 42" stroke="#fbe3c2" strokeWidth="2.5" strokeDasharray="4 4" fill="none" />
      {[70, 96, 122].map((x) => <rect key={x} x={x} y="-50" width="9" height="125" rx="4" fill="#e9c98f" transform={`rotate(${(x - 96) / 4} ${x} 20)`} />)}
    </g>
  )],
  trophy: ['-78 -36 156 196', (
    <g fill="#ffcf3a" stroke="#fff1b0" strokeWidth="2">
      <path d="M-40 20 H40 V55 C40 90 18 108 0 108 C-18 108 -40 90 -40 55Z" /><path d="M-40 32 C-76 32 -70 78 -30 80 M40 32 C76 32 70 78 30 80" fill="none" strokeWidth="8" stroke="#ffcf3a" />
      <rect x="-8" y="108" width="16" height="28" /><rect x="-36" y="136" width="72" height="18" rx="4" /><path d="M-22 6 L-28 -22 L-11 -9 L0 -30 L11 -9 L28 -22 L22 6Z" />
    </g>
  )],
};

export function Stadium({ className = '', figure = 'batter' }) {
  const art = FIGURES[figure];
  return (
    <div className={className} aria-hidden="true">
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 900 260" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#03101c" /><stop offset=".65" stopColor="#0a2e45" /><stop offset="1" stopColor="#031410" /></linearGradient>
        <radialGradient id="glow"><stop offset="0" stopColor="#e9fbff" stopOpacity=".95" /><stop offset=".25" stopColor="#7fd6ff" stopOpacity=".35" /><stop offset="1" stopColor="#7fd6ff" stopOpacity="0" /></radialGradient>
        <linearGradient id="swoosh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#45ff3f" stopOpacity="0" /><stop offset=".55" stopColor="#45ff3f" /><stop offset="1" stopColor="#c8ffb0" stopOpacity=".1" /></linearGradient>
        <pattern id="crowd" width="14" height="10" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.6" fill="#5b8fb0" opacity=".55" /><circle cx="10" cy="7" r="1.4" fill="#9fd0b8" opacity=".4" /></pattern>
      </defs>
      <rect width="900" height="260" fill="url(#sky)" />
      <path d="M0 150 Q450 90 900 150 V230 H0Z" fill="#071b2a" />
      <path d="M0 152 Q450 96 900 152 V222 H0Z" fill="url(#crowd)" />
      <path d="M0 222 Q450 196 900 222 V260 H0Z" fill="#06291a" />
      {[130, 770].map((x) => (
        <g key={x}>
          <rect x={x - 2} y="50" width="4" height="100" fill="#1d4256" />
          <circle cx={x} cy="48" r="55" fill="url(#glow)" />
          {[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) => <circle key={`${r}${c}`} cx={x - 20 + c * 10} cy={38 + r * 9} r="3.2" fill="#f4feff" />))}
        </g>
      ))}
      <path d="M150 240 C340 100 620 260 860 40" fill="none" stroke="url(#swoosh)" strokeWidth="9" strokeLinecap="round" />
      <path d="M220 250 C420 160 640 250 880 90" fill="none" stroke="url(#swoosh)" strokeWidth="3" opacity=".7" />
    </svg>
    {art && <svg className="absolute inset-y-0 right-[6%] hidden h-full w-2/5 sm:block" viewBox={art[0]} preserveAspectRatio="xMaxYMax meet">{art[1]}</svg>}
    </div>
  );
}

export const Logo = ({ className = '' }) => (
  <span className={`inline-flex items-center gap-2 font-head text-2xl font-bold italic ${className}`}>
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="13" fill="#45ff3f" /><path d="M7 24 C14 20 22 12 26 7" stroke="#02210c" strokeWidth="3" fill="none" /><ellipse cx="17" cy="19" rx="17" ry="7" fill="none" stroke="#eafff0" strokeWidth="1.6" transform="rotate(-28 17 17)" /></svg>
    <span>Krikbuzz <span className="neon">Live</span></span>
  </span>
);
