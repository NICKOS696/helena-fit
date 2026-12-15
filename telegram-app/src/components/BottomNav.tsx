import { Fragment } from "react";
import { NavLink } from "react-router-dom";
import { Home, Dumbbell, UtensilsCrossed, User, Flame } from "lucide-react";
import clsx from "clsx";
import { isPreviewUser } from "@/lib/preview";

const navItems = [
  { path: "/", icon: Home, label: "Главная" },
  { path: "/workouts", icon: Dumbbell, label: "Тренировки" },
  { path: "/recipes", icon: UtensilsCrossed, label: "Рецепты" },
  { path: "/profile", icon: User, label: "Профиль" },
];

export const BottomNav = () => {
  const showCourse = isPreviewUser() || import.meta.env.DEV;
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[480px] bg-white/95 backdrop-blur border-t border-gray-100 z-50"
      style={{ paddingBottom: "var(--app-safe-bottom)" }}
    >
      <div className="flex justify-around items-center h-16">
        {navItems.map(({ path, icon: Icon, label }, idx) => (
          <Fragment key={path}>
            {/* Курс — круглая кнопка по центру. Пока тест: видит только владелец */}
            {idx === 2 && showCourse && (
              <NavLink
                to="/course"
                className="flex flex-col items-center justify-end flex-1 h-full pb-[7px]"
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={clsx(
                        "flex items-center justify-center w-[52px] h-[52px] -mt-6 mb-0.5 rounded-full text-white shadow-lg ring-4 ring-white transition-colors",
                        isActive ? "bg-primary-dark" : "bg-primary",
                      )}
                    >
                      <Flame className="w-6 h-6" strokeWidth={1.8} />
                    </span>
                    <span
                      className={clsx(
                        "text-[11px]",
                        isActive
                          ? "font-semibold text-primary-dark"
                          : "text-text-secondary",
                      )}
                    >
                      Мой план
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
