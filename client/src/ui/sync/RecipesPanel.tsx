/* ------------------------------------------------------------------ */
/* Weekly recipes panel extracted from SyncPanels.tsx.                */
/* ------------------------------------------------------------------ */

import { useState } from "react";
import { cx } from "../../HomeUI";
import { CARD_CLS, QUIET_BTN, SMALL_BTN, metaFor, syncTimeLabel, type SyncPanelData } from "./syncShared";

type RecipeFields = { dish: Record<string, unknown>; detail: Record<string, unknown> };
const WEEKDAY_LABELS = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"];

function RecipeRow({
  dayIndex, dish, detail, updatedBy, isToday, fields, onSave, onCook,
}: {
  dayIndex: number;
  dish: string;
  detail: string;
  updatedBy: string;
  isToday: boolean;
  fields: RecipeFields;
  onSave: (dayIndex: number, dish: string, detail: string) => void;
  onCook: (dish: string, detail: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [dishText, setDishText] = useState(dish);
  const [detailText, setDetailText] = useState(detail);
  const name = WEEKDAY_LABELS[dayIndex]!;
  return (
    <div className={cx("min-w-0 rounded-[18px] py-1 pr-1 pl-3.5", isToday ? "bg-sage-soft" : "bg-tile")}>
      <div className="flex min-h-11 items-center gap-2">
        <button type="button" aria-expanded={open} aria-label={`改${name}菜譜`} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left">
          <span className={cx("w-[46px] shrink-0 text-[13px] font-semibold", isToday ? "text-sage-deep" : "text-dim")}>
            {isToday ? "今天" : name.replace("星期", "週")}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cx("block truncate text-[15px]", dish ? "font-semibold" : "text-dim")}>{dish || "還沒安排"}</span>
            {detail && !open && <span className="block truncate text-[13px] text-dim">{detail}</span>}
          </span>
          <span className="shrink-0 px-1 text-[13px] font-semibold text-sage-deep">{open ? "收起" : "改"}</span>
        </button>
        {dish && !open && (
          <button type="button" aria-label={`煮${dish}`} onClick={() => onCook(dish, detail)} className={isToday ? SMALL_BTN : QUIET_BTN}>
            煮這道
          </button>
        )}
      </div>
      {open && (
        <div className="grid gap-2 pt-1 pr-2.5 pb-2.5">
          <input aria-label={`${name}菜名`} {...fields.dish} value={dishText} onChange={(e) => setDishText(e.target.value)} placeholder="菜名" className="field w-full font-semibold" />
          <input
            aria-label={`${name}食材做法`}
            {...fields.detail}
            value={detailText}
            onChange={(e) => setDetailText(e.target.value)}
            placeholder="食材、做法、備註（可選）"
            className="field w-full"
          />
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[13px] text-dim">{updatedBy && `${updatedBy} 更新`}</p>
            <button
              type="button"
              aria-label={`保存${name}菜譜`}
              disabled={dishText === dish && detailText === detail}
              onClick={() => onSave(dayIndex, dishText.trim(), detailText.trim())}
              className={SMALL_BTN}
            >
              保存
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function RecipesPanel({
  data, fields, onRefresh, refreshing, onSaveDay, onCook,
}: {
  data: SyncPanelData | undefined;
  fields: RecipeFields;
  onRefresh: () => void;
  refreshing: boolean;
  onSaveDay: (dayIndex: number, dish: string, detail: string) => void;
  onCook: (dish: string, detail: string) => void;
}) {
  const meta = metaFor(data?.meta ?? [], "recipes");
  const recipesSyncing = meta?.status === "syncing";
  const todayIndex = (new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(new Date())).getUTCDay() + 6) % 7;
  const hasAny = (data?.recipes ?? []).some((r) => r.dish);
  const statusLine = recipesSyncing ? meta.message
    : meta?.status === "stale" ? "上次同步未完成，再按一次同步"
      : `${syncTimeLabel(meta?.syncedAt)}${meta?.message ? ` · ${meta.message}` : ""}`;

  return (
    <>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] text-dim">{statusLine}</p>
        <button
          type="button"
          aria-label="同步 小團 一周菜譜"
          disabled={refreshing || recipesSyncing}
          onClick={onRefresh}
          className="press shrink-0 rounded-full bg-sage-soft px-4 text-[13px] font-semibold text-sage-deep disabled:opacity-50"
        >
          {recipesSyncing || refreshing ? "同步中…" : "同步菜譜空間"}
        </button>
      </div>
      {!hasAny && (
        <p className={`mt-2 text-[13px] text-dim ${CARD_CLS}`}>
          還沒有菜譜。按「同步菜譜空間」取得小團的一周菜譜，或點下面的一天自己填，兩個人都看得到、改得到。
        </p>
      )}
      <div className="mt-2 grid gap-2">
        {(data?.recipes ?? []).map((recipe) => (
          <RecipeRow
            key={`${recipe.dayIndex}:${recipe.dish}:${recipe.detail}`}
            dayIndex={recipe.dayIndex}
            dish={recipe.dish}
            detail={recipe.detail}
            updatedBy={recipe.updatedBy}
            isToday={recipe.dayIndex === todayIndex}
            fields={fields}
            onSave={onSaveDay}
            onCook={onCook}
          />
        ))}
        {!data && <p className="py-6 text-center text-[14px] text-dim">正在讀取菜譜…</p>}
      </div>
    </>
  );
}
