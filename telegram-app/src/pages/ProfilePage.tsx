import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useTelegram } from '@/providers/TelegramProvider'
import { getTelegramUser } from '@/lib/telegram'
import { usersApi } from '@/lib/api'
import { pluralize } from '@/utils/plural'
import { Card } from '@/components/Card'
import { CalorieCalculator } from '@/components/CalorieCalculator'
import { User, Dumbbell, UtensilsCrossed, Receipt, MessageCircle, ChevronDown, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

// Единая сворачиваемая секция профиля: иконка в круге, заголовок, подпись
const Section = ({
  icon,
  title,
  subtitle,
  count,
  children,
}: {
  icon: ReactNode
  title: string
  subtitle: string
  count?: number
  children: ReactNode
}) => {
  const [open, setOpen] = useState(false)
  return (
    <Card className="!p-0 !rounded-[20px] overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
      >
        <span className="text-[#5A6447] shrink-0">{icon}</span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-text-primary">{title}</span>
          {!open && <span className="block text-[13px] text-text-secondary">{subtitle}</span>}
        </span>
        {typeof count === 'number' && count > 0 && !open && (
          <span className="min-w-[24px] h-6 px-2 rounded-full bg-[#EEF1E6] text-[#5A6447] text-[12.5px] font-semibold flex items-center justify-center">
            {count}
          </span>
        )}
        {open && <span className="text-[13.5px] font-medium text-[#5A6447]">Скрыть</span>}
        <ChevronDown
          className={`w-[18px] h-[18px] text-text-secondary transition-transform shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      {open && <div className="px-4 pb-4 pt-0.5">{children}</div>}
    </Card>
  )
}

export const ProfilePage = () => {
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

  const profile = profileData?.data
  const access = accessData?.data
  const transactions = transactionsData?.data || []

  return (
    <div className="p-4 space-y-3">
      {/* Шапка в стиле кабинета: оливковая карточка с именем и покупками */}
      <section
        className="relative overflow-hidden rounded-[20px] text-white p-[18px] shadow-card"
        style={{ background: 'linear-gradient(135deg,#5E6A48 0%,#7F8B66 55%,#A3AD8A 100%)' }}
      >
        <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
        <svg
          viewBox="0 0 120 120"
          aria-hidden
          className="absolute -right-[22px] -top-[18px] h-[92%] w-auto text-white opacity-[0.11] pointer-events-none"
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
        <div className="relative flex gap-2 mt-4">
          {(
            [
              ['Тренировки', access?.workouts?.length || 0],
              ['Рецепты', access?.recipes?.length || 0],
            ] as const
          ).map(([label, n]) => (
            <div key={label} className="flex-1 flex items-center gap-2.5 rounded-[13px] bg-white/[0.16] px-3 py-2">
              <span className="text-[22px] leading-none font-bold tabular-nums">{n}</span>
              <span className="text-[12px] leading-tight text-white/90">
                {label}
                <br />
                {pluralize(n, 'сборник', 'сборника', 'сборников')}
              </span>
            </div>
          ))}
        </div>
      </section>

      <CalorieCalculator />

      <Section
        icon={<Dumbbell className="w-[20px] h-[20px]" strokeWidth={1.9} />}
        title="Мои тренировки"
        subtitle="Купленные сборники тренировок"
        count={access?.workouts?.length}
      >
        {access?.workouts?.length > 0 ? (
          <div className="space-y-2">
            {access.workouts.map((workout: any) => (
              <button
                key={workout.id}
                onClick={() => navigate(`/workouts/${workout.id}`)}
                className="w-full flex items-center gap-3 text-left active:opacity-60"
              >
                {workout.coverImage && (
                  <img
                    src={workout.coverImage}
                    alt={workout.title}
                    className="w-12 h-12 rounded-xl object-cover"
                  />
                )}
                <span className="flex-1 text-[15px] text-text-primary">{workout.title}</span>
                <ChevronRight className="w-4 h-4 text-text-secondary shrink-0" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-text-secondary text-sm">У вас пока нет купленных тренировок</p>
        )}
      </Section>

      <Section
        icon={<UtensilsCrossed className="w-[20px] h-[20px]" strokeWidth={1.9} />}
        title="Мои рецепты"
        subtitle="Купленные сборники рецептов"
        count={access?.recipes?.length}
      >
        {access?.recipes?.length > 0 ? (
          <div className="space-y-2">
            {access.recipes.map((recipe: any) => (
              <button
                key={recipe.id}
                onClick={() => navigate(`/recipes/${recipe.id}`)}
                className="w-full flex items-center gap-3 text-left active:opacity-60"
              >
                {recipe.coverImage && (
                  <img
                    src={recipe.coverImage}
                    alt={recipe.title}
                    className="w-12 h-12 rounded-xl object-cover"
                  />
                )}
                <span className="flex-1 text-[15px] text-text-primary">{recipe.title}</span>
                <ChevronRight className="w-4 h-4 text-text-secondary shrink-0" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-text-secondary text-sm">У вас пока нет купленных рецептов</p>
        )}
      </Section>

      <Section
        icon={<Receipt className="w-[20px] h-[20px]" strokeWidth={1.9} />}
        title="История покупок"
        subtitle="Платежи и их статусы"
        count={transactions.length}
      >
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
      </Section>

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
        className="w-full flex items-center gap-3 bg-white rounded-[20px] shadow-card px-4 py-3.5 text-left active:scale-[0.99] transition-transform"
      >
        <MessageCircle className="w-[20px] h-[20px] text-[#5A6447] shrink-0" strokeWidth={1.9} />
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-text-primary">Техподдержка</span>
          <span className="block text-[13px] text-text-secondary">
            Если что-то не открывается или не прошла оплата
          </span>
        </span>
        <ChevronRight className="w-[18px] h-[18px] text-[#B9B6AC] shrink-0" />
      </button>
    </div>
  )
}
