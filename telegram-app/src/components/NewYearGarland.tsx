// Новогодняя гирлянда по верхнему краю фото рецепта — в духе «роса»:
// две тонкие нити, маленькие огоньки с мягким ореолом. Цвета плавно
// переливаются (рубин → янтарь → изумруд → сапфир), огоньки мерцают.
const STRAND_A = 'M0 2 Q30 20 60 5 Q90 20 120 5 Q150 20 180 2'
const STRAND_B = 'M0 6 Q45 16 90 3 Q135 16 180 6'

const LIGHTS: { x: number; y: number; s: number }[] = [
  // основная нить
  { x: 12, y: 7.9, s: 1 },
  { x: 30, y: 11.8, s: 1.15 },
  { x: 48, y: 9.7, s: 1 },
  { x: 72, y: 9.8, s: 1 },
  { x: 90, y: 12.5, s: 1.15 },
  { x: 108, y: 9.8, s: 1 },
  { x: 132, y: 9.7, s: 1 },
  { x: 150, y: 11.8, s: 1.15 },
  { x: 168, y: 7.9, s: 1 },
  // вторая нить — огоньки помельче
  { x: 27, y: 9.9, s: 0.75 },
  { x: 63, y: 8.7, s: 0.75 },
  { x: 117, y: 8.7, s: 0.75 },
  { x: 153, y: 9.9, s: 0.75 },
]

export const NewYearGarland = () => (
  <>
    {/* лёгкие «сумерки» сверху — на их фоне огоньки светятся */}
    <span className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/45 via-black/15 to-transparent" />
    <svg
      className="pointer-events-none absolute top-0 left-0 w-full h-auto overflow-visible"
      viewBox="0 0 180 30"
      aria-hidden
    >
      <defs>
        <filter id="ny-garland-blur" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>
      <g fill="none" strokeLinecap="round">
        <path d={STRAND_B} stroke="rgba(255,255,255,0.35)" strokeWidth="0.35" />
        <path d={STRAND_A} stroke="rgba(255,255,255,0.55)" strokeWidth="0.45" />
      </g>
      {LIGHTS.map((l, i) => {
        // сдвиг фаз: соседние огоньки разного цвета и мерцают вразнобой
        const colorDelay = `${-((i * 5) % 8) * 1.0}s`
        const twinkleDelay = `${-((i * 3) % 7) * 0.45}s`
        return (
          <g key={i} className="garland-twinkle" style={{ animationDelay: twinkleDelay }}>
            {/* широкий мягкий ореол */}
            <circle
              cx={l.x}
              cy={l.y}
              r={5.2 * l.s}
              filter="url(#ny-garland-blur)"
              className="garland-color"
              style={{ animationDelay: colorDelay }}
            />
            {/* сам огонёк и яркая сердцевина */}
            <circle
              cx={l.x}
              cy={l.y}
              r={1.9 * l.s}
              className="garland-color"
              style={{ animationDelay: colorDelay }}
            />
            <circle cx={l.x} cy={l.y} r={0.95 * l.s} fill="#fff" opacity="0.92" />
          </g>
        )
      })}
    </svg>
  </>
)
