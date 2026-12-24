// Тонкая нить огоньков по верхнему краю нижнего меню.
// Цвета и мерцание — те же, что у гирлянды на новогодних рецептах.
const W = 360
const SEG = 40
const DROP = 7

// провисающая нить: дуги между «крепежами» каждые SEG
const strand = Array.from({ length: W / SEG }, (_, i) => {
  const x = i * SEG
  return `${i === 0 ? `M${x} 0 ` : ''}Q${x + SEG / 2} ${DROP * 2} ${x + SEG} 0`
}).join(' ')

// огоньки в нижней точке каждой дуги и между ними
const lights = Array.from({ length: (W / SEG) * 2 }, (_, i) => {
  const x = SEG / 4 + (i * SEG) / 2
  return { x, y: DROP * 0.78, big: i % 2 === 0 }
})

export const NavGarland = () => (
  <svg
    className="pointer-events-none absolute left-0 top-0 w-full overflow-visible"
    viewBox={`0 0 ${W} 14`}
    preserveAspectRatio="none"
    height="14"
    aria-hidden
  >
    <path d={strand} fill="none" stroke="rgba(110,120,90,0.45)" strokeWidth="0.7" vectorEffect="non-scaling-stroke" />
    {lights.map((l, i) => (
      <g
        key={i}
        className="garland-twinkle"
        style={{ animationDelay: `${-((i * 3) % 7) * 0.45}s` }}
      >
        <circle
          cx={l.x}
          cy={l.y}
          r={l.big ? 4.6 : 3.6}
          opacity="0.28"
          className="garland-color"
          style={{ animationDelay: `${-((i * 5) % 8)}s` }}
        />
        <circle
          cx={l.x}
          cy={l.y}
          r={l.big ? 2.1 : 1.6}
          className="garland-color"
          style={{ animationDelay: `${-((i * 5) % 8)}s` }}
        />
      </g>
    ))}
  </svg>
)
