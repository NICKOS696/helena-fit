// Новогодняя гирлянда по верхнему краю фото рецепта: провод провисает тремя
// дугами, на нём тёплые лампочки с мягким свечением и лёгким мерцанием.
const BULBS: { x: number; y: number; c: string }[] = [
  { x: 15, y: 10.3, c: '#E5B84B' },
  { x: 30, y: 13.2, c: '#C8443F' },
  { x: 45, y: 11.8, c: '#5E8F5A' },
  { x: 75, y: 12, c: '#E5B84B' },
  { x: 90, y: 14, c: '#C8443F' },
  { x: 105, y: 12, c: '#5E8F5A' },
  { x: 135, y: 11.8, c: '#E5B84B' },
  { x: 150, y: 13.2, c: '#C8443F' },
  { x: 165, y: 10.3, c: '#5E8F5A' },
]

export const NewYearGarland = () => (
  <svg
    className="pointer-events-none absolute top-0 left-0 w-full h-auto"
    viewBox="0 0 180 26"
    aria-hidden
  >
    <path
      d="M0 3 Q30 22 60 6 Q90 22 120 6 Q150 22 180 3"
      fill="none"
      stroke="#2F3A2A"
      strokeWidth="0.9"
      strokeLinecap="round"
    />
    {BULBS.map((b, i) => (
      <g key={i}>
        {/* свечение */}
        <circle
          cx={b.x}
          cy={b.y + 4.2}
          r="6"
          fill={b.c}
          className="garland-glow"
          style={{ animationDelay: `${(i % 3) * 0.7}s` }}
        />
        {/* цоколь и лампочка */}
        <rect x={b.x - 1.1} y={b.y - 0.3} width="2.2" height="1.8" rx="0.5" fill="#2F3A2A" />
        <ellipse cx={b.x} cy={b.y + 4.2} rx="2.5" ry="3.1" fill={b.c} />
        <ellipse cx={b.x - 0.8} cy={b.y + 3.2} rx="0.7" ry="1" fill="#fff" opacity="0.65" />
      </g>
    ))}
  </svg>
)
