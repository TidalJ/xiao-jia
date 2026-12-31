/* ------------------------------------------------------------------ */
/* Core navigation & status sheet panels extracted from App.tsx:      */
/* DoPanel, OutingPanel, StatusPanel, MorePanel, RoomsPanel.          */
/* ------------------------------------------------------------------ */

import type { ReactNode } from "react";
import type { Focus3D } from "../../House3D";
import { HOME_ROOMS } from "../../plan";
import { GYM_STEPS, MARKET_STEPS, NAME, OUTINGS, type Doing } from "../../scenes";
import { PLACE_ACTS } from "../../placeActs";
import type { PlaceId, Who } from "../../sceneTypes";
import { Grid, ListRow, MainButton, MeterRow, Pick, Picks, Section, Segments, SettingRow, Tabs, Tile } from "../../HomeUI";
import { PLACE_ICON } from "../../buttonIcons";
import { TownMapView } from "../TownMapView";
import { WeatherAndJournal } from "../WeatherAndJournal";
import { CozyMiniGame } from "../CozyMiniGame";
import { HomeThemePicker } from "../HomeThemePicker";
import { MilestonesSection } from "../MilestonesSection";
import { CLINIC_BREAK, PLACE_TINT, SHORT, type PanelId } from "../homeConstants";
import { DEEDS, WISHES, faceOf, type DeedId } from "../../interact";
import { NPC_CONTACTS } from "../../social";
import { moneyText } from "../../wallet";
import { DESTINATIONS } from "../../travel";
import { energyLabel, vehicleName, type OwnedVehicle } from "../../vehicles";
import type { HomeThemeId } from "../../engine/homeThemes";

export interface DoPanelProps {
  place: PlaceId | null;
  clinicPart: "care" | "break";
  doing: Doing | null;
  wish: string;
  setWish: (id: string) => void;
  onlyOne: boolean;
  controlWho: Who;
  intensity: 1 | 2 | 3;
  setIntensity: (v: 1 | 2 | 3) => void;
  libieStats: { hunger: number; litter: number; coat: number; mood: number };
  isOn: (id: DeedId) => boolean;
  runDeed: (id: DeedId) => void;
  doThere: (place: PlaceId, step: number) => void;
  openPanel: (id: PanelId) => void;
}

function PlaceDoPicks(p: Pick<DoPanelProps, "clinicPart" | "doing" | "doThere"> & { place: PlaceId }) {
  return (
    <Picks>
      {PLACE_ACTS[p.place].flatMap((act, i) => {
        const skip = act.step === "entry"
          || ["testHappy", "testSad", "ultrasoundResult", "classPractice"].includes(act.step)
          || ((p.place === "market" || p.place === "gym") && act.step === "main")
          || act.step === "回家補貨"
          || (p.place === "clinic" && CLINIC_BREAK.has(act.step) !== (p.clinicPart === "break"));
        if (skip) return [];
        const active = p.doing?.kind === "outing" && (
          p.place === "market" ? MARKET_STEPS[p.doing.step]?.label === act.step
            : p.place === "gym" ? (GYM_STEPS[p.doing.step]?.label ?? PLACE_ACTS.gym[p.doing.step]?.step) === act.step
              : p.doing.step === i
        );
        return [
          <Pick
            key={act.step}
            icon={PLACE_ICON[act.label] ?? "star"}
            label={SHORT[act.label] ?? act.label.slice(0, 5)}
            aria={act.label}
            tint={p.place === "clinic" ? "body" : p.place === "market" ? "food" : "home"}
            on={active}
            onClick={() => p.doThere(p.place, i)}
          />,
        ];
      })}
    </Picks>
  );
}

