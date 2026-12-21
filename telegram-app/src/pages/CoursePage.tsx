import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import {
  Dumbbell,
  UtensilsCrossed,
  Droplet,
  Ruler,
  Check,
  ChevronRight,
  ChevronDown,
  Footprints,
  Moon,
  Play,
  MessageCircle,
  ShoppingBag,
  FlaskConical,
  Maximize2,
  X,
  Camera,
  Sparkles,
} from "lucide-react";
import { recipesApi } from "@/lib/api";
import { haptic } from "@/lib/telegram";
import { isPreviewUser } from "@/lib/preview";
import { useTelegramBackButton } from "@/hooks/useTelegramBackButton";
import { Card } from "@/components/Card";
import { ZoomPane } from "@/components/ZoomPane";
import { HeaderBack } from "@/components/HeaderBack";
import { thumbUrl, thumbFallback } from "@/utils/thumb";
import { getShoppingList, toggleShoppingList } from "@/lib/shoppingList";

/**
 * ТЕСТОВЫЙ кабинет курса «21 день» — виден только владельцу (PREVIEW_IDS).
 * Всё хранится в телефоне (localStorage), сервер и база не используются:
 * оплаты, рассылок и реальных участников здесь нет. Меню собирается из
 * настоящих рецептов сборников, тренировки пока заглушки.
 */

const TOTAL_DAYS = 21;
const STORE_KEY = "course_preview_v1";
const PRICE = "390 000 сум";
const KIND_COLOR: Record<Kind, string> = {
  workout: "#8A9474",
  stretch: "#BDA575",
  walk: "#86A8A1",
  rest: "#A9A3B8",
};
// Заглушка вместо фото участницы: нейтральный фон и силуэт
const PhotoStub = () => (
  <div
    className="w-full h-full flex items-end justify-center"
    style={{ background: "linear-gradient(180deg, #E9E6DE 0%, #D8D3C7 100%)" }}
  >
    <svg viewBox="0 0 60 100" className="h-[88%]" aria-hidden="true">
      <g fill="#B9B3A4">
        <circle cx="30" cy="12" r="8" />
        <path d="M20 24h20c4 0 6 3 6 7l-2 24c0 2-3 2-3 0l-1-17h-1l1 24-2 36c0 3-6 3-6 0l-2-30-2 30c0 3-6 3-6 0l-2-36 1-24h-1l-1 17c0 2-3 2-3 0l-2-24c0-4 2-7 6-7z" />
      </g>
    </svg>
  </div>
);
const HERO_BG =
  "linear-gradient(135deg, #5E6A48 0%, #7F8B66 55%, #A3AD8A 100%)";

type Kind = "workout" | "stretch" | "walk" | "rest";
const WEEK: { kind: Kind; title: string; sub: string }[] = [
  { kind: "workout", title: "Ноги и ягодицы", sub: "20 мин · видео" },
  { kind: "stretch", title: "Растяжка", sub: "12 мин · видео" },
  { kind: "workout", title: "Верх и пресс", sub: "18 мин · видео" },
  { kind: "walk", title: "Прогулка", sub: "40 минут в бодром темпе" },
  { kind: "workout", title: "Всё тело", sub: "22 мин · видео" },
  { kind: "stretch", title: "Растяжка", sub: "12 мин · видео" },
  { kind: "rest", title: "День отдыха", sub: "Сон от 8 часов" },
];
const WEEK_THEME = ["Втягиваемся", "Прибавляем", "Закрепляем"];
const EXERCISES: Record<string, string[]> = {
  "Ноги и ягодицы": [
    "Приседания — 3×15",
    "Выпады назад — 3×12",
    "Ягодичный мост — 3×20",
    "Отведение ноги — 3×15",
  ],
  "Верх и пресс": [
    "Отжимания с колен — 3×10",
    "Планка — 3×40 сек",
    "Скручивания — 3×20",
    "«Супермен» — 3×15",
  ],
  "Всё тело": [
    "Бёрпи без прыжка — 3×10",
    "Приседания — 3×15",
    "Планка с касанием плеч — 3×20",
    "Ягодичный мост — 3×20",
  ],
  Растяжка: [
    "Шея и плечи — 3 мин",
    "Спина — 3 мин",
    "Бёдра и ягодицы — 4 мин",
    "Дыхание — 2 мин",
  ],
};

// Те же замеры, что сдают личные клиенты в «Моём прогрессе»
type Measure = Record<string, string>;
const M_FIELDS: { key: string; label: string; hint?: string; unit: string }[] = [
  { key: "w", label: "Вес", unit: "кг" },
  { key: "chest", label: "Грудь", unit: "см" },
  { key: "waist", label: "Талия", unit: "см" },
  { key: "belly", label: "Живот", hint: "по самой выпуклой части", unit: "см" },
  { key: "hips", label: "Бёдра", hint: "по самой выпуклой части", unit: "см" },
  { key: "thigh", label: "Нога", hint: "под ягодицами", unit: "см" },
];
const M_REQUIRED = ["w", "waist", "hips"];
const M_ANGLES = ["Спереди", "Сбоку слева", "Сбоку справа", "Сзади"];
type Store = {
  joined: boolean;
  day: number;
  done: Record<string, boolean>;
  measures: Record<string, Measure>;
};
const emptyStore: Store = { joined: false, day: 1, done: {}, measures: {} };
const num = (v: string) => parseFloat(v.replace(",", "."));
const loadStore = (): Store => {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? { ...emptyStore, ...JSON.parse(raw) } : emptyStore;
  } catch {
    return emptyStore;
  }
};

const IconDot = ({ children }: { children: React.ReactNode }) => (
  <span className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
    {children}
  </span>
);

