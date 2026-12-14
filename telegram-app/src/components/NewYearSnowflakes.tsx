// Новогодняя кайма по низу фото рецепта: белая волна и крупные снежинки
// вразброс — большие «лежат» на волне, поменьше кружатся над ней.
const FLAKES: { x: number; y: number; r: number; rot: number; o?: number }[] = [
  // крупные — на гребне волны, наполовину сливаются с ней
  { x: 24, y: 31, r: 10.5, rot: 0 },
  { x: 93, y: 35, r: 12, rot: 15 },
  { x: 151, y: 32, r: 10, rot: 8 },
  // средние — чуть выше
  { x: 8, y: 17, r: 5.2, rot: 10, o: 0.95 },
  { x: 57, y: 23, r: 6.4, rot: 22, o: 0.95 },
  { x: 123, y: 19, r: 6.8, rot: 5, o: 0.95 },
  { x: 173, y: 15, r: 4.8, rot: 18, o: 0.9 },
  // мелкие — россыпью
  { x: 39, y: 11, r: 3.2, rot: 0, o: 0.8 },
  { x: 76, y: 13, r: 3.6, rot: 12, o: 0.85 },
  { x: 106, y: 7, r: 2.8, rot: 25, o: 0.7 },
  { x: 141, y: 9, r: 3.1, rot: 6, o: 0.75 },
]

// Одна снежинка: шесть лучей, на каждом две пары «веточек» и точка в центре
const Flake = ({ x, y, r, rot, o = 1 }: { x: number; y: number; r: number; rot: number; o?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={o} strokeWidth={Math.max(0.7, r * 0.15)}>
    {[0, 60, 120, 180, 240, 300].map((a) => (
      <path
        key={a}
        transform={`rotate(${a})`}
        d={`M0 0V${-r} M0 ${-r * 0.42}l${r * 0.3} ${-r * 0.26} M0 ${-r * 0.42}l${-r * 0.3} ${-r * 0.26} M0 ${-r * 0.7}l${r * 0.2} ${-r * 0.18} M0 ${-r * 0.7}l${-r * 0.2} ${-r * 0.18}`}
      />
    ))}
    <circle r={r * 0.13} fill="#fff" stroke="none" />
  </g>
)

export const NewYearSnowflakes = () => (
  <svg
    className="pointer-events-none absolute -bottom-px left-0 w-full h-auto drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.22)]"
    viewBox="0 0 180 44"
    aria-hidden
  >
    <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
      {FLAKES.map((f, i) => (
        <Flake key={i} {...f} />
      ))}
    </g>
    {/* белая волна — фото плавно переходит в карточку */}
    <path
      fill="#fff"
      d="M0 44V35C15 29 30 29 45 34S75 41 90 36S120 29 135 33S165 40 180 34V44Z"
    />
    {/* золотая линия по гребню волны — в тон рамке карточки */}
    <path
      fill="none"
      stroke="#C9A96A"
      strokeWidth="1"
      strokeLinecap="round"
      d="M0 35C15 29 30 29 45 34S75 41 90 36S120 29 135 33S165 40 180 34"
    />
  </svg>
)
