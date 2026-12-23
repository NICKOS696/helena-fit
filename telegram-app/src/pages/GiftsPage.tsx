import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Gift, Copy, Check, Send, X, ChevronRight } from 'lucide-react'
import { giftsApi, recipesApi, workoutsApi } from '@/lib/api'
import { tg, haptic } from '@/lib/telegram'
import { hasNativeBack } from '@/components/HeaderBack'
import { useTelegramBackButton } from '@/hooks/useTelegramBackButton'
import { PaymentMethodSheet } from '@/components/PaymentMethodSheet'
import { optUrl } from '@/utils/thumb'

const CARD = 'bg-white rounded-[20px] shadow-card'

// Поздравление, которое уходит другу вместе со ссылкой
const greeting = (title: string, type?: string) =>
  type === 'WORKOUT'
    ? `🎁 Это тебе! Дарю «${title}» от Helena Fit — тренировки, которые легко встроить в свой день. Открывай по ссылке 💚`
    : `🎁 Это тебе! Дарю «${title}» от Helena Fit — вкусно, просто и без лишних калорий. Открывай по ссылке 💚`

const day = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : ''

const openTg = (url: string) => {
  const w = tg as any
  if (w?.openTelegramLink) w.openTelegramLink(url)
  else window.open(url, '_blank')
}

type GiftItem = {
  id: string
  link: string
  status: 'available' | 'redeemed' | 'revoked'
  title: string
  type?: 'WORKOUT' | 'RECIPE'
  createdAt: string
  redeemedAt?: string | null
  redeemedByName?: string
}

