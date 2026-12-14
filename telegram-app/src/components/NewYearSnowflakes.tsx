// Новогодняя кайма по низу фото рецепта: край фото «вырезан» силуэтами
// белых снежинок — они наполовину выступают из белой части карточки.
const FLAKES: { x: number; r: number }[] = [
  { x: 2, r: 7 },
  { x: 20, r: 10 },
  { x: 40, r: 7.5 },
  { x: 60, r: 10.5 },
  { x: 80, r: 7.5 },
  { x: 100, r: 10.5 },
  { x: 120, r: 7.5 },
  { x: 140, r: 10 },
  { x: 160, r: 7.5 },
  { x: 178, r: 7 },
]
const BASE = 15 // линия, где фото переходит в белую часть карточки

// Одна снежинка: шесть лучей с «веточками», один луч смотрит вверх
const Flake = ({ x, r }: { x: number; r: number }) => (
  <g transform={`translate(${x} ${BASE})`}>
    {[30, 90, 150].map((a) => (
      <g key={a} transform={`rotate(${a})`}>
        <line x1={-r} y1="0" x2={r} y2="0" />
        <path
          d={`M${r * 0.5} 0 l${r * 0.3} ${-r * 0.3} M${r * 0.5} 0 l${r * 0.3} ${r * 0.3} M${-r * 0.5} 0 l${-r * 0.3} ${-r * 0.3} M${-r * 0.5} 0 l${-r * 0.3} ${r * 0.3}`}
        />
      </g>
    ))}
  </g>
)

export const NewYearSnowflakes = () => (
  <svg
    className="pointer-events-none absolute -bottom-px left-0 w-full h-auto"
    viewBox={`0 0 180 ${BASE}`}
    aria-hidden
  >
    <g fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      {FLAKES.map((f, i) => (
        <Flake key={i} {...f} />
      ))}
    </g>
    {/* тонкая белая полоска у самой кромки — снежинки сливаются с карточкой */}
    <rect x="0" y={BASE - 1.6} width="180" height="1.6" fill="#fff" />
  </svg>
)
