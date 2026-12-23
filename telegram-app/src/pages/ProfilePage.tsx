import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { useTelegram } from '@/providers/TelegramProvider'
import { getTelegramUser } from '@/lib/telegram'
import { usersApi, giftsApi } from '@/lib/api'
import { hasNativeBack } from '@/components/HeaderBack'
import { tg } from '@/lib/telegram'
import { CalorieCalculator } from '@/components/CalorieCalculator'
import { User, ShoppingBag, Receipt, ChevronRight, Calculator, ArrowLeft, Gift } from 'lucide-react'
import type { ReactNode } from 'react'

// Строка-переход на отдельный экран профиля
const Row = ({
  icon,
  title,
  subtitle,
  count,
  onClick,
}: {
  icon: ReactNode
  title: string
  subtitle: string
  count?: number
  onClick: () => void
}) => (
  <button onClick={onClick} className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-[#F6F4EF]">
    <span className="text-[#5A6447] shrink-0">{icon}</span>
    <span className="flex-1 min-w-0">
      <span className="block text-[15px] font-semibold text-text-primary">{title}</span>
      <span className="block text-[13px] text-text-secondary truncate">{subtitle}</span>
    </span>
    {typeof count === 'number' && count > 0 && (
      <span className="min-w-[24px] h-6 px-2 rounded-full bg-[#EEF1E6] text-[#5A6447] text-[12.5px] font-semibold flex items-center justify-center">
        {count}
      </span>
    )}
    <ChevronRight className="w-[18px] h-[18px] text-[#B9B6AC] shrink-0" />
  </button>
)

const SUB_TITLES: Record<string, string> = {
  calculator: 'Калькулятор КБЖУ',
  library: 'Мои покупки',
  purchases: 'История покупок',
}

export const ProfilePage = () => {
  // Разделы профиля — отдельные адреса (/profile/purchases и т.д.), чтобы работали «Назад» и свайп
  const { section: sub } = useParams()
  const { user } = useTelegram()
  // Имя и фото берём из Telegram (first_name / photo_url), а если их там нет —
  // из нашего профиля на сервере (firstName / photoUrl)
  const tgUser: any = getTelegramUser()
  const firstName = tgUser?.first_name || user?.firstName || user?.first_name || ''
  const lastName = tgUser?.last_name || user?.lastName || user?.last_name || ''
  const username = tgUser?.username || user?.username || ''
  const photoUrl = tgUser?.photo_url || user?.photoUrl || user?.photo_url || ''
  const [photoFailed, setPhotoFailed] = useState(false)
  const navigate = useNavigate()
  const open = (key: string) => {
    navigate(`/profile/${key}`)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const bb = (tg as any)?.BackButton
    if (!bb || !sub) return
    const handler = () => navigate(-1)
    bb.onClick(handler)
    bb.show()
    return () => {
      bb.hide()
      bb.offClick(handler)
    }
  }, [sub, navigate])

  const { data: profileData } = useQuery({
    queryKey: ['profile'],
    queryFn: () => usersApi.getProfile(),
  })

  const { data: accessData } = useQuery({
    queryKey: ['access'],
    queryFn: () => usersApi.getAccess(),
  })

  const { data: transactionsData } = useQuery({
    queryKey: ['transactions'],
    queryFn: () => usersApi.getTransactions(),
  })

  // Подарки: строка видна тем, кто может дарить (пока на проверке) или уже дарил
  const { data: giftsData } = useQuery({
    queryKey: ['my-gifts'],
    queryFn: () => giftsApi.my(),
  })
  const myGifts = giftsData?.data?.gifts || []
  const showGifts = !!giftsData?.data?.canBuy || myGifts.length > 0

  const profile = profileData?.data
  const access = accessData?.data
  const transactions = transactionsData?.data || []

  return (
    <div className="p-4 space-y-3">
      {sub && (
        <>
          {!hasNativeBack() && (
            <button
              onClick={() => navigate('/profile')}
              className="flex items-center gap-1 text-sm text-text-secondary"
            >
              <ArrowLeft className="w-4 h-4" />
              Профиль
            </button>
          )}
          <h1 className="text-[21px] font-semibold text-text-primary">{SUB_TITLES[sub] || 'Профиль'}</h1>
        </>
      )}

      {sub === 'calculator' && <CalorieCalculator bare />}

      {sub === 'library' &&
        (
          [
            ['Тренировки', access?.workouts || [], 'workouts'],
            ['Рецепты', access?.recipes || [], 'recipes'],
          ] as const
        ).map(([title, items, base]) => (
          <div key={base} className="bg-white rounded-[20px] shadow-card px-4 pt-3.5 pb-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#A8A69D] mb-1">
              {title}
            </p>
            {items.length > 0 ? (
              <div className="divide-y divide-[#EFECE4]">
                {items.map((it: any) => (
                  <button
                    key={it.id}
                    onClick={() => navigate(`/${base}/${it.id}`)}
                    className="w-full flex items-center gap-3 py-2.5 text-left active:opacity-60"
                  >
                    {it.coverImage ? (
                      <img src={it.coverImage} alt="" className="w-12 h-12 rounded-xl object-cover bg-[#F3F1EB]" />
                    ) : (
                      <span className="w-12 h-12 rounded-xl bg-[#F3F1EB]" />
                    )}
                    <span className="flex-1 min-w-0 text-[15px] text-text-primary">{it.title}</span>
                    <ChevronRight className="w-[18px] h-[18px] text-[#B9B6AC] shrink-0" />
                  </button>
                ))}
              </div>
            ) : (
              <button
                onClick={() => navigate(`/${base}`)}
                className="w-full flex items-center justify-between gap-3 py-2.5 text-left"
              >
                <span className="text-[14px] text-text-secondary">Пока пусто</span>
                <span className="text-[13.5px] font-medium text-[#5A6447] whitespace-nowrap">
                  Посмотреть сборники
                </span>
              </button>
            )}
          </div>
        ))}

      {sub === 'purchases' && (
        <div className="bg-white rounded-[20px] shadow-card p-4">
        {transactions.length > 0 ? (
          <div className="space-y-3">
            {transactions.map((transaction: any) => (
              <div key={transaction.id} className="border-b border-[#EFECE4] pb-3 last:border-0 last:pb-0">
                <div className="flex justify-between items-start mb-1">
                  <span className="text-text-primary font-medium">
                    {transaction.itemType === 'WORKOUT_COLLECTION' ? 'Тренировки' : 'Рецепты'}
                  </span>
                  <span className="text-text-primary font-semibold tabular-nums">
                    {transaction.amount.toLocaleString('ru-RU')} сум
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-text-secondary">
                    {new Date(transaction.createdAt).toLocaleDateString('ru-RU')}
                  </span>
                  <span
                    className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                      transaction.status === 'COMPLETED'
                        ? 'bg-[#EEF1E6] text-[#4F7A3A]'
                        : transaction.status === 'PENDING'
                        ? 'bg-[#F7EEDC] text-[#9A6A16]'
                        : 'bg-[#F6E3D8] text-[#B24E38]'
                    }`}
                  >
                    {transaction.status === 'COMPLETED'
                      ? 'Оплачено'
                      : transaction.status === 'PENDING'
                      ? 'В ожидании'
                      : 'Отменено'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-text-secondary text-sm">История покупок пуста</p>
        )}
        </div>
      )}

      {!sub && (
        <>
      {/* Шапка в стиле кабинета: оливковая карточка с именем и покупками */}
      <section
        className="relative overflow-hidden rounded-[20px] text-white p-[18px] shadow-card"
        style={{ background: 'linear-gradient(135deg,#5E6A48 0%,#7F8B66 55%,#A3AD8A 100%)' }}
      >
        <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
        <svg
          viewBox="0 0 120 120"
          aria-hidden
          className="absolute -right-[20px] -top-[16px] h-[135%] w-auto text-white opacity-[0.11] pointer-events-none"
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          strokeLinecap="round"
        >
          <path d="M60 8A52 52 0 1 1 14 36" />
          <path d="M60 26A34 34 0 1 1 26 60" opacity=".8" />
          <path d="M60 44A16 16 0 1 1 46 68" opacity=".6" />
        </svg>
        <div className="relative flex items-center gap-3.5">
          {photoUrl && !photoFailed ? (
            <img
              src={photoUrl}
              alt={firstName}
              onError={() => setPhotoFailed(true)}
              className="w-[60px] h-[60px] rounded-full object-cover bg-white/20 ring-2 ring-white/70"
            />
          ) : (
            <div className="w-[60px] h-[60px] rounded-full bg-white/20 ring-2 ring-white/70 flex items-center justify-center">
              <User className="w-7 h-7 text-white" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-[22px] leading-tight font-bold truncate">
              {`${firstName} ${lastName}`.trim() || 'Пользователь'}
            </h2>
            {profile?.phoneNumber && (
              <p className="text-white/85 text-[13.5px]">{profile.phoneNumber}</p>
            )}
            {username && <p className="text-white/85 text-[13.5px] truncate">@{username}</p>}
          </div>
        </div>
      </section>


      <div className="bg-white rounded-[20px] shadow-card divide-y divide-[#EFECE4] overflow-hidden">
        <Row
          icon={<Calculator className="w-[20px] h-[20px]" strokeWidth={1.9} />}
          title="Калькулятор КБЖУ"
          subtitle="Дневная норма калорий и воды"
          onClick={() => open('calculator')}
        />
        <Row
          icon={<ShoppingBag className="w-[20px] h-[20px]" strokeWidth={1.9} />}
          title="Мои покупки"
          subtitle="Купленные тренировки и рецепты"
          count={(access?.workouts?.length || 0) + (access?.recipes?.length || 0)}
          onClick={() => open('library')}
        />
        <Row
          icon={<Receipt className="w-[20px] h-[20px]" strokeWidth={1.9} />}
          title="История покупок"
          subtitle="Платежи и их статусы"
          count={transactions.length}
          onClick={() => open('purchases')}
        />
        {showGifts && (
          <Row
            icon={<Gift className="w-[20px] h-[20px]" strokeWidth={1.9} />}
            title="Подарки"
            subtitle="Подарить сборник близкому человеку"
            count={myGifts.length}
            onClick={() => {
              navigate('/gifts')
              window.scrollTo(0, 0)
            }}
          />
        )}
      </div>

      <button
        onClick={() => {
          const url = 'https://t.me/Ioca_uz'
          const tg = (window as any).Telegram?.WebApp
          if (tg?.openTelegramLink) {
            tg.openTelegramLink(url)
          } else if (tg?.openLink) {
            tg.openLink(url)
          } else {
            window.open(url, '_blank')
          }
        }}
        className="w-full pt-3 pb-1 text-center text-[13.5px] text-text-secondary"
      >
        Что-то не работает?{' '}
        <span className="font-medium text-[#5A6447] underline underline-offset-[3px] decoration-[#C9CFB8]">
          Написать в поддержку
        </span>
      </button>
        </>
      )}
    </div>
  )
}
