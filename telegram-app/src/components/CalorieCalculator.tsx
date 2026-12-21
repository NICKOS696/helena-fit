import { useState, useEffect } from 'react'
import { Card } from '@/components/Card'
import { Calculator, ChevronDown, Droplets, Info } from 'lucide-react'

type Gender = 'male' | 'female'
type Activity = 1.2 | 1.375 | 1.55 | 1.725 | 1.9
type Goal = 'lose' | 'maintain' | 'gain'

interface FormState {
  age: string
  gender: Gender
  weight: string
  height: string
  activity: Activity
  goal: Goal
}

interface Result {
  calories: number
  protein: number
  fat: number
  carbs: number
  bmr: number
  water: number
}

// Доп. вода в зависимости от уровня активности (литры), к базе 30 мл/кг
const waterActivityBonus: Record<Activity, number> = {
  1.2: 0,
  1.375: 0.3,
  1.55: 0.5,
  1.725: 0.7,
  1.9: 1.0,
}

const STORAGE_KEY = 'kbju_calculator_v1'

const activityOptions: { value: Activity; label: string }[] = [
  { value: 1.2, label: 'Минимальная, сидячая работа' },
  { value: 1.375, label: 'Лёгкая, 1–3 раза в неделю' },
  { value: 1.55, label: 'Средняя, 3–5 раз в неделю' },
  { value: 1.725, label: 'Высокая, 6–7 раз в неделю' },
  { value: 1.9, label: 'Очень высокая, спортсмен' },
]

const goalOptions: { value: Goal; label: string; multiplier: number }[] = [
  { value: 'lose', label: 'Похудение', multiplier: 0.8 },
  { value: 'maintain', label: 'Поддержание', multiplier: 1 },
  { value: 'gain', label: 'Набор массы', multiplier: 1.15 },
]

