/* ------------------------------------------------------------------ */
/* Daily activity & home appliance sheet panels extracted from        */
/* App.tsx: Dish, Drink, Notices, Console, Cook, Fridge, Microwave,   */
/* Pc, and RoundSofa.                                                 */
/* ------------------------------------------------------------------ */

import type { ReactNode } from "react";
import type { Focus3D, PcMode } from "../../House3D";
import { COOK_STEPS, DISHES, NAME, type Dish, type Doing } from "../../scenes";
import type { Who } from "../../sceneTypes";
import { Grid, ListRow, Pick, Picks, Progress, ScreenCanvas, Section, Segments, SettingRow, Tile } from "../../HomeUI";
import { FridgeNotes } from "../FridgeNotes";
import { WEEK } from "../homeClock";
import { DISH_ICON, type NoticeAct, type PanelId } from "../homeConstants";
import type { DeedId } from "../../interact";
import { WebBrowserPanel } from "./TvPanel";

export interface DishPanelProps {
  doing: Doing | null;
  weekday: string;
  weekRecipes: readonly { dayIndex: number; dish: string; detail: string }[];
  onCook: (dish: Dish) => void;
  recipeDish: (dish: string, detail: string) => Dish;
}

export function DishPanel({ doing, weekday, weekRecipes, onCook, recipeDish }: DishPanelProps) {
  return (
    <>
      <Picks>
        {DISHES.map((d) => (
          <Pick
            key={d.id}
            icon={DISH_ICON[d.id] ?? "cook"}
            label={d.name}
            tint="food"
            on={doing?.kind === "cook" && doing.dish?.id === d.id}
            onClick={() => onCook(d)}
          />
        ))}
      </Picks>
      {weekRecipes.length > 0 && (
        <div className="mt-3">
          <Section title="這週菜譜">
            <div className="grid gap-1.5">
              {weekRecipes.map((r) => (
                <ListRow
                  key={r.dayIndex}
                  label={r.dish}
                  lead={
                    <span className="w-7 shrink-0 text-[13px] text-dim">
                      {WEEK[r.dayIndex] === weekday ? "今天" : `週${"一二三四五六日"[r.dayIndex]}`}
                    </span>
                  }
                  action={{
                    label: "煮",
                    tone: WEEK[r.dayIndex] === weekday ? "main" : "soft",
                    aria: `煮${r.dish}`,
                    onClick: () => onCook(recipeDish(r.dish, r.detail)),
                  }}
                />
              ))}
            </div>
          </Section>
        </div>
      )}
    </>
  );
}

export interface DrinkPanelProps {
  sweetness: "無糖" | "半糖" | "全糖";
  setSweetness: (v: "無糖" | "半糖" | "全糖") => void;
  making: { phase: number } | null;
  kettle: number | null;
  kettleReady: boolean;
  cupReady: boolean;
  brewText: string;
  onCoffee: (kind: "latte" | "americano") => void;
  onMilktea: (pearls: boolean) => void;
  runDeed: (id: DeedId) => void;
  onFinishCup: () => void;
  onCancelMaking: () => void;
  onBrewWellnessTea: () => void;
}

export function DrinkPanel(p: DrinkPanelProps) {
  return (
    <>
      <Picks>
        <Pick icon="latte" label="拿鐵" tint="food" onClick={() => p.onCoffee("latte")} />
        <Pick icon="coffee" label="美式" tint="food" onClick={() => p.onCoffee("americano")} />
        <Pick icon="milktea" label="奶茶" tint="food" onClick={() => p.onMilktea(false)} />
        <Pick icon="milktea" label="珍珠奶茶" tint="food" onClick={() => p.onMilktea(true)} />
        <Pick icon="tea" label="熱茶" tint="food" onClick={() => p.runDeed("tea")} />
        <Pick icon="wellnessTea" label="養生茶" tint="food" onClick={() => p.runDeed("wellnessTea")} />
      </Picks>
      <div className="mt-2">
        <SettingRow label="奶茶甜度">
          <Segments
            label="奶茶甜度"
            options={[["無糖", "無糖"], ["半糖", "半糖"], ["全糖", "全糖"]] as const}
            value={p.sweetness}
            onChange={p.setSweetness}
          />
        </SettingRow>
      </div>
      {(p.making || p.kettle !== null) && (
        <div className="mt-3 rounded-[18px] bg-tile px-3.5 py-3">
          <Progress value={p.making ? p.making.phase : p.kettle ?? 0} />
          <p className="mt-2 text-[14px]" role="status">
            {p.making ? p.brewText : p.kettleReady ? "水開啦，自動跳停" : "燒水中，水開了會自動跳停"}
          </p>
          <div className="mt-2 flex gap-2">
            {p.cupReady && <Tile label="喝完了" tone="main" onClick={p.onFinishCup} />}
            {p.making && !p.cupReady && <Tile label="不做了" tone="end" onClick={p.onCancelMaking} />}
            {p.kettleReady && !p.making && <Tile label="泡養生茶" tone="main" onClick={p.onBrewWellnessTea} />}
          </div>
        </div>
      )}
    </>
  );
}

