// Новогодние шапки снега: лежат на верхнем краю карточки и на круглой
// кнопке меню. Чисто декоративные, нажатия не перехватывают.

const MOUND =
  'M0 10C7 10 9 3.5 22 3s22 3.5 36 1.5S82 1.5 90 5.5s6 4.5 10 4.5Z'

// где лежит снег на карточке: [отступ слева %, ширина %]
const LAYOUTS: [number, number][][] = [
  [[5, 44], [66, 26]],
  [[52, 42], [8, 22]],
  [[24, 50]],
]

export const SnowCap = ({ variant = 0 }: { variant?: number }) => (
  <>
    {LAYOUTS[variant % LAYOUTS.length].map(([left, width], i) => (
      <svg
        key={i}
        className="ny-cap pointer-events-none absolute bottom-full z-10"
        style={{ left: `${left}%`, width: `${width}%` }}
        viewBox="0 0 100 10"
        height={i === 0 ? 9 : 7}
        preserveAspectRatio="none"
        aria-hidden
      >
        <path d={MOUND} fill="#fff" />
      </svg>
    ))}
  </>
)

// шапочка на круглой кнопке в центре меню
export const SnowCapRound = () => (
  <svg
    className="ny-cap pointer-events-none absolute left-1/2 -translate-x-1/2 -top-[5px]"
    width="44"
    height="17"
    viewBox="0 0 44 17"
    aria-hidden
  >
    <path
      d="M2.5 16C5 6.5 13 1 22 1s17 5.5 19.5 15c-2.5-2.8-5-1.2-7.5-3.300s-5-.2-8-1.700-6 1.300-9-.2-5 2-7.500 1.700-4.500.5-7 3.500Z"
      fill="#fff"
    />
  </svg>
)
