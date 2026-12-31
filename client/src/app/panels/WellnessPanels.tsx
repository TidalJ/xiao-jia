/* ------------------------------------------------------------------ */
/* Wellness & Soak Sheet Panels: Foot Soak, Cupping, Guasha, Acup.    */
/* ------------------------------------------------------------------ */

import { Grid, Progress, Section, Segments, SettingRow, Tile } from "../../HomeUI";
import { CUP_MARKS, CUP_PARTS, type CupPart } from "../../scenes";

export interface SoakState {
  kind: "foot" | "cupping" | "guasha" | "acupuncture";
  min: number;
}

export interface WellnessPanelProps {
  soaking: SoakState | null;
  soakDone: boolean;
  soakTotal: number;
  sweatAt: number;
  footTemp: "溫熱" | "熱" | "很熱";
  setFootTemp: (v: "溫熱" | "熱" | "很熱") => void;
  herbPack: "無" | "艾草" | "生薑";
  setHerbPack: (v: "無" | "艾草" | "生薑") => void;
  cupPart: CupPart;
  setCupPart: (v: CupPart) => void;
  cupCount: 3 | 5 | 7;
  setCupCount: (v: 3 | 5 | 7) => void;
  startWellness: (kind: "foot" | "cupping" | "guasha" | "acupuncture") => void;
  makeWellnessTea: () => void;
  endDoing: () => void;
}

export function WellnessPanel(p: WellnessPanelProps) {
  if (p.soaking) {
    const foot = p.soaking.kind === "foot";
    return (
      <>
        <Progress value={p.soaking.min / p.soakTotal} />
        <p className="my-3 text-[14px]">
          {foot
            ? p.soaking.min >= p.sweatAt ? "泡出汗啦，臉紅紅的" : "熱氣騰騰，慢慢泡"
            : p.soaking.kind === "guasha"
              ? p.soakDone ? "刮好了，紅紫痧痕慢慢顯出來，多喝溫水" : "刮痧板一下一下往下刮，紅紫痧痕慢慢顯出來"
              : p.soaking.kind === "acupuncture"
                ? p.soakDone ? "針都扎好了，留針休息，穴位有酸脹感" : "找準穴位，慢慢扎針，輕輕捻轉"
                : p.soakDone ? "罐取下了，每個罐印顏色不同，看看身體在說什麼" : "罐子一個個吸住，皮膚被吸起來，顏色慢慢變深"}
        </p>
        {p.soaking.kind === "cupping" && (
          <ul className="mb-3 space-y-1.5" aria-label="罐印顏色代表的問題">
            {CUP_MARKS.slice(0, p.cupCount).map((mark, i) => (
              <li key={mark.name} className="flex items-center gap-2.5 rounded-[10px] bg-tile px-3 py-2 text-[14px]">
                <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-white shadow" style={{ background: mark.color }} />
                <span className="font-semibold">第 {i + 1} 個罐 · {mark.name}</span>
                <span className="text-dim">{mark.meaning}</span>
              </li>
            ))}
          </ul>
        )}
        <Tile wide tone={p.soakDone ? "main" : "end"} label={p.soakDone ? "好了" : "結束"} onClick={p.endDoing} />
        <p className="mt-2 text-[13px] text-dim">計時為加速演示</p>
      </>
    );
  }
  return (
    <>
      <Section title="泡腳：水溫和藥包">
        <Grid>
          {(["溫熱", "熱", "很熱"] as const).map((temp) => (
            <Tile key={temp} label={temp} on={p.footTemp === temp} onClick={() => p.setFootTemp(temp)} />
          ))}
          {(["無", "艾草", "生薑"] as const).map((herb) => (
            <Tile key={herb} label={herb === "無" ? "不加藥包" : herb} on={p.herbPack === herb} onClick={() => p.setHerbPack(herb)} />
          ))}
        </Grid>
        <div className="mt-2"><Tile wide tone="main" label="泡腳 15 分鐘" onClick={() => p.startWellness("foot")} /></div>
      </Section>
      <Section title="拔罐：部位和個數">
        <Grid cols={4}>
          {CUP_PARTS.map((part) => <Tile key={part.id} label={part.label} on={p.cupPart === part.id} onClick={() => p.setCupPart(part.id)} />)}
        </Grid>
        <div className="mt-2">
          <Grid>
            {([3, 5, 7] as const).map((n) => <Tile key={n} label={`${n} 個罐`} on={p.cupCount === n} onClick={() => p.setCupCount(n)} />)}
          </Grid>
        </div>
        <div className="mt-2"><Tile wide tone="main" label="開始拔罐" onClick={() => p.startWellness("cupping")} /></div>
      </Section>
      <Section title="刮痧和針灸">
        <Grid>
          <Tile label="刮痧" sub="出痧排毒" onClick={() => p.startWellness("guasha")} />
          <Tile label="針灸" sub="穴位扎針" onClick={() => p.startWellness("acupuncture")} />
        </Grid>
        <p className="mt-2 text-[13px] leading-snug text-dim">
          刮痧：紅紫痧痕越深，淤堵越重。針灸穴位：大椎、肺俞、心俞、膈俞、腎俞，扎針後留針休息。
        </p>
      </Section>
      <Section title="養生茶">
        <Tile wide label="先燒水，泡紅棗枸杞菊花茶" onClick={p.makeWellnessTea} />
      </Section>
    </>
  );
}