export interface NoticeItem {
  id: number;
  time: string;
  text: string;
  act?: NoticeAct;
}

export function NoticesPanel(p: { notices: readonly NoticeItem[]; onGreet: (id: number) => void; onClear: () => void }) {
  if (p.notices.length === 0) {
    return <p className="mb-3 text-[14px] leading-snug text-dim">暫時沒有通知，狀態變化會出現在這裡</p>;
  }
  return (
    <div className="grid gap-2">
      {p.notices.map((n) => {
        const text = (
          <>
            <span className="shrink-0 text-[13px] text-dim tabular-nums">{n.time}</span>
            <span className="min-w-0 flex-1 text-[14px] leading-snug">{n.text}</span>
          </>
        );
        return n.act === "greet" ? (
          <div key={n.id} className="flex min-h-12 items-center gap-2.5 rounded-[14px] bg-tile pl-3">
            {text}
            <button
              type="button"
              onClick={() => p.onGreet(n.id)}
              className="min-h-12 rounded-[14px] bg-sage px-3.5 text-[14px] font-semibold text-white"
            >
              回早安
            </button>
          </div>
        ) : (
          <p key={n.id} className="flex min-h-10 items-center gap-2.5 px-3">{text}</p>
        );
      })}
      <Tile label="清空通知" onClick={p.onClear} />
    </div>
  );
}

export type ConsoleTab = "life" | "fun" | "wellness" | "fitness" | "home" | "view";
export type ConsoleAct = { label: string; sub?: string; on?: boolean; run: () => void };

export interface ConsolePanelProps {
  tab: ConsoleTab;
  setTab: (t: ConsoleTab) => void;
  focus: Focus3D;
  saving: boolean;
  act: Record<string, ConsoleAct>;
  actTiles: (list: ConsoleAct[]) => ReactNode;
  intensityTiles: (prefix: string) => ReactNode;
  runDeed: (id: DeedId) => void;
  openPanel: (id: PanelId) => void;
  closePanel: () => void;
  lookAt: (f: Focus3D) => void;
  brewWellnessTea: () => void;
}

const CONSOLE_TABS: readonly (readonly [ConsoleTab, string])[] = [
  ["life", "生活起居"], ["fun", "娛樂"], ["wellness", "養生"],
  ["fitness", "健身"], ["home", "家務"], ["view", "視角"],
];

const VIEW_OPTS: readonly (readonly [Focus3D, string])[] = [
  ["all", "全屋"], ["master", "主人房"], ["livingRoom", "客廳"],
  ["kitchen", "廚房"], ["leisure", "休閒室"],
];

export function ConsolePanel(p: ConsolePanelProps) {
  const A = p.act;
  return (
    <>
      <div role="tablist" aria-label="Eclipse 分類" className="mb-3 flex gap-1.5 overflow-x-auto">
        {CONSOLE_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={p.tab === id}
            onClick={() => p.setTab(id)}
            className="shrink-0 rounded-full bg-tile px-3.5 text-[14px] font-semibold aria-selected:bg-sage aria-selected:text-white"
          >
            {label}
          </button>
        ))}
      </div>
      <Grid cols={4}>
        {p.tab === "life" && p.actTiles([
          { label: "窩沙發", run: () => p.runDeed("sofa") }, { label: "刷手機", run: () => p.runDeed("phone") },
          { label: "睡覺", run: () => p.runDeed("sleep") }, { label: "吃飯", run: () => p.runDeed("eat") },
          { label: "工作", run: () => p.runDeed("work") }, { ...A.wardrobe!, label: "衣櫃換衣服" },
          A.groom!, A.toilet!, A.shower!,
          { label: "人物狀態", run: () => p.openPanel("status") },
          { ...A.fridge!, label: "冰箱食物" }, A.calendar!, A.recipes!,
          { ...A.cook!, label: "做飯流程" }, A.microwave!, A.outing!,
          { label: "通知中心", run: () => p.openPanel("notices") }, { label: "待售", run: () => p.openPanel("sale") },
          { label: "錢包", run: () => p.openPanel("wallet") }, { label: "看家裡", run: () => p.openPanel("rooms") },
        ])}
        {p.tab === "fun" && p.actTiles([
          { ...A.tv!, label: "電視頻道" }, { ...A.computer!, label: "打折遊戲" },
          { label: "上網", run: () => p.openPanel("web") }, A.roundSofa!, { ...A.phone!, label: "手機微信" },
        ])}
        {p.tab === "wellness" && p.actTiles([
          A.wellness!, A.foot!, A.cupping!, A.guasha!, A.acupuncture!,
          { label: "養生茶", run: p.brewWellnessTea },
          { label: "燒水泡飲品", run: () => p.openPanel("drink") },
        ])}
        {p.tab === "fitness" && (
          <>
            {p.actTiles([A.dumbbell!, A.hoop!, A.scale!])}
            {p.intensityTiles("強度·")}
          </>
        )}
        {p.tab === "home" && p.actTiles([
          A.vacuum!, { label: "掃哪間", run: () => p.openPanel("sweep") },
          { ...A.laundry!, label: "洗衣機" }, { ...A.wardrobe!, label: "衣櫃" },
          { label: "換衣服", run: () => p.openPanel("clothes") },
        ])}
        {p.tab === "view" && p.actTiles(
          VIEW_OPTS.map(([id, label]) => ({
            label, on: p.focus === id, run: () => { p.closePanel(); p.lookAt(id); },
          })),
        )}
      </Grid>
      {p.saving && <p role="status" className="mt-2 text-center text-[13px] text-dim">保存中…</p>}
    </>
  );
}

