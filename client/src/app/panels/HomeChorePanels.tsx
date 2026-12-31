/* ------------------------------------------------------------------ */
/* Home Chore Sheet Panels: Wardrobe, Laundry Machine & Robot Vacuum. */
/* ------------------------------------------------------------------ */

import { Grid, Progress, Section, Tile } from "../../HomeUI";
import type { VacuumState } from "../../House3D";
import { ROOM_LABEL } from "../../plan";
import { NAME } from "../../scenes";
import { SLOT_LABEL, SUPPLIES, comboLabel, itemsFor, type Person, type Slot, type WearItem, type WornCombo } from "../../wardrobe";
import { LAUNDRY_LOAD, VACUUM_ROOMS } from "../homeConstants";
import type { LaundryStage } from "../hooks/useLaundry";

export interface WardrobePanelProps {
  wornCombo: Record<Person, WornCombo>;
  ownedIds: string[];
  lookActive: Record<Person, boolean>;
  handPickedDistinct: (p: Person) => boolean;
  wearItem: (person: Person, item: WearItem) => void;
  setAutoOutfit: (person: Person) => void;
  supplies: Record<string, number>;
  useSupply: (id: string) => void;
  goMarket: () => void;
}

export function WardrobePanel(p: WardrobePanelProps) {
  return (
    <>
      {(["shu", "tuan"] as const).map((person) => (
        <Section key={person} title={`${NAME[person]}的衣櫃 · 現在穿：${comboLabel(p.wornCombo[person])}`}>
          {(["dress", "outer", "top", "bottom", "shoes", "jewelry", "under"] as Slot[]).map((slot) => {
            const items = itemsFor(person, p.ownedIds).filter((x) => x.slot === slot);
            if (!items.length) return null;
            return (
              <div key={slot} className="mb-2">
                <p className="mb-1 text-[13px] font-semibold text-dim">{SLOT_LABEL[slot]}（可疊穿）</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${NAME[person]}${SLOT_LABEL[slot]}`}>
                  {items.map((item) => (
                    <button
                      key={item.id} type="button" aria-label={`${NAME[person]}穿${item.name}`}
                      aria-pressed={p.wornCombo[person][slot] === item.id} onClick={() => p.wearItem(person, item)}
                      className={`flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm ${p.wornCombo[person][slot] === item.id ? "bg-sage font-semibold text-white" : "bg-tile text-ink"}`}
                    >
                      <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: item.color }} />
                      {item.name}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <Tile label="自動換" on={!p.handPickedDistinct(person) && !p.lookActive[person]} onClick={() => p.setAutoOutfit(person)} />
        </Section>
      ))}
      <Section title="生活用品用量">
        {SUPPLIES.map((supply) => {
          const level = p.supplies[supply.id] ?? 0;
          return (
            <div key={supply.id} className="mb-2 flex items-center gap-2">
              <span className="w-24 shrink-0 text-sm">{supply.name}</span>
              <span className="h-3 flex-1 overflow-hidden rounded-full bg-tile" role="img" aria-label={`${supply.name}剩 ${level}%`}>
                <span className="block h-full rounded-full" style={{ width: `${level}%`, background: level <= 0 ? "#b34f38" : level <= 20 ? "#e08a4c" : "#61805a" }} />
              </span>
              <span className="w-16 shrink-0 text-sm text-dim">{level <= 0 ? "用完了" : `${level}%`}</span>
              <button
                type="button" aria-label={`${supply.use}，用${supply.name}`} onClick={() => p.useSupply(supply.id)}
                className="min-h-11 shrink-0 rounded-full bg-tile px-3 text-sm font-semibold"
              >
                {supply.use}
              </button>
            </div>
          );
        })}
        <p className="text-sm text-dim">用量減少到用完會提醒，去超市買補充。</p>
        <Tile wide tone="main" label="去超市買生活用品" onClick={p.goMarket} />
      </Section>
    </>
  );
}

export interface LaundryPanelProps {
  laundry: LaundryStage;
  laundryMin: number;
  laundryTotal: number;
  laundryRunning: boolean;
  laundryFree: boolean;
  laundryText: Record<LaundryStage, string>;
  dirtyCount: number;
  onLoad: () => void;
  onOpenWardrobe: () => void;
  onStartWash: () => void;
  onStopLaundry: () => void;
  onHang: () => void;
  onStartDry: () => void;
}

export function LaundryPanel(p: LaundryPanelProps) {
  const hintMsg = p.laundryFree && p.dirtyCount > 16
    ? `髒衣籃 ${p.dirtyCount} 件（堆疊上限 24 件），堆滿溢出來了，先洗一機（${LAUNDRY_LOAD} 件）`
    : p.laundryFree && p.dirtyCount < LAUNDRY_LOAD
      ? `髒衣籃 ${p.dirtyCount} 件，滿 ${LAUNDRY_LOAD} 件再洗`
      : p.laundryText[p.laundry];
  return (
    <>
      <p className="mb-3 text-[14px] leading-relaxed text-dim">{hintMsg}</p>
      {p.laundryRunning && <div className="mb-3"><Progress value={Math.min(1, p.laundryMin / p.laundryTotal)} /></div>}
      {p.laundryFree && (
        <Grid cols={2}>
          <Tile tone="main" label="衣服放進去" disabled={p.dirtyCount < LAUNDRY_LOAD} onClick={p.onLoad} />
          <Tile label="打開衣櫃" onClick={p.onOpenWardrobe} />
        </Grid>
      )}
      {p.laundry === "open" && (
        <Grid cols={2}>
          <Tile tone="main" label="關門開始洗" onClick={p.onStartWash} />
          <Tile label="先不洗" onClick={p.onStopLaundry} />
        </Grid>
      )}
      {p.laundry === "done" && <Tile wide tone="main" label="晾到陽台" onClick={p.onHang} />}
      {p.laundry === "hanging" && <Tile wide tone="main" label="開始晾乾" onClick={p.onStartDry} />}
      {p.laundryRunning && <p className="text-[13px] text-dim">關掉這頁也會繼續，好了會通知。計時為加速演示。</p>}
    </>
  );
}

export interface VacuumPanelProps {
  vacuum: VacuumState;
  onClean: () => void;
  onPause: () => void;
  onDock: () => void;
  onSweep: (r: (typeof VACUUM_ROOMS)[number]) => void;
  onDrive: (dx: number, dz: number) => void;
}

export function VacuumPanel(p: VacuumPanelProps) {
  return (
    <>
      <Section>
        <Grid>
          <Tile label="開始清掃" tone={p.vacuum.mode === "cleaning" ? "plain" : "main"} onClick={p.onClean} />
          <Tile label="暫停" on={p.vacuum.mode === "paused"} onClick={p.onPause} />
          <Tile label="回充" on={p.vacuum.mode === "docked"} onClick={p.onDock} />
        </Grid>
      </Section>
      <Section title="選房間清掃">
        <Grid>
          {VACUUM_ROOMS.map((r) => (
            <Tile key={r.id} label={ROOM_LABEL[r.room]} on={p.vacuum.room === r.id && p.vacuum.mode === "cleaning"} onClick={() => p.onSweep(r)} />
          ))}
        </Grid>
      </Section>
      <Section title="方向遙控">
        <Grid cols={4}>
          <Tile icon="prev" label="" aria="掃拖機向左" onClick={() => p.onDrive(-0.9, 0)} />
          <Tile icon="up" label="" aria="掃拖機向前" onClick={() => p.onDrive(0, -0.9)} />
          <Tile icon="down" label="" aria="掃拖機向後" onClick={() => p.onDrive(0, 0.9)} />
          <Tile icon="next" label="" aria="掃拖機向右" onClick={() => p.onDrive(0.9, 0)} />
        </Grid>
      </Section>
    </>
  );
}