export function SoakPanel(p: Omit<WellnessPanelProps, "startWellness" | "makeWellnessTea" | "endDoing">) {
  const foot = p.soaking?.kind === "foot";
  return (
    <>
      <Progress value={(p.soaking?.min ?? 0) / p.soakTotal} />
      <p className="my-2 text-[14px] text-dim">
        {!p.soaking ? "這次做完了"
          : foot ? (p.soaking.min >= p.sweatAt ? "泡出汗啦，臉紅紅的" : "熱氣騰騰，慢慢泡")
          : p.soaking.kind === "guasha" ? (p.soakDone ? "刮好了，紅紫痧痕慢慢顯出來，多喝溫水。痧痕越深，淤堵越重" : "刮痧板一下一下往下刮，紅紫痧痕慢慢顯出來")
          : p.soaking.kind === "acupuncture" ? (p.soakDone ? "針都扎好了，留針休息，穴位有酸脹感" : "找準大椎、肺俞、心俞、膈俞、腎俞，慢慢扎針，輕輕捻轉")
          : p.soakDone ? "罐取下了，每個罐印顏色不同，看看身體在說什麼" : "罐子一個個吸住，皮膚被吸起來，顏色慢慢變深"}
      </p>
      {foot ? (
        <>
          <SettingRow label="水溫"><Segments label="水溫" options={[["溫熱", "溫熱"], ["熱", "熱"], ["很熱", "很熱"]] as const} value={p.footTemp} onChange={p.setFootTemp} /></SettingRow>
          <SettingRow label="藥包"><Segments label="藥包" options={[["無", "不加"], ["艾草", "艾草"], ["生薑", "生薑"]] as const} value={p.herbPack} onChange={p.setHerbPack} /></SettingRow>
        </>
      ) : (
        <SettingRow label="部位"><Segments label="部位" options={CUP_PARTS.map((c) => [c.id, c.label] as const)} value={p.cupPart} onChange={p.setCupPart} /></SettingRow>
      )}
      {(!p.soaking || p.soaking.kind === "cupping") && (
        <>
          <SettingRow label="個數"><Segments label="罐的個數" options={[[3, "3 個"], [5, "5 個"], [7, "7 個"]] as const} value={p.cupCount} onChange={p.setCupCount} /></SettingRow>
          {p.soakDone && (
            <ul className="mt-2 grid gap-1.5" aria-label="罐印顏色代表的問題">
              {CUP_MARKS.slice(0, p.cupCount).map((mark) => (
                <li key={mark.name} className="flex min-h-11 items-center gap-2.5 rounded-[18px] bg-tile px-3 text-[14px]">
                  <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-white" style={{ background: mark.color }} />
                  <span className="font-semibold">{mark.name}</span>
                  <span className="text-dim">{mark.meaning}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
