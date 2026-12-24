import { Fragment } from "react";
import { NavLink } from "react-router-dom";
import { Home, Dumbbell, UtensilsCrossed, User, Flame } from "lucide-react";
import clsx from "clsx";
import { useQuery } from "@tanstack/react-query";
import { getTelegramUser } from "@/lib/telegram";
import { clientsApi } from "@/lib/api";
import { isNewYearMood } from "@/lib/newYear";
import { SnowCapRound } from "./SnowCap";

const navItems = [
  { path: "/", icon: Home, label: "Главная" },
  { path: "/workouts", icon: Dumbbell, label: "Тренировки" },
  { path: "/recipes", icon: UtensilsCrossed, label: "Рецепты" },
  { path: "/profile", icon: User, label: "Профиль" },
];

export const BottomNav = () => {
  // Личные клиентки Елены видят в центре «Кабинет»: абонемент, календарь, замеры и фото.
  const { data: clientMe } = useQuery({
    queryKey: ["client-me"],
    queryFn: () => clientsApi.getMe(),
    staleTime: 5 * 60 * 1000,
  });
  const isClient = !!clientMe?.data?.isClient;
  // Кабинет — у всех личных клиенток: в нём и абонемент, и замеры с фото
  const showCabinet = !!isClient;
  // Кнопка «Курс» — тестовая, только у владельца (Николай). У Елены её нет.
  const isOwner = getTelegramUser()?.id === 89761488;
  const showCourse = !showCabinet && (isOwner || import.meta.env.DEV);
  const center = showCabinet
    ? { to: "/cabinet", label: "Мой кабинет" }
    : showCourse
      ? { to: "/course", label: "Курс" }
      : null;
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[480px] bg-white/95 backdrop-blur border-t border-gray-100 z-50"
      style={{ paddingBottom: "var(--app-safe-bottom)" }}
    >
      {/* новогодний сугроб: снег понемногу «наметает» на верхний край меню */}
      {isNewYearMood() && (
        <svg
          className="ny-drift pointer-events-none absolute left-0 bottom-full w-full"
          viewBox="0 0 360 18"
          height="14"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path
            d="M0 18v-8c10-3 22-4 34-2 12-4 32-5 48-1 14 2 26 3 40 1 14-4 28-3 40 1 10 2 28 2 38 0 14-4 36-5 52-2 14 3 28 3 40 1 14-4 34-4 48-1 8 1 16 2 20 3v8Z"
            fill="#fdfeff"
          />
        </svg>
      )}
      <div className="flex justify-around items-center h-16">
        {navItems.map(({ path, icon: Icon, label }, idx) => (
          <Fragment key={path}>
            {/* Курс — круглая кнопка по центру. Пока тест: видит только владелец */}
            {idx === 2 && center && (
              <NavLink
                to={center.to}
                className="flex flex-col items-center justify-end flex-1 h-full pb-[7px]"
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={clsx(
                        "relative box-content flex items-center justify-center w-[52px] h-[52px] -mt-[26px] mb-0 rounded-full text-white border-2 border-white shadow-[0_6px_14px_rgba(60,70,40,0.28)] transition-colors",
                        isActive ? "bg-primary-dark" : "bg-primary",
                      )}
                    >
                      {isNewYearMood() && <SnowCapRound />}
                      <Flame className="w-6 h-6" strokeWidth={1.8} />
                    </span>
                    <span
                      className={clsx(
                        "text-[11px] whitespace-nowrap",
                        isActive
                          ? "font-semibold text-primary-dark"
                          : "text-text-secondary",
                      )}
                    >
                      {center.label}
                    </span>
                  </>
                )}
              </NavLink>
            )}
            <NavLink
              to={path}
              className={({ isActive }) =>
                clsx(
                  "flex flex-col items-center justify-center flex-1 h-full transition-colors",
                  isActive ? "text-primary-dark" : "text-text-secondary",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {/* Активный таб — иконка в мягкой «пилюле» */}
                  <span
                    className={clsx(
                      "flex items-center justify-center w-14 h-8 rounded-full mb-0.5 transition-colors",
                      isActive && "bg-primary/15",
                    )}
                  >
                    <Icon
                      className="w-[22px] h-[22px]"
                      strokeWidth={isActive ? 2 : 1.6}
                    />
                  </span>
                  <span
                    className={clsx("text-[11px]", isActive && "font-semibold")}
                  >
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          </Fragment>
        ))}
      </div>
    </nav>
  );
};