export function CookStepPanel(p: { stepIdx: number; dish: Dish | null; onNext: () => void }) {
  const step = COOK_STEPS[p.stepIdx] ?? COOK_STEPS[0]!;
  const last = p.stepIdx >= COOK_STEPS.length - 1;
  return (
    <>
      <Progress value={(p.stepIdx + 1) / COOK_STEPS.length} />
      <p className="mt-3 text-[18px] font-bold">{step.label}</p>
      <p className="mt-0.5 mb-3 text-[14px] text-dim">{step.say(p.dish)}</p>
      <Tile wide tone="main" label={last ? (p.dish ? "吃完收拾" : "洗好了") : "下一步"} onClick={p.onNext} />
    </>
  );
}

export interface FridgePanelProps {
  controlWho: Who;
  leftOf: (key: "leftover" | "fruit" | "yogurt" | "drink" | "ingredient") => { sub: string; disabled: boolean };
  onLeftover: () => void;
  onFruit: () => void;
  onYogurt: () => void;
  onDrink: () => void;
  onIngredient: () => void;
  onRestock: () => void;
  openPanel: (id: PanelId) => void;
  onPostNote: (text: string) => void;
}

export function FridgePanel(p: FridgePanelProps) {
  return (
    <>
      <Section>
        <Grid>
          <Tile label="隔夜飯" {...p.leftOf("leftover")} onClick={p.onLeftover} />
          <Tile label="水果" {...p.leftOf("fruit")} onClick={p.onFruit} />
          <Tile label="酸奶" {...p.leftOf("yogurt")} onClick={p.onYogurt} />
          <Tile label="飲料" {...p.leftOf("drink")} onClick={p.onDrink} />
          <Tile label="食材做飯" {...p.leftOf("ingredient")} onClick={p.onIngredient} />
          <Tile label="補貨" onClick={p.onRestock} />
        </Grid>
      </Section>
      <Section title="冰箱門上">
        <Grid cols={2}>
          <Tile label="兩人行程日曆" onClick={() => p.openPanel("calendar")} />
          <Tile label="一周菜譜" onClick={() => p.openPanel("recipes")} />
        </Grid>
      </Section>
      <FridgeNotes author={NAME[p.controlWho]} onPost={p.onPostNote} />
    </>
  );
}

export interface PcPanelProps {
  pcMode: PcMode | "deals";
  setPcMode: (m: PcMode | "deals") => void;
  tvFilm: number;
  dealsNode: ReactNode;
  address: string;
  setAddress: (v: string) => void;
  browserUrl: string | null;
  frameKey: number;
  historyIndex: number;
  historyLen: number;
  navigate: (url: string) => void;
  goHistory: (delta: number) => void;
  onRefresh: () => void;
}

const PC_MODES: readonly (readonly [PcMode | "deals", string])[] = [
  ["deals", "打折遊戲"], ["work", "工作"], ["game", "英雄聯盟"], ["browser", "瀏覽器"],
];

export function PcPanel(p: PcPanelProps) {
  return (
    <>
      <div className="mb-3">
        <Grid cols={4}>
          {PC_MODES.map(([id, label]) => (
            <Tile key={id} label={label} on={p.pcMode === id} onClick={() => p.setPcMode(id)} />
          ))}
        </Grid>
      </div>
      {p.pcMode === "deals" ? p.dealsNode : p.pcMode === "browser" ? (
        <WebBrowserPanel
          compact
          address={p.address}
          setAddress={p.setAddress}
          browserUrl={p.browserUrl}
          frameKey={p.frameKey}
          historyIndex={p.historyIndex}
          historyLen={p.historyLen}
          navigate={p.navigate}
          goHistory={p.goHistory}
          onRefresh={p.onRefresh}
        />
      ) : (
        <ScreenCanvas kind="pc" film={p.tvFilm} playing pcMode={p.pcMode} />
      )}
    </>
  );
}