export const CourseDetailPage = () => {
  const navigate = useNavigate();
  useTelegramBackButton();
  const allowed = isPreviewUser() || import.meta.env.DEV;

  const [store, setStore] = useState<Store>(loadStore);
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      /* хранилище недоступно — просто не запоминаем */
    }
  }, [store]);

  const [tab, setTab] = useState<"day" | "path" | "final">("day");
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [showWorkout, setShowWorkout] = useState(false);
  const [note, setNote] = useState("");
  const [showMeasure, setShowMeasure] = useState(false);
  const [angle, setAngle] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [mForm, setMForm] = useState<Measure>({});
  const [showTest, setShowTest] = useState(false);
  const flash = (text: string) => {
    setNote(text);
    setTimeout(() => setNote(""), 2600);
  };

  // Настоящие рецепты из сборников — из них собираем меню на каждый день
  const { data: recipes } = useQuery({
    queryKey: ["course-preview-recipes"],
    enabled: allowed,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const list = (await recipesApi.getCollections()).data || [];
      const full = await Promise.all(
        list.map((c: any) =>
          recipesApi
            .getCollection(c.id)
            .then((r) => r.data)
            .catch(() => null),
        ),
      );
      return full
        .filter(Boolean)
        .flatMap((c: any) =>
          (c.recipes || [])
            .filter((r: any) => !r.locked)
            .map((r: any) => ({ ...r, collectionId: c.id })),
        );
    },
  });

  const menuFor = useMemo(() => {
    const by = (cat: string) =>
      (recipes || []).filter((r: any) => r.category === cat);
    const breakfast = by("BREAKFAST");
    const main = by("MAIN_COURSE");
    const salad = by("SALAD");
    const pick = (arr: any[], i: number) =>
      arr.length ? arr[i % arr.length] : null;
    return (d: number) =>
      [
        { meal: "Завтрак", r: pick(breakfast, d - 1) },
        { meal: "Обед", r: pick(main, (d - 1) * 2) },
        {
          meal: "Ужин",
          r: d % 2 ? pick(salad, d - 1) : pick(main, (d - 1) * 2 + 7),
        },
      ].filter((m) => m.r);
  }, [recipes]);

  if (!allowed) return <Navigate to="/" replace />;

  const day = openDay ?? store.day;
  const plan = WEEK[(day - 1) % 7];
  const weekNo = Math.ceil(day / 7);
  const menu = menuFor(day);
  const kcal = menu.reduce((s, m) => s + (m.r.caloriesPerServing || 0), 0);
  const needsMeasure = day === 1 || day === TOTAL_DAYS;

  const tasksOf = (d: number) => [
    "act",
    "menu",
    "habits",
    ...(d === 1 || d === TOTAL_DAYS ? ["measure"] : []),
  ];
  const isDone = (d: number, t: string) => !!store.done[`${d}-${t}`];
  const dayClosed = (d: number) => tasksOf(d).every((t) => isDone(d, t));
  const closedCount = Array.from(
    { length: TOTAL_DAYS },
    (_, i) => i + 1,
  ).filter(dayClosed).length;
  const toggle = (t: string) => {
    haptic.selection();
    setStore((s) => {
      const key = `${day}-${t}`;
      const done = { ...s.done, [key]: !s.done[key] };
      return { ...s, done };
    });
  };

  const addMenuToList = () => {
    haptic.impact("light");
    const inList = new Set(getShoppingList().map((r) => r.id));
    menu.forEach(({ r }) => {
      if (!inList.has(r.id))
        toggleShoppingList({
          id: r.id,
          collectionId: r.collectionId,
          title: r.title,
          coverImage: r.coverImage,
          ingredients: r.ingredients,
        });
    });
    // сразу открываем сам список — он живёт на странице сборника
    navigate(`/recipes/${menu[0].r.collectionId}?list=1`);
  };

  const header = (
    <div className="sticky top-[var(--app-safe-top)] bg-white border-b border-gray-100 px-4 py-2.5 flex items-center gap-3 z-10">
      <HeaderBack onClick={() => navigate(-1)} />
      <h1 className="text-[17px] font-semibold leading-tight text-text-primary truncate py-1 flex-1">
        21 день после праздников
      </h1>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 bg-amber-50 rounded-full px-2 py-1">
        тест
      </span>
    </div>
  );

  // ---------- Приглашение (ещё не участвует) ----------
  if (!store.joined) {
    return (
      <div className="pb-4">
        {header}
        <div className="px-3 py-4 space-y-3">
          <div
            className="relative rounded-card text-white p-5 overflow-hidden"
            style={{
              background:
                "linear-gradient(135deg, #5E6A48 0%, #7F8B66 55%, #A3AD8A 100%)",
            }}
          >
            <span className="absolute -right-3 -bottom-12 text-[150px] font-bold leading-none text-white/15 select-none">
              21
            </span>
            <span className="absolute -left-10 -top-12 w-40 h-40 rounded-full bg-white/10" />
            <div className="relative">
              <span className="inline-flex items-center gap-1.5 bg-white/95 text-primary-dark rounded-full px-3 py-1 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                Старт 15 января
              </span>
              <h2 className="text-[22px] font-bold leading-tight mt-3">
                21 день после праздников
              </h2>
              <p className="text-sm opacity-95 mt-2 leading-relaxed max-w-[17rem]">
                Тренировка, меню и чек-лист на каждый день. Замеры до и после —
                результат видно в цифрах.
              </p>
            </div>
          </div>
          <Card>
            <h3 className="text-base font-bold text-text-primary mb-3">
              Что внутри
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  i: Dumbbell,
                  n: "9",
                  t: "тренировок и растяжки",
                  s: "15–25 минут, дома",
                  bg: "#EDF0E4",
                  fg: "#5E6A48",
                },
                {
                  i: UtensilsCrossed,
                  n: "21",
                  t: "день готового меню",
                  s: "со списком покупок",
                  bg: "#FBF0D9",
                  fg: "#A9781A",
                },
                {
                  i: Ruler,
                  n: "2",
                  t: "замера и фото",
                  s: "в первый и последний день",
                  bg: "#F6E6DC",
                  fg: "#A8623C",
                },
                {
                  i: MessageCircle,
                  n: "50",
                  t: "участниц в чате",
                  s: "общий чат с Еленой",
                  bg: "#E4EEEC",
                  fg: "#3F7A70",
                },
              ].map(({ i: Icon, n, t, s, bg, fg }) => (
                <div
                  key={t}
                  className="rounded-2xl p-3.5 flex flex-col"
                  style={{ background: bg }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[28px] font-bold leading-none"
                      style={{ color: fg }}
                    >
                      {n}
                    </span>
                    <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center shrink-0">
                      <Icon
                        className="w-[18px] h-[18px]"
                        strokeWidth={1.8}
                        style={{ color: fg }}
                      />
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-text-primary leading-snug mt-2.5">
                    {t}
                  </p>
                  <p className="text-xs text-text-secondary leading-snug mt-0.5">
                    {s}
                  </p>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xl font-bold text-text-primary">{PRICE}</p>
              <p className="text-xs text-text-secondary">цена условная</p>
            </div>
            <button
              onClick={() => {
                haptic.notify("success");
                setStore((s) => ({ ...s, joined: true }));
              }}
              className="w-full mt-3 bg-primary text-white py-3 rounded-xl font-medium active:scale-[0.98] transition-transform"
            >
              Участвовать
            </button>
            <p className="text-xs text-text-secondary mt-2 text-center">
              Тест: оплаты нет, кнопка сразу открывает кабинет
            </p>
          </Card>
        </div>
      </div>
    );
  }

  // ---------- Кабинет ----------
  const mKey = day === 1 ? "before" : "after";
  const saved = store.measures?.[mKey];
  const openMeasure = () => {
    setMForm(saved || {});
    setShowMeasure((v) => !v);
  };
  const mValid = M_REQUIRED.every((k) => num(mForm[k] || "") > 0);
  const saveMeasure = () => {
    haptic.notify("success");
    setStore((s) => ({
      ...s,
      measures: { ...(s.measures || {}), [mKey]: mForm },
      done: { ...s.done, [`${day}-measure`]: true },
    }));
    setShowMeasure(false);
    flash("Замеры сохранены");
  };
  const KIND_ICON = {
    workout: Dumbbell,
    stretch: Sparkles,
    walk: Footprints,
    rest: Moon,
  };
  const tasks = [
    {
      key: "act",
      Icon: KIND_ICON[plan.kind],
      title: plan.title,
      sub:
        plan.kind === "workout"
          ? `Тренировка · ${plan.sub.split(" · ")[0]}`
          : plan.sub.split(" · ")[0],
      bg: "#EDF0E4",
      fg: "#5E6A48",
      open: plan.kind === "workout" || plan.kind === "stretch",
    },
    {
      key: "menu",
      Icon: UtensilsCrossed,
      title: "Меню дня",
      sub: menu.length
        ? `${menu.length} рецепта${kcal ? ` · ${kcal} ккал` : ""}`
        : "рецепты загружаются",
      bg: "#FBF0D9",
      fg: "#A9781A",
      open: false,
    },
    {
      key: "habits",
      Icon: Droplet,
      title: "Вода, шаги, сон",
      sub: "2 л · 8000 шагов · 8 часов",
      bg: "#E4EEEC",
      fg: "#3F7A70",
      open: false,
    },
    ...(needsMeasure
      ? [
          {
            key: "measure",
            Icon: Ruler,
            title: day === 1 ? "Замеры и фото «до»" : "Замеры и фото «после»",
            sub: saved
              ? `вес ${saved.w} кг · талия ${saved.waist} · бёдра ${saved.hips}`
              : day === 1
                ? "только сегодня и в последний день"
                : "сравним с первым днём",
            bg: "#F6E6DC",
            fg: "#A8623C",
            open: false,
          },
        ]
      : []),
  ];
  const mb = store.measures?.before;
  const ma = store.measures?.after;
  const hasResult = !!mb && !!ma;
  const diff = (a: string, b: string) => {
    const d = Math.round((num(a) - num(b)) * 10) / 10;
    return (d > 0 ? "+" : d < 0 ? "−" : "") + String(Math.abs(d)).replace(".", ",");
  };
  const EXAMPLE: { before: Measure; after: Measure } = {
    before: { w: "64,8", chest: "92", waist: "74", belly: "84", hips: "99", thigh: "58" },
    after: { w: "62,4", chest: "90,5", waist: "70", belly: "80", hips: "96", thigh: "56" },
  };
  const cmpA = mb && ma ? mb : EXAMPLE.before;
  const cmpB = mb && ma ? ma : EXAMPLE.after;
  const compareRows = M_FIELDS.filter(
    (f) => num(cmpA[f.key] || "") > 0 && num(cmpB[f.key] || "") > 0,
  ).map((f) => ({
    key: f.key,
    label: f.label,
    unit: f.unit,
    a: cmpA[f.key],
    b: cmpB[f.key],
    d: diff(cmpB[f.key], cmpA[f.key]) || "0",
  }));
  const mainRows = compareRows.filter((r) => M_REQUIRED.includes(r.key));
  const allDays = Array.from({ length: TOTAL_DAYS }, (_, i) => i + 1);
  const missedCount = allDays.filter(
    (d) => d < store.day && !dayClosed(d),
  ).length;
  const workoutsDone = allDays.filter(
    (d) => WEEK[(d - 1) % 7].kind === "workout" && isDone(d, "act"),
  ).length;
  const doneToday = tasks.filter((t) => isDone(day, t.key)).length;

  const tabs: { v: typeof tab; label: string }[] = [
    {
      v: "day",
      label: openDay && openDay !== store.day ? `День ${openDay}` : "Сегодня",
    },
    { v: "path", label: "Мой путь" },
    { v: "final", label: "Итоги" },
  ];

  return (
    <div className="pb-4">
      {header}
      <div className="px-3 py-4 space-y-3">
        {/* Переключатель экранов */}
        <div className="flex gap-1 p-1 bg-white rounded-xl shadow-card">
          {tabs.map((t) => (
            <button
              key={t.v}
              onClick={() => {
                haptic.selection();
                setTab(t.v);
                if (t.v !== "day") setShowWorkout(false);
              }}
              className={clsx(
                "flex-1 py-2 rounded-lg text-[13px] font-medium transition-colors",
                tab === t.v ? "bg-primary text-white" : "text-text-secondary",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "day" && (
          <>
            {/* Шапка дня: номер дня и кольцо «сделано сегодня» */}
            <div
              className="relative rounded-card text-white p-5 overflow-hidden"
              style={{ background: HERO_BG }}
            >
              <span className="absolute -right-2 -bottom-12 text-[150px] font-bold leading-none text-white/15 select-none">
                {day}
              </span>
              <span className="absolute -left-10 -top-12 w-40 h-40 rounded-full bg-white/10" />
              <div className="relative flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 bg-white/95 text-primary-dark rounded-full px-3 py-1 text-xs font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                      Неделя {weekNo} · {WEEK_THEME[weekNo - 1]}
                    </span>
                    {openDay && openDay !== store.day && (
                      <button
                        onClick={() => setOpenDay(null)}
                        className="text-xs bg-white/20 rounded-full px-2.5 py-1"
                      >
                        к сегодня
                      </button>
                    )}
                  </div>
                  <h2 className="text-[26px] font-bold leading-none mt-3">
                    День {day}
                    <span className="text-base font-medium opacity-80">
                      {" "}
                      из {TOTAL_DAYS}
                    </span>
                  </h2>
                  <p className="text-sm opacity-95 mt-1.5">
                    {dayClosed(day) ? "День закрыт — отлично" : plan.title}
                  </p>
                </div>
                <div className="relative w-[68px] h-[68px] shrink-0">
                  <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="3"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke={doneToday ? "#fff" : "transparent"}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={`${(doneToday / tasks.length) * 97.4} 97.4`}
                      className="transition-all duration-300"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                    <span className="text-lg font-bold">
                      {doneToday}/{tasks.length}
                    </span>
                    <span className="text-[9px] opacity-85 mt-0.5">
                      сегодня
                    </span>
                  </div>
                </div>
              </div>
              <div className="relative h-1.5 bg-white/30 rounded-full mt-4 overflow-hidden">
                <div
                  className="h-full bg-white rounded-full transition-all"
                  style={{
                    width: `${Math.round((closedCount / TOTAL_DAYS) * 100)}%`,
                  }}
                />
              </div>
              <p className="relative text-[11px] opacity-85 mt-1.5">
                Закрыто дней: {closedCount} из {TOTAL_DAYS}
              </p>
            </div>

            <Card>
              <h3 className="text-base font-bold text-text-primary mb-1">
                План на сегодня
              </h3>
              <div className="divide-y divide-gray-100">
                {tasks.map(({ key, Icon, title, sub, bg, fg, open }) => {
                  const on = isDone(day, key);
                  return (
                    <div key={key}>
                      <div className="flex items-center gap-3 py-2.5">
                        <span
                          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                          style={{ background: bg }}
                        >
                          <Icon
                            className="w-[18px] h-[18px]"
                            strokeWidth={1.8}
                            style={{ color: fg }}
                          />
                        </span>
                        <button
                          className="flex-1 min-w-0 text-left"
                          onClick={() =>
                            key === "measure"
                              ? openMeasure()
                              : open
                                ? setShowWorkout((v) => !v)
                                : toggle(key)
                          }
                        >
                          <p
                            className={clsx(
                              "text-sm leading-snug",
                              on
                                ? "text-text-secondary line-through"
                                : "text-text-primary",
                            )}
                          >
                            {title}
                          </p>
                          <p className="text-xs text-text-secondary mt-0.5">
                            {sub}
                          </p>
                        </button>
                        {open && (
                          <button
                            onClick={() => setShowWorkout((v) => !v)}
                            className="inline-flex items-center gap-1 rounded-full pl-2 pr-2.5 py-1 text-xs font-medium shrink-0"
                            style={{ color: fg, background: bg }}
                          >
                            <Play className="w-3 h-3" fill="currentColor" />
                            {showWorkout ? "Свернуть" : "Смотреть"}
                          </button>
                        )}
                        {key === "measure" && (
                          <button
                            onClick={openMeasure}
                            className="rounded-full px-2.5 py-1 text-xs font-medium shrink-0"
                            style={{ color: fg, background: bg }}
                          >
                            {showMeasure
                              ? "Свернуть"
                              : saved
                                ? "Изменить"
                                : "Внести"}
                          </button>
                        )}
                        <button
                          onClick={() =>
                            key === "measure" ? openMeasure() : toggle(key)
                          }
                          aria-label="Отметить"
                          className="shrink-0"
                        >
                          <span
                            className="w-6 h-6 rounded-full border flex items-center justify-center transition-colors"
                            style={
                              on
                                ? {
                                    background: fg,
                                    borderColor: fg,
                                    color: "#fff",
                                  }
                                : {
                                    background: "#fff",
                                    borderColor: "#D1D5DB",
                                    color: "transparent",
                                  }
                            }
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                          </span>
                        </button>
                      </div>
                      {key === "measure" && showMeasure && (
                        <div className="pb-3">
                          <p className="text-xs text-text-secondary leading-relaxed">
                            Замеры нужны дважды: в первый и в последний день курса.
                            Измеряй утром, натощак, сантиметровой лентой. Твои
                            цифры и фото не увидит никто, кроме тебя и Елены.
                          </p>
                          <div className="grid grid-cols-2 gap-x-2 gap-y-2.5 mt-3">
                            {M_FIELDS.map((f) => (
                              <label key={f.key} className="block">
                                <span className="text-xs text-text-primary">
                                  {f.label}, {f.unit}
                                  {!M_REQUIRED.includes(f.key) && (
                                    <span className="text-text-secondary">
                                      {" "}
                                      · по желанию
                                    </span>
                                  )}
                                </span>
                                <input
                                  id={`course-m-${f.key}`}
                                  inputMode="decimal"
                                  value={mForm[f.key] || ""}
                                  onChange={(e) =>
                                    setMForm((m) => ({
                                      ...m,
                                      [f.key]: e.target.value,
                                    }))
                                  }
                                  placeholder="0"
                                  className="w-full mt-1 rounded-xl bg-background px-3 py-2.5 text-[15px] font-semibold text-text-primary outline-none focus:ring-2 focus:ring-primary/40"
                                />
                                <span className="block text-[10px] text-text-secondary mt-0.5 min-h-[14px]">
                                  {f.hint || ""}
                                </span>
                              </label>
                            ))}
                          </div>
                          <p className="text-xs text-text-primary mt-2">
                            Фото в полный рост
                            <span className="text-text-secondary">
                              {" "}
                              · по желанию
                            </span>
                          </p>
                          <div className="grid grid-cols-4 gap-2 mt-1.5">
                            {M_ANGLES.map((l) => (
                              <button
                                key={l}
                                onClick={() =>
                                  flash("Тест: здесь откроется камера")
                                }
                                className="aspect-[3/4] rounded-xl border border-dashed border-gray-300 flex flex-col items-center justify-center gap-1 px-1 text-text-secondary"
                              >
                                <Camera className="w-5 h-5" strokeWidth={1.6} />
                                <span className="text-[10px] leading-tight text-center">
                                  {l}
                                </span>
                              </button>
                            ))}
                          </div>
                          <button
                            onClick={saveMeasure}
                            disabled={!mValid}
                            className="w-full mt-3 bg-primary text-white py-2.5 rounded-xl text-sm font-medium disabled:opacity-40"
                          >
                            Сохранить замеры
                          </button>
                        </div>
                      )}
                      {open && showWorkout && (
                        <div className="pb-3">
                          <div className="aspect-video rounded-xl bg-gray-100 flex flex-col items-center justify-center text-text-secondary">
                            <Play className="w-8 h-8 mb-1" />
                            <p className="text-xs">
                              Видео появится после съёмки
                            </p>
                          </div>
                          <ul className="mt-3 space-y-1.5">
                            {(EXERCISES[plan.title] || []).map((e) => (
                              <li
                                key={e}
                                className="text-sm text-text-primary flex gap-2"
                              >
                                <span style={{ color: fg }}>•</span>
                                {e}
                              </li>
                            ))}
                          </ul>
                          <p className="text-xs text-text-secondary mt-2">
                            Упражнения — пример, не программа
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>

            {menu.length > 0 && (
              <Card>
                <div className="flex items-baseline justify-between gap-3 mb-3">
                  <h3 className="text-base font-bold text-text-primary">
                    Меню дня
                  </h3>
                  {kcal > 0 && (
                    <span className="text-xs text-text-secondary">
                      {kcal} ккал за день
                    </span>
                  )}
                </div>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-4 px-4 snap-x scroll-px-4">
                  {menu.map(({ meal, r }) => (
                    <button
                      key={meal}
                      onClick={() =>
                        navigate(`/recipes/${r.collectionId}/recipe/${r.id}`)
                      }
                      className="w-[118px] shrink-0 snap-start text-left active:scale-[0.98] transition-transform"
                    >
                      <div className="relative h-[84px] rounded-xl overflow-hidden bg-gray-100">
                        {r.coverImage && (
                          <img
                            src={thumbUrl(r.coverImage)}
                            onError={thumbFallback(r.coverImage)}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute left-1.5 top-1.5 bg-white/95 text-primary-dark rounded-full px-2 py-0.5 text-[10px] font-medium">
                          {meal}
                        </span>
                      </div>
                      <div className="pt-1.5">
                        <p className="text-xs text-text-primary leading-snug line-clamp-2">
                          {r.title}
                        </p>
                        {!!r.caloriesPerServing && (
                          <p className="text-[11px] text-text-secondary mt-0.5">
                            {r.caloriesPerServing} ккал
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
                <button
                  onClick={addMenuToList}
                  className="w-full mt-3 bg-primary/10 text-primary-dark py-2.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Открыть список покупок на день
                </button>
                <p className="text-xs text-text-secondary mt-2 leading-relaxed">
                  Продукты из этих {menu.length} рецептов сложатся в один
                  список. В нём можно отмечать купленное, скопировать его или
                  отправить себе в чат.
                </p>
              </Card>
            )}

            <button
              onClick={() => flash("Тест: здесь откроется общий чат курса")}
              className="w-full text-left rounded-card bg-white px-4 py-3 flex items-center gap-3 shadow-card active:scale-[0.98] transition-transform"
            >
              <span
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{ background: "#E4EEEC" }}
              >
                <MessageCircle
                  className="w-[18px] h-[18px]"
                  strokeWidth={1.8}
                  style={{ color: "#3F7A70" }}
                />
              </span>
              <div className="flex-1">
                <p className="text-sm text-text-primary">Чат курса</p>
                <p className="text-xs text-text-secondary">
                  вопросы Елене и поддержка группы
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-text-secondary" />
            </button>
          </>
        )}

        {tab === "path" && (
          <>
            <div
              className="relative rounded-card text-white p-5 overflow-hidden"
              style={{ background: HERO_BG }}
            >
              <span className="absolute -left-10 -top-12 w-40 h-40 rounded-full bg-white/10" />
              <div className="relative flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <span className="inline-flex items-center gap-1.5 bg-white/95 text-primary-dark rounded-full px-3 py-1 text-xs font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                    Идёт день {store.day} из {TOTAL_DAYS}
                  </span>
                  <h2 className="text-[22px] font-bold leading-tight mt-2.5">
                    Мой путь
                  </h2>
                  <p className="text-xs opacity-95 mt-1.5">
                    Закрыто дней: {closedCount} · тренировок: {workoutsDone}
                    {missedCount > 0 && ` · пропущено: ${missedCount}`}
                  </p>
                </div>
                <div className="relative w-[68px] h-[68px] shrink-0">
                  <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="3"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke={closedCount ? "#fff" : "transparent"}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={`${(closedCount / TOTAL_DAYS) * 97.4} 97.4`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                    <span className="text-lg font-bold">
                      {Math.round((closedCount / TOTAL_DAYS) * 100)}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <Card>
              <div className="space-y-3.5">
                {WEEK_THEME.map((theme, wi) => {
                  const days = Array.from(
                    { length: 7 },
                    (_, k) => wi * 7 + k + 1,
                  );
                  const n = days.filter(dayClosed).length;
                  return (
                    <div key={theme}>
                      <div className="flex items-baseline justify-between gap-3 mb-1.5">
                        <p className="text-[13px] font-semibold text-text-primary">
                          Неделя {wi + 1}
                          <span className="font-normal text-text-secondary">
                            {" "}
                            · {theme}
                          </span>
                        </p>
                        <span className="text-[11px] text-text-secondary shrink-0">
                          {n} из 7
                        </span>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5">
                        {days.map((d) => {
                          const closed = dayClosed(d);
                          const missed = !closed && d < store.day;
                          const today = !closed && d === store.day;
                          const kind = WEEK[(d - 1) % 7].kind;
                          const K = KIND_ICON[kind];
                          return (
                            <button
                              key={d}
                              onClick={() => {
                                haptic.selection();
                                setOpenDay(d);
                                setShowWorkout(false);
                                setShowMeasure(false);
                                setTab("day");
                              }}
                              className={clsx(
                                "h-12 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors",
                                closed && "bg-primary text-white",
                                today &&
                                  "bg-white ring-2 ring-primary text-text-primary",
                                !closed &&
                                  !missed &&
                                  !today &&
                                  "bg-background text-text-secondary",
                              )}
                              style={
                                missed
                                  ? { background: "#F6E6DC", color: "#A8623C" }
                                  : undefined
                              }
                            >
                              <span
                                className={clsx(
                                  "text-[11px] leading-none",
                                  (closed || today) && "font-bold",
                                )}
                              >
                                {d}
                              </span>
                              {closed ? (
                                <Check className="w-4 h-4" strokeWidth={3} />
                              ) : (
                                <K
                                  className="w-4 h-4"
                                  strokeWidth={2}
                                  style={
                                    missed
                                      ? undefined
                                      : { color: KIND_COLOR[kind] }
                                  }
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3.5 pt-3 border-t border-gray-100 text-[11px] text-text-secondary">
                <span className="flex items-center gap-1">
                  <Dumbbell
                    className="w-3.5 h-3.5"
                    strokeWidth={2}
                    style={{ color: KIND_COLOR.workout }}
                  />{" "}
                  тренировка
                </span>
                <span className="flex items-center gap-1">
                  <Sparkles
                    className="w-3.5 h-3.5"
                    strokeWidth={2}
                    style={{ color: KIND_COLOR.stretch }}
                  />{" "}
                  растяжка
                </span>
                <span className="flex items-center gap-1">
                  <Footprints
                    className="w-3.5 h-3.5"
                    strokeWidth={2}
                    style={{ color: KIND_COLOR.walk }}
                  />{" "}
                  прогулка
                </span>
                <span className="flex items-center gap-1">
                  <Moon
                    className="w-3.5 h-3.5"
                    strokeWidth={2}
                    style={{ color: KIND_COLOR.rest }}
                  />{" "}
                  отдых
                </span>
              </div>
            </Card>
            <p className="text-xs text-text-secondary px-1">
              Нажми на день, чтобы открыть его. Пропущенные дни можно догнать.
            </p>
          </>
        )}

        {tab === "final" && (
          <>
            <div
              className="relative rounded-card text-white p-5 overflow-hidden"
              style={{ background: HERO_BG }}
            >
              <span className="absolute -right-2 -bottom-12 text-[150px] font-bold leading-none text-white/15 select-none">
                21
              </span>
              <span className="absolute -left-10 -top-12 w-40 h-40 rounded-full bg-white/10" />
              <div className="relative flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <span className="inline-flex items-center gap-1.5 bg-white/95 text-primary-dark rounded-full px-3 py-1 text-xs font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                    Так будет на 21-й день
                  </span>
                  <h2 className="text-[24px] font-bold leading-tight mt-3">
                    Ты это сделала
                  </h2>
                  <p className="text-sm opacity-95 mt-1">
                    21 день позади — посмотри, что изменилось
                  </p>
                </div>
                <div className="relative w-[68px] h-[68px] shrink-0">
                  <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="3"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke={closedCount ? "#fff" : "transparent"}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={`${(closedCount / TOTAL_DAYS) * 97.4} 97.4`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                    <span className="text-lg font-bold">{closedCount}</span>
                    <span className="text-[9px] opacity-85 mt-0.5">
                      из {TOTAL_DAYS}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <Card>
              <h3 className="text-base font-bold text-text-primary mb-3">
                Результат за 21 день
              </h3>
              {/* Три главные цифры одним блоком: разница и «было → стало» */}
              <div className="grid grid-cols-3 gap-2">
                {mainRows.map((r) => (
                  <div
                    key={r.key}
                    className="rounded-2xl bg-background px-3 pt-3 pb-3.5"
                  >
                    <p className="text-xs text-text-secondary">{r.label}</p>
                    <p className="text-2xl font-bold leading-none text-primary-dark mt-3 whitespace-nowrap">
                      {r.d}
                      <span className="text-xs font-medium text-text-secondary">
                        {" "}
                        {r.unit}
                      </span>
                    </p>
                    <p className="text-[11px] text-text-secondary mt-3 pt-2 border-t border-gray-200/80 whitespace-nowrap">
                      {r.a} → {r.b}
                    </p>
                  </div>
                ))}
              </div>

              {/* Таблица по всем замерам — свёрнута, раскрывается по нажатию */}
              <button
                onClick={() => setShowTable((v) => !v)}
                className="w-full flex items-center justify-center gap-1.5 mt-4 py-2.5 rounded-xl bg-primary/10 text-sm text-primary-dark font-medium"
              >
                {showTable ? "Свернуть замеры" : "Все замеры"}
                <ChevronDown
                  className={clsx(
                    "w-4 h-4 transition-transform",
                    showTable && "rotate-180",
                  )}
                />
              </button>
              {showTable && (
                <div className="mt-3">
                  <div className="grid grid-cols-[1fr_52px_52px_56px] gap-1 text-[11px] text-text-secondary pb-1.5 border-b border-gray-100">
                    <span>Замер</span>
                    <span className="text-right">День 1</span>
                    <span className="text-right">День 21</span>
                    <span className="text-right">Разница</span>
                  </div>
                  {compareRows.map((r) => (
                    <div
                      key={r.key}
                      className="grid grid-cols-[1fr_52px_52px_56px] gap-1 items-baseline py-2 border-b border-gray-100 last:border-0 text-sm"
                    >
                      <span className="text-text-primary">
                        {r.label}
                        <span className="text-text-secondary text-xs">
                          , {r.unit}
                        </span>
                      </span>
                      <span className="text-right text-text-secondary">
                        {r.a}
                      </span>
                      <span className="text-right text-text-primary font-medium">
                        {r.b}
                      </span>
                      <span
                        className="text-right font-semibold"
                        style={{
                          color: r.d.startsWith("+") ? "#A8623C" : "#5E6A48",
                        }}
                      >
                        {r.d}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs text-text-secondary mt-4 leading-relaxed">
                {hasResult
                  ? "Посчитано по твоим замерам в день 1 и день 21."
                  : "Цифры — пример. Внеси замеры в день 1 и день 21, и здесь появится твоя разница."}
              </p>
            </Card>

            <Card>
              <div className="flex items-baseline justify-between gap-3 mb-3">
                <h3 className="text-base font-bold text-text-primary">
                  Фото до и после
                </h3>
                <span className="text-xs text-text-secondary">вид спереди</span>
              </div>
              <button
                onClick={() => {
                  setAngle(0);
                  setZoomOpen(true);
                }}
                className="relative w-full grid grid-cols-2 gap-2 active:scale-[0.99] transition-transform"
              >
                {["День 1", "День 21"].map((l) => (
                  <div
                    key={l}
                    className="relative aspect-[3/4] rounded-2xl overflow-hidden"
                  >
                    <PhotoStub />
                    <span className="absolute left-2 top-2 bg-white text-primary-dark rounded-full px-2.5 py-0.5 text-[11px] font-medium shadow-card">
                      {l}
                    </span>
                  </div>
                ))}
                <span className="absolute right-2 bottom-2 w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center">
                  <Maximize2 className="w-4 h-4" />
                </span>
              </button>
              <p className="text-xs text-text-secondary mt-2 leading-relaxed">
                Нажми на фото, чтобы увеличить и посмотреть другие ракурсы.
                Силуэты — заглушка вместо фото участницы.
              </p>
            </Card>

            <Card>
              <h3 className="text-base font-bold text-text-primary mb-1">
                Что дальше
              </h3>
              <div className="divide-y divide-gray-100">
                <div className="py-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                      style={{ background: "#EDF0E4" }}
                    >
                      <Sparkles
                        className="w-[18px] h-[18px]"
                        strokeWidth={1.8}
                        style={{ color: "#5E6A48" }}
                      />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-text-primary">Остаться с нами</p>
                      <p className="text-xs text-text-secondary mt-0.5">
                        план на каждый день, чат и замеры раз в месяц
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => flash("Тест: здесь будет оплата подписки")}
                    className="w-full mt-3 bg-primary text-white py-2.5 rounded-xl text-sm font-medium active:scale-[0.98] transition-transform"
                  >
                    Продолжить · 99 000 сум в месяц
                  </button>
                </div>
                <div className="py-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                      style={{ background: "#FBF0D9" }}
                    >
                      <UtensilsCrossed
                        className="w-[18px] h-[18px]"
                        strokeWidth={1.8}
                        style={{ color: "#A9781A" }}
                      />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-text-primary">
                        Оставить рецепты себе
                      </p>
                      <p className="text-xs text-text-secondary mt-0.5">
                        доступ закончится через 3 дня · участницам скидка 30%
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => navigate("/recipes")}
                    className="w-full mt-3 bg-primary/10 text-primary-dark py-2.5 rounded-xl text-sm font-medium active:scale-[0.98] transition-transform"
                  >
                    Оставить навсегда
                  </button>
                </div>
              </div>
            </Card>
          </>
        )}

        {/* Тестовая панель — в настоящем курсе её не будет */}
        <div className="rounded-card border border-dashed border-amber-300 bg-amber-50/60 p-3">
          <button
            onClick={() => setShowTest((v) => !v)}
            className="w-full flex items-center gap-2 text-left text-sm font-medium text-amber-800"
          >
            <FlaskConical className="w-4 h-4" />
            <span className="flex-1">Тестовый режим — видите только вы</span>
            <span className="text-xs">{showTest ? "свернуть" : "открыть"}</span>
          </button>
          {showTest && (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-amber-900/80">
                Отметки хранятся только в этом телефоне. Здесь можно
                «перемотать» курс, чтобы посмотреть любой день.
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setOpenDay(null);
                    setStore((s) => ({ ...s, day: Math.max(1, s.day - 1) }));
                  }}
                  className="flex-1 bg-white rounded-lg py-2 text-sm text-text-primary shadow-card"
                >
                  ← день назад
                </button>
                <span className="text-sm font-semibold text-text-primary w-16 text-center">
                  день {store.day}
                </span>
                <button
                  onClick={() => {
                    setOpenDay(null);
                    setStore((s) => ({
                      ...s,
                      day: Math.min(TOTAL_DAYS, s.day + 1),
                    }));
                  }}
                  className="flex-1 bg-white rounded-lg py-2 text-sm text-text-primary shadow-card"
                >
                  день вперёд →
                </button>
              </div>
              <div>
                <p className="text-xs text-amber-900/80 mb-1.5">
                  Так выглядит утреннее сообщение от бота:
                </p>
                <div className="bg-white rounded-2xl rounded-bl-md px-3 py-2.5 text-sm text-text-primary shadow-card">
                  Доброе утро! Сегодня{" "}
                  <b>
                    день {store.day} из {TOTAL_DAYS}
                  </b>{" "}
                  🌿
                  <br />
                  {WEEK[(store.day - 1) % 7].title} —{" "}
                  {WEEK[(store.day - 1) % 7].sub.split(" · ")[0]}.
                  {menuFor(store.day).length > 0 &&
                    ` В меню: ${menuFor(store.day)
                      .map((m) => m.r.title.toLowerCase())
                      .join(", ")}.`}
                </div>
                <div className="bg-white rounded-xl mt-1.5 py-2 text-center text-sm font-medium text-sky-600 shadow-card">
                  Открыть день {store.day}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setStore((s) => ({ ...s, done: {}, measures: {}, day: 1 }))}
                  className="flex-1 bg-white rounded-lg py-2 text-sm text-text-primary shadow-card"
                >
                  Сбросить отметки
                </button>
                <button
                  onClick={() => {
                    setTab("day");
                    setOpenDay(null);
                    setStore(emptyStore);
                  }}
                  className="flex-1 bg-white rounded-lg py-2 text-sm text-text-primary shadow-card"
                >
                  Выйти из курса
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Полноэкранное сравнение фото: щипок — зум, как в «Моём прогрессе» */}
      {zoomOpen && (
        <div data-no-swipe-back className="fixed inset-0 z-[80] bg-black flex flex-col">
          <div
            className="flex items-center justify-between px-4 pb-2"
            style={{ paddingTop: "calc(0.75rem + var(--app-safe-top, 0px))" }}
          >
            <div>
              <span className="text-white text-sm font-medium">
                До и после · {M_ANGLES[angle].toLowerCase()}
              </span>
              <p className="text-white/50 text-[11px]">
                щипок — приблизить · двойной тап — увеличить
              </p>
            </div>
            <button
              onClick={() => setZoomOpen(false)}
              aria-label="Закрыть"
              className="w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5 px-4 pb-2">
            {["Спереди", "Слева", "Справа", "Сзади"].map((l, i) => (
              <button
                key={l}
                onClick={() => setAngle(i)}
                className={clsx(
                  "rounded-full py-1.5 text-xs",
                  angle === i
                    ? "bg-white text-black font-medium"
                    : "bg-white/15 text-white",
                )}
              >
                {l}
              </button>
            ))}
          </div>
          <div
            className="flex-1 min-h-0 grid grid-cols-2 gap-1 p-1"
            style={{ paddingBottom: "calc(0.5rem + var(--app-safe-bottom, 0px))" }}
          >
            <ZoomPane key={`a${angle}`} caption="День 1">
              <PhotoStub />
            </ZoomPane>
            <ZoomPane key={`b${angle}`} caption="День 21">
              <PhotoStub />
            </ZoomPane>
          </div>
        </div>
      )}

      {/* Всплывающая подсказка */}
      {note && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-28 z-40 bg-text-primary text-white text-sm px-4 py-2.5 rounded-full shadow-lg max-w-[90%] text-center">
          {note}
        </div>
      )}
    </div>
  );
};

/**
 * Список курсов — первый экран раздела. Курсов со временем будет несколько
 * (январь, весна, лето), поэтому сначала выбор, потом сам курс.
 */
export const CoursesPage = () => {
  const navigate = useNavigate();
  const allowed = isPreviewUser() || import.meta.env.DEV;
  if (!allowed) return <Navigate to="/" replace />;

  const store = loadStore();
  const closed = Array.from({ length: TOTAL_DAYS }, (_, i) => i + 1).filter(
    (d) =>
      [
        "act",
        "menu",
        "habits",
        ...(d === 1 || d === TOTAL_DAYS ? ["measure"] : []),
      ].every((t) => store.done[`${d}-${t}`]),
  ).length;

  const soon = [
    { title: "К весне", sub: "старт в марте · 21 день" },
    { title: "К лету", sub: "старт в мае · 28 дней" },
  ];

  return (
    <div className="pb-4">
      <div className="sticky top-[var(--app-safe-top)] bg-white border-b border-gray-100 px-4 py-2.5 flex items-center gap-3 z-10">
        <h1 className="text-[17px] font-semibold leading-tight text-text-primary py-1 flex-1">
          Курсы
        </h1>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 bg-amber-50 rounded-full px-2 py-1">
          тест
        </span>
      </div>
      <div className="px-3 py-4 space-y-3">
        <button
          onClick={() => {
            haptic.selection();
            navigate("/course/january");
          }}
          className="w-full text-left rounded-card bg-white overflow-hidden shadow-card active:scale-[0.98] transition-transform"
        >
          {/* Обложка: пока рисованная, позже сюда встанет фото Елены */}
          <div
            className="relative h-36 overflow-hidden"
            style={{
              background:
                "linear-gradient(135deg, #5E6A48 0%, #7F8B66 55%, #A3AD8A 100%)",
            }}
          >
            <span className="absolute -right-3 -bottom-10 text-[150px] font-bold leading-none text-white/15 select-none">
              21
            </span>
            <span className="absolute -left-10 -top-12 w-40 h-40 rounded-full bg-white/10" />
            <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 bg-white/95 text-primary-dark rounded-full px-3 py-1 text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              {store.joined ? "Ты участвуешь" : "Набор открыт"}
            </span>
            <div className="absolute left-4 bottom-3.5 text-white">
              <p className="text-[11px] uppercase tracking-wider opacity-85">
                {store.joined
                  ? `День ${store.day} из ${TOTAL_DAYS}`
                  : "Старт 15 января"}
              </p>
              <p className="text-[22px] font-bold leading-tight mt-0.5">
                21 день
              </p>
            </div>
          </div>

          <div className="p-4">
            <h2 className="text-lg font-bold leading-tight text-text-primary">
              21 день после праздников
            </h2>
            {store.joined ? (
              <>
                <div className="h-1.5 bg-gray-100 rounded-full mt-3 overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{
                      width: `${Math.round((closed / TOTAL_DAYS) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-text-secondary mt-1.5">
                  Закрыто дней: {closed} из {TOTAL_DAYS}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-text-secondary mt-1 leading-relaxed">
                  Тренировка, меню и чек-лист на каждый день.
                </p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {["Дома", "15–25 минут", "Чат с Еленой"].map((c) => (
                    <span
                      key={c}
                      className="text-xs text-primary-dark bg-primary/10 rounded-full px-2.5 py-1"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </>
            )}
            <div className="flex items-center justify-between gap-3 mt-4">
              <span className="text-lg font-bold text-text-primary">
                {store.joined ? "" : PRICE}
              </span>
              <span className="inline-flex items-center gap-1 bg-primary text-white rounded-full pl-4 pr-3 py-2 text-sm font-medium">
                {store.joined ? "Продолжить" : "Подробнее"}
                <ChevronRight className="w-4 h-4" />
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 pt-2 px-1">
          <div className="w-1 h-5 bg-primary rounded-full" />
          <h2 className="text-lg font-bold text-text-primary">Скоро</h2>
        </div>
        {soon.map((c) => (
          <Card key={c.title}>
            <div className="flex items-center gap-3">
              <IconDot>
                <Sparkles className="w-[18px] h-[18px] text-primary" />
              </IconDot>
              <div className="flex-1 min-w-0">
                <p className="text-base font-semibold text-text-primary">
                  {c.title}
                </p>
                <p className="text-xs text-text-secondary">{c.sub}</p>
              </div>
              <span className="text-[11px] text-text-secondary bg-gray-100 rounded-full px-2.5 py-1">
                скоро
              </span>
            </div>
          </Card>
        ))}
        <p className="text-xs text-text-secondary px-1">
          «К весне» и «К лету» — примеры, чтобы показать, как будет выглядеть
          список.
        </p>
      </div>
    </div>
  );
};