export const CalorieCalculator = ({ bare = false }: { bare?: boolean }) => {
  const [form, setForm] = useState<FormState>({
    age: '',
    gender: 'female',
    weight: '',
    height: '',
    activity: 1.375,
    goal: 'maintain',
  })
  const [result, setResult] = useState<Result | null>(null)
  // bare — калькулятор на отдельном экране: без шапки-кнопки, форма сразу открыта
  const [open, setOpen] = useState(bare)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (parsed.form) setForm(parsed.form)
        if (parsed.result) setResult(parsed.result)
      }
    } catch {}
  }, [])

  const calculate = (e: React.FormEvent) => {
    e.preventDefault()
    const age = parseInt(form.age)
    const weight = parseFloat(form.weight)
    const height = parseFloat(form.height)

    if (!age || !weight || !height) return

    // Формула Миффлина–Сан Жеора
    const bmr =
      form.gender === 'male'
        ? 10 * weight + 6.25 * height - 5 * age + 5
        : 10 * weight + 6.25 * height - 5 * age - 161

    const tdee = bmr * form.activity
    const goalMult = goalOptions.find((g) => g.value === form.goal)!.multiplier
    const calories = Math.round(tdee * goalMult)

    // Макросы (процент от калорий):
    // Белки 27% / 4 ккал, Жиры 27% / 9 ккал, Углеводы 46% / 4 ккал
    const protein = Math.round((calories * 0.27) / 4)
    const fat = Math.round((calories * 0.27) / 9)
    const carbs = Math.round((calories * 0.46) / 4)

    // Норма воды: 30 мл на кг веса + поправка на активность
    const water = Math.round((weight * 0.03 + waterActivityBonus[form.activity]) * 10) / 10

    const newResult = { calories, protein, fat, carbs, bmr: Math.round(bmr), water }
    setResult(newResult)

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ form, result: newResult })
      )
    } catch {}
  }

  // Общий вид полей и переключателей — как в формах кабинета
  const field =
    'w-full h-11 px-3.5 bg-[#F3F1EB] rounded-[13px] text-[16px] text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/30 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
  const seg = (active: boolean) =>
    `flex-1 rounded-[10px] text-[13px] whitespace-nowrap transition-colors ${
      active
        ? 'bg-white text-text-primary font-semibold shadow-[0_1px_3px_rgba(60,50,30,.12)]'
        : 'text-[#7C7B73] font-medium'
    }`

  return (
    <Card className="!p-0 !rounded-[20px] overflow-hidden">
      {!bare && (
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
      >
        <Calculator className="w-[20px] h-[20px] text-[#5A6447] shrink-0" strokeWidth={1.9} />
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-text-primary">Калькулятор КБЖУ</span>
          {!open && (
            <span className="block text-[13px] text-text-secondary">
              Дневная норма калорий и воды
            </span>
          )}
        </span>
        <span className="text-[13.5px] font-medium text-[#5A6447]">{open ? 'Скрыть' : 'Открыть'}</span>
        <ChevronDown
          className={`w-[18px] h-[18px] text-text-secondary transition-transform shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      )}

      {open && (
        <form onSubmit={calculate} className={`px-4 pb-4 space-y-3.5 ${bare ? 'pt-4' : 'pt-1'}`}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] text-text-secondary mb-1.5">
                Возраст
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="10"
                max="100"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
                className={field}
                required
              />
            </div>
            <div>
              <label className="block text-[12.5px] text-text-secondary mb-1.5">Пол</label>
              <div className="flex h-11 p-[3px] gap-[3px] bg-[#F3F1EB] rounded-[13px]">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, gender: 'female' })}
                  className={seg(form.gender === 'female')}
                >
                  Жен
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, gender: 'male' })}
                  className={seg(form.gender === 'male')}
                >
                  Муж
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] text-text-secondary mb-1.5">
                Вес (кг)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="20"
                max="300"
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
                className={field}
                required
              />
            </div>
            <div>
              <label className="block text-[12.5px] text-text-secondary mb-1.5">
                Рост (см)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="100"
                max="250"
                value={form.height}
                onChange={(e) => setForm({ ...form, height: e.target.value })}
                className={field}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] text-text-secondary mb-1.5">
              Уровень активности
            </label>
            <div className="relative">
            <select
              value={form.activity}
              onChange={(e) =>
                setForm({ ...form, activity: parseFloat(e.target.value) as Activity })
              }
              className="w-full h-11 pl-3.5 pr-9 bg-[#F3F1EB] rounded-[13px] text-[15px] text-text-primary truncate appearance-none focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {activityOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-text-secondary" />
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] text-text-secondary mb-1.5">Цель</label>
            <div className="grid grid-cols-3 h-11 p-[3px] gap-[3px] bg-[#F3F1EB] rounded-[13px]">
              {goalOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setForm({ ...form, goal: opt.value })}
                  className={seg(form.goal === opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full bg-primary text-white py-[13px] rounded-[14px] text-[15px] font-medium active:scale-[0.98] transition-transform"
          >
            Рассчитать
          </button>

          {result && (
            <div className="mt-4">
              {/* Тот же стиль, что блок КБЖУ в рецепте */}
              <div className="bg-[#F6F4EF] rounded-2xl p-4">
                <div className="flex items-baseline justify-between mb-3">
                  <span className="text-sm text-text-secondary">Калорийность</span>
                  <span className="text-[26px] leading-none font-bold text-text-primary tabular-nums">
                    {result.calories}{' '}
                    <span className="text-base font-medium text-text-secondary">ккал</span>
                  </span>
                </div>

                {result.protein + result.fat + result.carbs > 0 && (
                  <div className="flex h-2.5 rounded-full overflow-hidden mb-3">
                    <div
                      className="bg-primary"
                      style={{
                        width: `${(result.protein / (result.protein + result.fat + result.carbs)) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-[#D9B46A]"
                      style={{
                        width: `${(result.fat / (result.protein + result.fat + result.carbs)) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-[#C4936F]"
                      style={{
                        width: `${(result.carbs / (result.protein + result.fat + result.carbs)) * 100}%`,
                      }}
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5 text-xs text-text-secondary mb-0.5">
                      <span className="w-2 h-2 rounded-full bg-primary" />
                      Белки
                    </div>
                    <div className="text-[15px] font-semibold text-text-primary tabular-nums">
                      {result.protein} г
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5 text-xs text-text-secondary mb-0.5">
                      <span className="w-2 h-2 rounded-full bg-[#D9B46A]" />
                      Жиры
                    </div>
                    <div className="text-[15px] font-semibold text-text-primary tabular-nums">
                      {result.fat} г
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5 text-xs text-text-secondary mb-0.5">
                      <span className="w-2 h-2 rounded-full bg-[#C4936F]" />
                      Углеводы
                    </div>
                    <div className="text-[15px] font-semibold text-text-primary tabular-nums">
                      {result.carbs} г
                    </div>
                  </div>
                </div>
              </div>

              {/* Норма воды */}
              {/* Вода — отдельной заметной плашкой: её норму ищут так же часто, как калории */}
              {result.water > 0 && (
                <div className="mt-2.5 rounded-2xl bg-[#E4EEF4] px-4 py-3.5 flex items-center gap-3">
                  <span className="w-11 h-11 rounded-full bg-white/70 flex items-center justify-center shrink-0">
                    <Droplets className="w-[22px] h-[22px] text-[#4E7C99]" strokeWidth={1.9} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-[#4A6274]">Вода в день</span>
                    <span className="block text-[12px] text-[#7D97A8]">
                      с учётом активности, без чая и кофе
                    </span>
                  </span>
                  <span className="text-[26px] leading-none font-bold text-[#2F536B] tabular-nums whitespace-nowrap">
                    {result.water.toLocaleString('ru-RU')}{' '}
                    <span className="text-base font-medium text-[#5E8097]">л</span>
                  </span>
                </div>
              )}

              <div className="mt-2.5 rounded-2xl bg-[#F6F4EF] px-4 py-3 flex items-baseline justify-between">
                <span className="text-sm text-text-secondary">Базовый обмен</span>
                <span className="text-[15px] font-semibold text-text-primary tabular-nums">
                  {result.bmr} ккал
                </span>
              </div>

              <div className="mt-3 flex gap-2 text-[12.5px] leading-snug text-text-secondary">
                <Info className="w-4 h-4 mt-[1px] shrink-0 text-[#B9B6AC]" />
                <p>
                  Это ориентир, а не назначение: считаем по формуле Миффлина–Сан Жеора. Точную норму
                  под вашу цель подберёт Елена.
                </p>
              </div>
            </div>
          )}
        </form>
      )}
    </Card>
  )
}
