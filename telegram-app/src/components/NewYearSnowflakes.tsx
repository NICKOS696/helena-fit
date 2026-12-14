// Новогодняя кайма по низу фото рецепта: снежинки разного размера,
// выложенные волной — как сугробы, только из снежинок.
const FLAKES: { x: number; y: number; r: number; o: number }[] = [
  { x: 7, y: 17, r: 4.2, o: 0.95 },
  { x: 21, y: 12, r: 5.6, o: 1 },
  { x: 36, y: 16.5, r: 3.6, o: 0.9 },
  { x: 50, y: 19, r: 4.6, o: 0.95 },
  { x: 65, y: 13.5, r: 5.8, o: 1 },
  { x: 80, y: 11, r: 3.8, o: 0.9 },
  { x: 94, y: 16, r: 5, o: 1 },
  { x: 109, y: 19, r: 3.6, o: 0.9 },
  { x: 123, y: 14, r: 5.6, o: 1 },
  { x: 138, y: 11.5, r: 4, o: 0.92 },
  { x: 152, y: 16.5, r: 5.2, o: 1 },
  { x: 166, y: 13, r: 3.8, o: 0.9 },
  { x: 176, y: 18, r: 3.2, o: 0.85 },
]

// Одна снежинка: шесть лучей с «веточками»
const Flake = ({ x, y, r, o }: { x: number; y: number; r: number; o: number }) => (
  <g transform={`translate(${x} ${y})`} opacity={o}>
    {[0, 60, 120].map((a) => (
      <g key={a} transform={`rotate(${a})`}>
        <line x1={-r} y1="0" x2={r} y2="0" />
        <path
          d={`M${r * 0.55} 0 l${r * 0.28} ${-r * 0.28} M${r * 0.55} 0 l${r * 0.28} ${r * 0.28} M${-r * 0.55} 0 l${-r * 0.28} ${-r * 0.28} M${-r * 0.55} 0 l${-r * 0.28} ${r * 0.28}`}
        />
      </g>
    ))}
  </g>
)

export const NewYearSnowflakes = () => (
  <>
    {/* мягкое затемнение снизу — чтобы снежинки читались на светлых фото */}
    <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/25 to-transparent" />
    <svg
      className="pointer-events-none absolute bottom-0 left-0 w-full h-auto"
      viewBox="0 0 180 26"
      fill="none"
      stroke="#fff"
      strokeWidth="0.9"
      strokeLinecap="round"
      aria-hidden
    >
      {FLAKES.map((f, i) => (
        <Flake key={i} {...f} />
      ))}
    </svg>
  </>
)
