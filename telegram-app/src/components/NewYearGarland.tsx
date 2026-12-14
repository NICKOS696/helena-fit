// Новогодняя гирлянда по верхнему краю фото рецепта: провод провисает тремя
// дугами, на нём яркие лампочки. Цвета переключаются по кругу
// (красный → жёлтый → зелёный → синий), соседние лампочки — со сдвигом.
const BULBS: { x: number; y: number }[] = [
  { x: 15, y: 10.3 },
  { x: 30, y: 13.2 },
  { x: 45, y: 11.8 },
  { x: 75, y: 12 },
  { x: 90, y: 14 },
  { x: 105, y: 12 },
  { x: 135, y: 11.8 },
  { x: 150, y: 13.2 },
  { x: 165, y: 10.3 },
]

export const NewYearGarland = () => (
  <svg
    className="pointer-events-none absolute top-0 left-0 w-full h-auto"
    viewBox="0 0 180 28"
    aria-hidden
  >
    <path
      d="M0 3 Q30 22 60 6 Q90 22 120 6 Q150 22 180 3"
      fill="none"
      stroke="#1F2A1C"
      strokeWidth="1"
      strokeLinecap="round"
    />
    {BULBS.map((b, i) => {
      // сдвиг фазы: соседние лампочки горят разными цветами
      const delay = `${-(i % 4) * 0.9}s`
      return (
        <g key={i}>
          {/* свечение */}
          <circle
            cx={b.x}
            cy={b.y + 4.4}
            r="7"
            className="garland-color garland-glow"
            style={{ animationDelay: delay }}
          />
          {/* цоколь и лампочка */}
          <rect x={b.x - 1.2} y={b.y - 0.3} width="2.4" height="1.9" rx="0.5" fill="#1F2A1C" />
          <ellipse
            cx={b.x}
            cy={b.y + 4.4}
            rx="2.9"
            ry="3.6"
            className="garland-color"
            style={{ animationDelay: delay }}
          />
          <ellipse cx={b.x - 0.9} cy={b.y + 3.2} rx="0.8" ry="1.2" fill="#fff" opacity="0.75" />
        </g>
      )
    })}
  </svg>
)
