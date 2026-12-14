// Новогодняя кайма по низу фото рецепта: фото от карточки отделяет не линия,
// а цепочка белых снежинок разного размера, уложенных волной.
const FLAKES: { x: number; y: number; r: number; rot: number }[] = [
  { x: 5, y: 34, r: 4.2, rot: 10 },
  { x: 19, y: 29.5, r: 7.6, rot: 0 },
  { x: 33, y: 33, r: 3.6, rot: 20 },
  { x: 46, y: 35.5, r: 5.6, rot: 8 },
  { x: 62, y: 38, r: 8.2, rot: 15 },
  { x: 77, y: 36, r: 3.8, rot: 0 },
  { x: 90, y: 35, r: 6, rot: 22 },
  { x: 104, y: 31, r: 4, rot: 5 },
  { x: 119, y: 30, r: 8, rot: 12 },
  { x: 134, y: 34, r: 4.2, rot: 25 },
  { x: 148, y: 36.5, r: 6.6, rot: 0 },
  { x: 162, y: 37, r: 3.8, rot: 14 },
  { x: 175, y: 34, r: 5.6, rot: 6 },
]

// Одна снежинка: шесть лучей, на каждом две пары «веточек» и точка в центре
const flakePath = (r: number) =>
  `M0 0V${-r} M0 ${-r * 0.42}l${r * 0.3} ${-r * 0.26} M0 ${-r * 0.42}l${-r * 0.3} ${-r * 0.26} M0 ${-r * 0.7}l${r * 0.2} ${-r * 0.18} M0 ${-r * 0.7}l${-r * 0.2} ${-r * 0.18}`

const Flake = ({ x, y, r, rot }: { x: number; y: number; r: number; rot: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`} strokeWidth={Math.max(1.1, r * 0.2)}>
    {[0, 60, 120, 180, 240, 300].map((a) => (
      <path key={a} transform={`rotate(${a})`} d={flakePath(r)} />
    ))}
    <circle r={r * 0.16} fill="#fff" stroke="none" />
  </g>
)

export const NewYearSnowflakes = () => (
  <svg
    className="pointer-events-none absolute -bottom-px left-0 w-full h-auto drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.18)]"
    viewBox="0 0 180 48"
    aria-hidden
  >
    {/* белая волна — фото плавно переходит в карточку */}
    <path
      fill="#fff"
      d="M0 48V35C15 29 30 29 45 34S75 41 90 36S120 29 135 33S165 40 180 34V48Z"
    />
    <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
      {FLAKES.map((f, i) => (
        <Flake key={i} {...f} />
      ))}
    </g>
  </svg>
)