export function DoPanel(p: DoPanelProps) {
  if (p.place) return <PlaceDoPicks place={p.place} clinicPart={p.clinicPart} doing={p.doing} doThere={p.doThere} />;
  const list = WISHES.find((w) => w.id === p.wish) ?? WISHES[0]!;
  const catMsg = p.libieStats.hunger < 35 ? "libie 餓了，圍著食碗喵喵叫"
    : p.libieStats.litter < 35 ? "貓砂盆該鏟了"
      : p.libieStats.coat < 40 ? "長毛有點打結，要梳梳"
        : p.libieStats.mood < 40 ? "libie 想玩，逗逗牠吧"
          : "libie 尾巴搖搖，心情不錯";
  return (
    <>
      <Tabs label="種類" value={list.id} onChange={p.setWish} items={WISHES.map((w) => [w.id, w.label] as const)} />
      <div className="mb-2">
        <Grid cols={2}>
          <Tile label="冰箱" sub="食物" onClick={() => p.openPanel("fridge")} />
          <Tile label="冰箱日曆" sub="兩人行程" onClick={() => p.openPanel("calendar")} />
          <Tile label="一周菜譜" sub="小團同步" onClick={() => p.openPanel("recipes")} />
          <Tile label="特價遊戲" sub="AUD 價格" onClick={() => p.openPanel("deals")} />
        </Grid>
      </div>
      <div className="min-h-[170px]">
        <Picks>
          {list.wishes.flatMap(([both, one]) => {
            const id = p.onlyOne ? one : both;
            if (!id) return [];
            const face = faceOf({ deed: id });
            return [
              <Pick
                key={id}
                icon={DEEDS[both][1]}
                label={p.onlyOne ? face.label : DEEDS[both][0]}
                tint={face.tint}
                on={p.onlyOne ? false : p.isOn(both)}
                onClick={() => p.runDeed(id)}
              />,
            ];
          })}
        </Picks>
        {list.id === "body" && (
          <div className="mt-2">
            <SettingRow label="運動強度">
              <Segments
                label="運動強度"
                options={[[1, "輕鬆"], [2, "標準"], [3, "高強度"]] as const}
                value={p.intensity}
                onChange={p.setIntensity}
              />
            </SettingRow>
          </div>
        )}
        {list.id === "cat" && <p className="mt-3 text-center text-[13px] text-dim">{catMsg}</p>}
      </div>
    </>
  );
}

export interface OutingPanelProps {
  out: boolean;
  atWork: boolean;
  doing: Doing | null;
  money: number;
  activeVehicle: OwnedVehicle | null;
  wageLabel: string;
  canClaim: boolean;
  claimWage: () => void;
  travelPicker: boolean;
  toggleTravelPicker: () => void;
  setPendingDest: (id: PlaceId) => void;
  goOut: (id: PlaceId) => void;
  goHome: () => void;
  openNpc: (id: string) => void;
  sections: ReactNode;
}

