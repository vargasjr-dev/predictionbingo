// Use a stable seed so the same robot can appear beside future grades.
export function ServiceAvatar({ seed }: { seed: number }) {
  const color = `hsl(${seed % 360} 85% 73%)`;
  const antenna = 16 + ((seed >> 9) % 17);
  const eyes = 4 + ((seed >> 14) % 4);
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-12 shrink-0 rounded-2xl" fill={color}>
      <rect width="48" height="48" opacity=".16" />
      <path d={`M24 17 L${antenna} 9`} stroke={color} strokeWidth="2" />
      <circle cx={antenna} cy="9" r="3" />
      <rect x="6" y="22" width="36" height="10" rx="4" />
      <rect x="9" y="15" width="30" height="24" rx={5 + ((seed >> 17) % 8)} />
      <rect x="12" y="19" width="24" height="15" rx="7" fill="#14162b" />
      {[24 - eyes, 24 + eyes].map(x => <rect key={x} x={x - 2} y="23" width="4" height={5 + ((seed >> 20) % 4)} rx="2" />)}
    </svg>
  );
}
