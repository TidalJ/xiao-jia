import { Section } from "../../HomeUI";
import {
  TCM_COURSE_VISITS, TCM_PATIENTS, TCM_STAGES, tcmCourseStage, tcmVisit,
  type TcmPatient,
} from "../../tcm";

export interface TcmPageProps {
  tcmWaiting: readonly TcmPatient[];
  tcmPatient: number;
  tcmStage: number;
  tcmVisits: Record<string, number>;
  curedNames: readonly string[];
  money: number;
  onSelectPatient: (idx: number) => void;
  onAdvance: (pt: TcmPatient, done: number, stageLines: string[]) => void;
  onGoTcm: () => void;
}

function buildStageLines(pt: TcmPatient, done: number, money: number, tcmStage: number): string[] {
  const visit = tcmVisit(pt, done);
  const total = visit.herbs.reduce((a, h) => a + h.grams, 0);
  return [
    `${pt.name}在候診區坐著等，叫號牌顯示下一位。`,
    `護士阿玲喊：「請${pt.name}進中醫診室！」${pt.name}站起來走進去。`,
    `陳醫師把脈：${pt.name}手放桌上脈枕，陳醫師三指搭手腕。${visit.pulse}，是${visit.constitution}。${visit.better ?? ""}`,
    `按體質開「${visit.formula}」，治療：${visit.treatment}。${done > 0 ? "和初診的藥方不一樣，已經調整過。" : "和別的病人不一樣。"}`,
    `${pt.name}拿著藥方回候診區坐著等，藥師小青在抓藥部幫忙抓藥材。`,
    `抓藥部抓藥稱藥：${visit.herbs.map((h) => `${h.name}${h.grams}克`).join("、")}，一副共${total}克，包成${pt.packet}。`,
    done + 1 >= TCM_COURSE_VISITS
      ? `${pt.name}付診金和藥錢 $${pt.fee} 取藥，收入 +$${pt.fee} 進小團小鼠錢包。陳醫師說完全好了，${pt.name}道謝離開，結案從候診名單除掉，新病人補上。`
      : `${pt.name}付診金和藥錢 $${pt.fee} 取藥，收入 +$${pt.fee} 進小團小鼠錢包，餘額變成 $${Math.round((tcmStage >= 6 ? money : money + pt.fee) * 10) / 10}。下次複診再看脈，體質會更好。`,
  ];
}