const GiftCard = ({ g }: { g: GiftItem }) => {
  const [copied, setCopied] = useState(false)
  const send = () => {
    haptic.impact('medium')
    openTg(
      `https://t.me/share/url?url=${encodeURIComponent(g.link)}&text=${encodeURIComponent(greeting(g.title, g.type))}`,
    )
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${greeting(g.title, g.type)}\n${g.link}`)
      haptic.notify('success')
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* no-op */
    }
  }
  return (
    <div className={`${CARD} p-4`}>
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-full bg-[#EEF1E6] text-[#5A6447] flex items-center justify-center shrink-0">
          <Gift className="w-5 h-5" strokeWidth={1.9} />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold text-text-primary leading-snug">{g.title}</p>
          <p className="text-[13px] text-text-secondary mt-0.5">
            {g.status === 'available' && `Куплен ${day(g.createdAt)} · ждёт получателя`}
            {g.status === 'redeemed' &&
              `Открыт ${day(g.redeemedAt)}${g.redeemedByName ? ` · ${g.redeemedByName}` : ''}`}
            {g.status === 'revoked' && 'Отменён'}
          </p>
        </div>
      </div>
      {g.status === 'available' && (
        <div className="flex gap-2 mt-3.5">
          <button
            onClick={send}
            className="flex-1 flex items-center justify-center gap-2 bg-primary text-white py-2.5 rounded-xl text-[14px] font-medium active:scale-[0.98] transition-transform"
          >
            <Send className="w-4 h-4" />
            Отправить подарок
          </button>
          <button
            onClick={copy}
            aria-label="Скопировать поздравление и ссылку"
            className="w-11 flex items-center justify-center rounded-xl border border-[#E4E0D6] text-[#5A6447] active:scale-[0.98] transition-transform"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      )}
    </div>
  )
}

// Выбор сборника для подарка
const Picker = ({
  onPick,
  onClose,
}: {
  onPick: (c: any, type: 'WORKOUT' | 'RECIPE') => void
  onClose: () => void
}) => {
  const { data: rec } = useQuery({ queryKey: ['recipe-collections'], queryFn: () => recipesApi.getCollections() })
  const { data: wrk } = useQuery({ queryKey: ['workout-collections'], queryFn: () => workoutsApi.getCollections() })
  const usable = (list: any[]) =>
    (list || []).filter((c) => !c.isInDevelopment && c.finalPrice > 0)
  const groups = [
    ['Рецепты', usable(rec?.data), 'RECIPE'],
    ['Тренировки', usable(wrk?.data), 'WORKOUT'],
  ] as const
  return (
    <div data-no-swipe-back className="fixed inset-0 z-[60] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        className="relative w-full max-w-md bg-white rounded-t-2xl p-5 animate-fadein max-h-[80vh] overflow-y-auto"
        style={{ paddingBottom: 'calc(1.25rem + var(--app-safe-bottom))' }}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-bold text-text-primary">Что подарить</h3>
          <button onClick={onClose} aria-label="Закрыть">
            <X className="w-6 h-6 text-text-secondary" />
          </button>
        </div>
        {groups.map(([label, items, type]) =>
          items.length ? (
            <div key={type} className="mb-2">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#A8A69D] mb-1">
                {label}
              </p>
              <div className="divide-y divide-[#EFECE4]">
                {items.map((c: any) => (
                  <button
                    key={c.id}
                    onClick={() => onPick(c, type)}
                    className="w-full flex items-center gap-3 py-3 text-left active:bg-[#F6F4EF]"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-medium text-text-primary truncate">
                        {c.title}
                      </span>
                      <span className="block text-[13px] text-text-secondary">
                        {Number(c.finalPrice).toLocaleString('ru-RU')} сум
                      </span>
                    </span>
                    <ChevronRight className="w-[18px] h-[18px] text-[#B9B6AC] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : null,
        )}
      </div>
    </div>
  )
}

/** «Мои подарки»: купленные для других сборники, их ссылки и статусы. */
export const GiftsPage = () => {
  useTelegramBackButton()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const waiting = params.get('wait') === '1'
  const since = useRef(Date.now() - 60_000)
  const [picking, setPicking] = useState(false)
  const [pay, setPay] = useState<{ c: any; type: 'WORKOUT' | 'RECIPE' } | null>(null)

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['my-gifts'],
    queryFn: () => giftsApi.my(),
    // Пока ждём подтверждение оплаты — перечитываем каждые 3 секунды
    refetchInterval: waiting ? 3000 : false,
  })
  const gifts: GiftItem[] = data?.data?.gifts || []
  const canBuy = !!data?.data?.canBuy

  // Оплата прошла — подарок появился: перестаём ждать
  const fresh = gifts.some((g) => new Date(g.createdAt).getTime() > since.current)
  useEffect(() => {
    if (waiting && fresh) {
      haptic.notify('success')
      setParams({}, { replace: true })
    }
  }, [waiting, fresh, setParams])
  // Не ждём бесконечно: через 5 минут снимаем ожидание
  useEffect(() => {
    if (!waiting) return
    const t = setTimeout(() => setParams({}, { replace: true }), 5 * 60_000)
    return () => clearTimeout(t)
  }, [waiting, setParams])

  return (
    <div className="p-4 space-y-3">
      {!hasNativeBack() && (
        <button onClick={() => navigate('/profile')} className="text-sm text-text-secondary">
          ‹ Профиль
        </button>
      )}
      <h1 className="text-[21px] font-semibold text-text-primary">Подарки</h1>

      {waiting && (
        <div className={`${CARD} p-4 flex items-center gap-3`}>
          <span className="w-5 h-5 rounded-full border-2 border-primary/30 border-t-primary animate-spin shrink-0" />
          <p className="text-[14px] text-text-secondary">
            Ждём подтверждение оплаты. Как только Payme её проведёт, здесь появится ссылка на подарок.
          </p>
        </div>
      )}

      {isError ? (
        <div className={`${CARD} p-4 text-[14px] text-[#B24E38]`}>
          Не получилось загрузить подарки.{' '}
          <button onClick={() => refetch()} className="underline">
            Повторить
          </button>
        </div>
      ) : isPending ? (
        <p className="text-[14px] text-text-secondary px-1">Загружаю…</p>
      ) : gifts.length ? (
        gifts.map((g) => <GiftCard key={g.id} g={g} />)
      ) : (
        !waiting && (
          <div className={`${CARD} p-5 text-center`}>
            <Gift className="w-9 h-9 mx-auto text-[#B9B6AC]" strokeWidth={1.6} />
            <p className="text-[15px] font-semibold text-text-primary mt-2">Подарков пока нет</p>
            <p className="text-[13px] text-text-secondary mt-1">
              Сборник можно купить для подруги или близкого человека — он откроется у того, кому вы отправите ссылку.
            </p>
          </div>
        )
      )}

      {canBuy && (
        <button
          onClick={() => setPicking(true)}
          className="w-full flex items-center justify-center gap-2 bg-primary text-white py-3 rounded-xl font-medium active:scale-[0.98] transition-transform"
        >
          <Gift className="w-[18px] h-[18px]" />
          Подарить сборник
        </button>
      )}

      {picking && (
        <Picker
          onClose={() => setPicking(false)}
          onPick={(c, type) => {
            setPicking(false)
            setPay({ c, type })
          }}
        />
      )}

      <PaymentMethodSheet
        open={!!pay}
        onClose={() => setPay(null)}
        finalPriceSum={pay?.c?.finalPrice || 0}
        collectionTitle={pay?.c?.title || ''}
        isPaymeLoading={false}
        onPayme={() => undefined}
        collectionId={pay?.c?.id}
        collectionType={pay?.type}
        startInGift
      />
    </div>
  )
}