export function OutingPanel(p: OutingPanelProps) {
  const activePlace = p.out && p.doing?.kind === "outing" ? p.doing.place : null;
  const npcsHere = activePlace ? NPC_CONTACTS.filter((x) => x.id.startsWith(`npc-${activePlace}-`)) : [];
  return (
    <>
      <TownMapView
        active={activePlace}
        onGo={(id) => (id === "travel" ? p.toggleTravelPicker() : p.goOut(id))}
        onHome={p.goHome}
      />
      <Picks>
        {OUTINGS.map((o) => (
          <Pick
            key={o.id}
            icon={PLACE_ICON[o.label] ?? "door"}
            label={o.label}
            sub={o.id === "travel" ? "選目的地"
              : o.id === "carshop" ? (p.activeVehicle ? vehicleName(p.activeVehicle) : "買車")
                : o.id === "garden" ? "種菜養雞"
                  : o.id === "upstairs" ? "5房出租" : undefined}
            tint={PLACE_TINT[o.id]}
            on={activePlace === o.id}
            onClick={() => (o.id === "travel" ? p.toggleTravelPicker() : p.goOut(o.id))}
          />
        ))}
      </Picks>
      <div className="mt-2 grid gap-1.5">
        {(p.out || p.atWork) && <MainButton label="回小屋" onClick={p.goHome} />}
        <ListRow
          label={p.wageLabel}
          detail={`錢包 ${moneyText(p.money)}`}
          action={p.canClaim ? { label: "領工資", onClick: p.claimWage } : undefined}
        />
      </div>
      {npcsHere.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[13px] font-semibold text-dim">這裡的人，點名字打招呼、加微信好友</p>
          <div className="flex flex-wrap gap-1.5">
            {npcsHere.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-label={`和${x.name}聊天`}
                onClick={() => p.openNpc(x.id)}
                className="min-h-11 rounded-full bg-tile px-3.5 text-[14px] font-semibold"
              >
                {x.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {p.travelPicker && (
        <Section title="去旅遊 · 選目的地（每次天氣活動都不同）">
          <div className="grid grid-cols-2 gap-2">
            {DESTINATIONS.map((dest) => (
              <button
                key={dest.id}
                type="button"
                aria-label={`去${dest.label}旅遊，旅費 ${dest.fee} 元`}
                onClick={() => p.setPendingDest(dest.id)}
                className="rounded-2xl bg-tile px-3 py-2.5 text-left"
              >
                <span className="block text-sm font-semibold">{dest.label} · 旅費 ${dest.fee}</span>
                <span className="block text-[13px] text-dim">{dest.blurb}</span>
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[13px] text-dim">選好目的地在地圖下方選走路、坐車或開車；拍照打卡、買紀念品帶回家。</p>
        </Section>
      )}
      {p.sections}
    </>
  );
}

export interface RunningRow {
  key: string;
  label: string;
  detail?: string;
  end?: { label: string; onClick: () => void };
}

export interface StatusPanelProps {
  sick: boolean;
  takeMedicine: () => void;
  stats: { energy: number; hunger: number; clean: number; mood: number };
  money: number;
  isWorkday: boolean;
  wageClaimed: boolean;
  dailyWage: number;
  canClaim: boolean;
  claimWage: () => void;
  running: readonly RunningRow[];
  residenceName: string;
  ownedCount: number;
  activeVehicle: OwnedVehicle | null;
  souvenirCount: number;
  plantedCount: number;
  basketCount: number;
  chickenCount: number;
  rain: boolean;
  golden: number;
  toggleRain: () => void;
  runDeed: (id: DeedId) => void;
  drinkLatte: () => void;
  deepSleep: () => void;
  wakeUp: (who: Who) => void;
  openPanel: (id: PanelId) => void;
  onMiniGameWin: (reward: number, perfect: boolean) => void;
}

export function StatusPanel(p: StatusPanelProps) {
  const wageDetail = !p.isWorkday ? "週末沒有工資" : p.wageClaimed ? "今天的工資到帳了" : `今天的工資 $${p.dailyWage}`;
  const carLine = p.activeVehicle
    ? `座駕：${vehicleName(p.activeVehicle)} 車牌 ${p.activeVehicle.plate} · ${energyLabel(p.activeVehicle)} ${Math.round(p.activeVehicle.energy)}% · 清潔 ${Math.round(p.activeVehicle.clean)}%，停在家門口`
    : "還沒有車，去車行買轎車、SUV、小電車或電瓶車";
  return (
    <>
      {p.sick && <div className="mb-2"><MainButton label="喝茶吃藥，休息一下" onClick={p.takeMedicine} /></div>}
      <MeterRow label="精力" value={p.stats.energy} color="#e0b341" help={{ label: "小睡", onClick: () => p.runDeed("nap") }} />
      <MeterRow label="飽腹" value={p.stats.hunger} color="#d98452" help={{ label: "吃飯", onClick: () => p.runDeed("eat") }} />
      <MeterRow label="清潔" value={p.stats.clean} color="#5a9fbb" help={{ label: "洗澡", onClick: () => p.runDeed("shower") }} />
      <MeterRow label="心情" value={p.stats.mood} color="#d3829b" help={{ label: "摸 libie", onClick: () => p.runDeed("pet") }} />
      <div className="mt-2 grid gap-1.5">
        <ListRow label={`錢包 $${p.money}`} detail={wageDetail} action={p.canClaim ? { label: "領工資", onClick: p.claimWage } : undefined} />
        {p.running.map((r) => (
          <ListRow
            key={r.key}
            label={r.label}
            detail={r.detail}
            action={r.end && { label: r.end.label, tone: "end", aria: `${r.end.label}：${r.label}`, onClick: r.end.onClick }}
          />
        ))}
      </div>
      <div className="mt-3">
        <Grid cols={4}>
          <Tile label="喝咖啡" onClick={p.drinkLatte} />
          <Tile label="深睡" onClick={p.deepSleep} />
          <Tile label="小團起床" onClick={() => p.wakeUp("tuan")} />
          <Tile label="小鼠起床" onClick={() => p.wakeUp("shu")} />
          <Tile label="錢包明細" onClick={() => p.openPanel("wallet")} />
          <Tile label="更多" onClick={() => p.openPanel("more")} />
          <Tile label="控制台" onClick={() => p.openPanel("console")} />
          <Tile label="看家裡" onClick={() => p.openPanel("rooms")} />
        </Grid>
        <p className="mt-2 text-[13px] text-dim">
          現在住所：{p.residenceName}{p.ownedCount > 0 ? `（名下 ${p.ownedCount} 間房，去地產商切換住所）` : ""}
        </p>
        <p className="mt-1 text-[13px] text-dim">
          {carLine}
          {p.souvenirCount > 0 ? ` · 紀念品收藏 ${p.souvenirCount} 件` : ""}
          {` · 後花園 ${p.plantedCount}/6 畦種著，籃子 ${p.basketCount} 件，雞 ${p.chickenCount} 隻`}
        </p>
        <WeatherAndJournal rain={p.rain} golden={p.golden} onToggleRain={p.toggleRain} />
        <CozyMiniGame onWin={p.onMiniGameWin} />
        <MilestonesSection
          money={p.money}
          ownedHouses={p.ownedCount}
          hasCar={Boolean(p.activeVehicle)}
          planted={p.plantedCount}
          souvenirs={p.souvenirCount}
        />
      </div>
    </>
  );
}

export interface MorePanelProps {
  noticeCount: number;
  openPanel: (id: PanelId) => void;
  openPhone: () => void;
  runTv: () => void;
}

export function MorePanel({ noticeCount, openPanel, openPhone, runTv }: MorePanelProps) {
  const items: [string, () => void][] = [
    ["libie", () => openPanel("libie")], ["出門", () => openPanel("outing")],
    ["看家裡", () => openPanel("rooms")], ["日曆", () => openPanel("calendar")],
    ["菜譜", () => openPanel("recipes")], ["電腦", () => openPanel("pc")],
    ["手機", openPhone], ["電視", runTv],
    ["掃拖機", () => openPanel("vacuum")], ["洗衣機", () => openPanel("laundry")],
    ["衣櫃", () => openPanel("wardrobe")], ["換衣服", () => openPanel("clothes")],
    ["冰箱", () => openPanel("fridge")], ["微波爐", () => openPanel("microwave")],
    ["養生", () => openPanel("wellness")], ["健身", () => openPanel("fitness")],
    ["圓沙發", () => openPanel("roundSofa")], ["待售", () => openPanel("sale")],
    ["二樓出租", () => openPanel("rental")], ["錢包", () => openPanel("wallet")],
    ["通知", () => openPanel("notices")], ["控制台", () => openPanel("console")],
  ];
  return (
    <Grid cols={5}>
      {items.map(([label, run]) => (
        <Tile
          key={label}
          label={label}
          onClick={run}
          aria={label === "通知" ? `通知中心，${noticeCount} 則` : label === "控制台" ? "eclipse 控制台" : label}
        />
      ))}
    </Grid>
  );
}

export interface RoomsPanelProps {
  focus: Focus3D;
  controlWho: Who;
  out: boolean;
  decorating: boolean;
  homeTheme: HomeThemeId;
  pickHomeTheme: (id: HomeThemeId) => void;
  closePanel: () => void;
  lookAt: (f: Focus3D) => void;
  requestFollow: () => void;
  setPureView: (v: boolean) => void;
  toggleDecorating: () => void;
  tcmSection: ReactNode;
}

export function RoomsPanel(p: RoomsPanelProps) {
  return (
    <>
      <Section title="看家裡">
        <Grid cols={4}>
          <Tile label="全屋" on={p.focus === "all"} onClick={() => { p.closePanel(); p.lookAt("all"); }} />
          {HOME_ROOMS.map((r) => (
            <Tile key={r.id} label={r.label} on={p.focus === r.id} onClick={() => { p.closePanel(); p.lookAt(r.id as Focus3D); }} />
          ))}
          <Tile label={`回${NAME[p.controlWho]}`} tone="main" onClick={() => { p.closePanel(); p.requestFollow(); }} />
          <Tile label="沉浸純享" onClick={() => { p.closePanel(); p.setPureView(true); }} />
          {!p.out && <Tile label="自由裝修" on={p.decorating} onClick={() => { p.closePanel(); p.toggleDecorating(); }} />}
        </Grid>
      </Section>
      <HomeThemePicker value={p.homeTheme} onChange={p.pickHomeTheme} />
      {p.tcmSection}
    </>
  );
}