function TcmActiveCard({
  pt, done, tcmStage, money, onAdvance, onGoTcm,
}: {
  pt: TcmPatient; done: number; tcmStage: number; money: number;
  onAdvance: (pt: TcmPatient, done: number, stageLines: string[]) => void;
  onGoTcm: () => void;
}) {
  const visit = tcmVisit(pt, done);
  const stageLines = buildStageLines(pt, done, money, tcmStage);
  return (
    <div className="rounded-2xl bg-tile p-3">
      <p className="text-base font-semibold text-ink">
        {pt.name}：{visit.constitution}（療程：{tcmCourseStage(done)}，第 {Math.min(done + 1, TCM_COURSE_VISITS)}/{TCM_COURSE_VISITS} 次）
      </p>
      <ol className="mt-1 flex flex-wrap gap-1" aria-label="病人療程階段">
        {["初診", "複診好轉", "鞏固複診", "完全好結案"].map((stage, i) => (
          <li key={stage} aria-current={i === Math.min(done, 3) ? "step" : undefined}
            className={`rounded-full px-2 py-1 text-xs ${i === Math.min(done, 3) ? "bg-sage font-semibold text-white" : i < done ? "bg-sage-soft text-sage-deep" : "bg-white text-dim"}`}>
            {stage}
          </li>
        ))}
      </ol>
      <p className="text-sm text-dim">症狀：{visit.symptoms}。{visit.pulse}。</p>
      {visit.better && <p className="text-sm text-sage-deep">陳醫師：{visit.better}</p>}
      <p className="text-sm text-ink">藥方：{visit.formula}；治療：{visit.treatment}；診金藥費 ${pt.fee}</p>
      <div className="mt-2 flex flex-wrap gap-2" aria-label="藥材和份量">
        {visit.herbs.map((h) => (
          <span key={h.name} className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-sm text-ink">
            <span aria-hidden="true" className="inline-block rounded-full"
              style={{ width: 8 + h.grams / 3, height: 8 + h.grams / 3, background: h.color }} />
            {h.name} {h.grams}克
          </span>
        ))}
      </div>
      <ol className="mt-3 flex flex-wrap gap-1" aria-label="中醫院看診流程">
        {TCM_STAGES.map((stage, i) => (
          <li key={stage} aria-current={i === tcmStage ? "step" : undefined}
            className={`rounded-full px-2 py-1 text-xs ${i === tcmStage ? "bg-sage font-semibold text-white" : i < tcmStage ? "bg-sage-soft text-sage-deep" : "bg-white text-dim"}`}>
            {i + 1}. {stage}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-dim" role="status">{stageLines[tcmStage]}</p>
      {tcmStage >= 5 && (
        <div aria-hidden="true" className="mt-2 flex h-14 w-24 items-center justify-center rounded-md text-sm font-semibold text-ink shadow"
          style={{ background: pt.packetColor }}>{pt.name} · {visit.formula}</div>
      )}
      <p className="mt-2 text-sm text-dim">小團小鼠錢包餘額 ${money}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" className="min-h-11 flex-1 rounded-full bg-sage px-3 text-sm font-semibold text-white"
          aria-label={tcmStage >= 6 ? `${pt.name}下次複診` : `中醫院下一步：${TCM_STAGES[tcmStage + 1]}`}
          onClick={() => onAdvance(pt, done, stageLines)}>
          {tcmStage >= 6 ? "下一位病人" : `下一步：${TCM_STAGES[tcmStage + 1]}`}
        </button>
        <button type="button" className="min-h-11 rounded-full bg-white px-3 text-sm text-ink"
          aria-label="去中醫院" onClick={onGoTcm}>去中醫院</button>
      </div>
    </div>
  );
}

export function TcmPage(props: TcmPageProps) {
  const pt = props.tcmWaiting[Math.min(props.tcmPatient, props.tcmWaiting.length - 1)] ?? TCM_PATIENTS[0]!;
  const done = props.tcmVisits[pt.name] ?? 0;
  return (
    <Section title="中醫院">
      <p className="text-sm text-dim">
        獨立的中醫院：候診區等護士喊名字，進中醫診室把脈，拿藥方在候診區等抓藥，付錢進小團小鼠錢包。
        療程：初診 → 複診好轉（體質改善、藥方調整）→ 鞏固複診 → 完全好結案，病人道謝離開、從名單除掉，新病人補上候診。
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="中醫院候診名單">
        {props.tcmWaiting.map((item, i) => {
          const count = props.tcmVisits[item.name] ?? 0;
          const active = i === Math.min(props.tcmPatient, props.tcmWaiting.length - 1);
          return (
            <button key={item.name} type="button"
              aria-label={`病人${item.name}，${tcmVisit(item, count).constitution}，療程${tcmCourseStage(count)}`}
              onClick={() => props.onSelectPatient(i)}
              className={`min-h-11 rounded-full px-3 text-sm ${active ? "bg-sage text-white" : "bg-tile text-ink"}`}>
              {item.name} · {tcmCourseStage(count)}
            </button>
          );
        })}
      </div>
      {props.curedNames.length > 0 && (
        <p className="mt-1.5 text-[13px] text-sage-deep">
          已完全好結案：{props.curedNames.join("、")}（道謝離開，名單已更新）
        </p>
      )}
      <TcmActiveCard
        pt={pt}
        done={done}
        tcmStage={props.tcmStage}
        money={props.money}
        onAdvance={props.onAdvance}
        onGoTcm={props.onGoTcm}
      />
    </Section>
  );
}