/** Экран по подарочной ссылке: «Вам подарок» и кнопка «Открыть». */
export const GiftOpenPage = () => {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const { data, isPending, isError, error: loadError, refetch } = useQuery({
    queryKey: ['gift', code],
    queryFn: () => giftsApi.preview(code),
    retry: false,
  })
  const g = data?.data
  const notFound = (loadError as any)?.response?.status === 404

  const toCollection = () =>
    navigate(`/${g.type === 'WORKOUT' ? 'workouts' : 'recipes'}/${g.collectionId}`, { replace: true })

  const redeem = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await giftsApi.redeem(code)
      haptic.notify('success')
      // Доступ появился — обновляем всё, что о нём знает приложение
      await qc.invalidateQueries()
      toCollection()
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Не получилось открыть подарок. Попробуйте ещё раз.')
      refetch()
    } finally {
      setBusy(false)
    }
  }

  const home = (
    <button onClick={() => navigate('/', { replace: true })} className="w-full text-sm text-text-secondary py-3">
      На главную
    </button>
  )

  if (isPending) {
    return (
      <div className="p-4">
        <p className="text-[14px] text-text-secondary px-1">Открываю подарок…</p>
      </div>
    )
  }
  if (isError || !g) {
    return (
      <div className="p-4 space-y-3">
        <div className={`${CARD} p-5 text-center`}>
          <p className="text-[15px] font-semibold text-text-primary">
            {notFound ? 'Подарок не найден' : 'Не получилось загрузить подарок'}
          </p>
          <p className="text-[13px] text-text-secondary mt-1">
            {notFound ? 'Проверьте ссылку — возможно, она скопирована не целиком.' : 'Проверьте интернет и попробуйте ещё раз.'}
          </p>
          {!notFound && (
            <button onClick={() => refetch()} className="mt-3 text-[14px] text-primary font-medium">
              Повторить
            </button>
          )}
        </div>
        {home}
      </div>
    )
  }

  const available = g.status === 'available' && !g.alreadyHave
  const headline = available
    ? 'Вам подарок'
    : g.mine
    ? 'Подарок уже у вас'
    : g.alreadyHave
    ? 'У вас уже есть этот сборник'
    : g.status === 'revoked'
    ? 'Подарок отменён'
    : 'Этот подарок уже открыли'
  const note = available
    ? g.own
      ? 'Это подарок, который купили вы. Если откроете его сами, он достанется вам.'
      : g.fromName
      ? `${g.fromName} дарит вам сборник от Helena Fit`
      : 'Вам дарят сборник от Helena Fit'
    : g.mine
    ? 'Он открыт и ждёт вас.'
    : g.alreadyHave && g.status === 'available'
    ? 'Подарок не использован — его можно передать другому человеку.'
    : g.status === 'revoked'
    ? 'Эта ссылка больше не работает.'
    : 'Ссылка одноразовая, и ею уже воспользовались.'

  return (
    <div className="p-4 space-y-3">
      <section
        className="relative overflow-hidden rounded-[20px] text-white p-5 shadow-card text-center"
        style={{ background: 'linear-gradient(135deg,#5E6A48 0%,#7F8B66 55%,#A3AD8A 100%)' }}
      >
        <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
        <span className="relative w-14 h-14 mx-auto rounded-full bg-white/20 flex items-center justify-center">
          <Gift className="w-7 h-7" strokeWidth={1.8} />
        </span>
        <h1 className="relative text-[22px] font-semibold mt-3">{headline}</h1>
        <p className="relative text-[14px] text-white/85 mt-1">{note}</p>
      </section>

      <div className={`${CARD} overflow-hidden`}>
        {g.coverImage && (
          <img src={optUrl(g.coverImage)} alt="" className="w-full h-40 object-cover" />
        )}
        <div className="p-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#A8A69D]">
            {g.type === 'WORKOUT' ? 'Тренировки' : 'Рецепты'}
          </p>
          <p className="text-[17px] font-semibold text-text-primary mt-0.5">{g.title}</p>
        </div>
      </div>

      {error && <p className="text-[14px] text-[#B24E38] px-1">{error}</p>}

      {available ? (
        <button
          onClick={redeem}
          disabled={busy}
          className="w-full bg-primary text-white py-3.5 rounded-xl font-medium active:scale-[0.98] transition-transform disabled:opacity-60"
        >
          {busy ? 'Открываю…' : 'Открыть подарок'}
        </button>
      ) : (
        (g.mine || g.alreadyHave) && (
          <button
            onClick={toCollection}
            className="w-full bg-primary text-white py-3.5 rounded-xl font-medium active:scale-[0.98] transition-transform"
          >
            Перейти к сборнику
          </button>
        )
      )}
      {home}
    </div>
  )
}
