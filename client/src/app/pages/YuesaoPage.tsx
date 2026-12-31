import { Section } from "../../HomeUI";
import {
  YUESAO_CANDIDATES, YUESAO_QUESTIONS, yuesaoById, type YuesaoCandidate,
} from "../../yuesao";

export interface YuesaoPageProps {
  hiredId: string | null;
  interviewId: string | null;
  askedMap: Record<string, number[]>;
  onReport: (c: YuesaoCandidate) => void;
  onFire: () => void;
  onStartInterview: (c: YuesaoCandidate) => void;
  onAsk: (c: YuesaoCandidate, qi: number) => void;
  onHire: (c: YuesaoCandidate) => void;
  onEndInterview: () => void;
}

function CandidateCard({
  c, isInterviewing, asked, onStartInterview, onAsk, onHire, onEndInterview,
}: {
  c: YuesaoCandidate; isInterviewing: boolean; asked: number[];
  onStartInterview: (c: YuesaoCandidate) => void;
  onAsk: (c: YuesaoCandidate, qi: number) => void;
  onHire: (c: YuesaoCandidate) => void;
  onEndInterview: () => void;
}) {
  return (
    <div className="rounded-2xl bg-tile px-3 py-2.5">
      <span className="block text-sm font-semibold">
        {c.name} · {c.age} 歲 · {c.years} 年經驗 · 帶過 {c.babies} 個寶寶 · ${c.wage}/天
      </span>
      <span className="block text-[13px] text-dim">{c.personality}。{c.resume}</span>
      <span className="mt-1 block text-[13px]">擅長：{c.skills.join("、")}</span>
      {!isInterviewing ? (
        <button
          type="button"
          aria-label={`請${c.name}來家裡面試`}
          onClick={() => onStartInterview(c)}
          className="mt-1.5 min-h-11 w-full rounded-full bg-sage px-2 text-sm font-semibold text-white"
        >
          請她來面試
        </button>
      ) : (
        <>
          <p className="mt-1.5 text-[13px] font-semibold text-sage-deep">
            {c.name}在客廳面試中，小團小鼠提問：
          </p>
          <div className="mt-1 grid gap-1.5">
            {YUESAO_QUESTIONS.map((q, qi) => (
              <button
                key={q}
                type="button"
                aria-label={`問${c.name}：${q}`}
                onClick={() => onAsk(c, qi)}
                className={`min-h-11 rounded-full px-3 text-left text-sm ${asked.includes(qi) ? "bg-sage-soft text-sage-deep" : "bg-white"}`}
              >
                {asked.includes(qi) ? "✓ " : ""}{q}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              aria-label={`錄用${c.name}做月嫂，工資每天 ${c.wage} 元`}
              onClick={() => onHire(c)}
              className="min-h-11 flex-1 rounded-full bg-[#a03a4a] px-2 text-sm font-bold text-white"
            >
              錄用{c.name}
            </button>
            <button
              type="button"
              aria-label={`結束${c.name}的面試，再看看其他人`}
              onClick={onEndInterview}
              className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold"
            >
              再看看其他人
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function YuesaoPage(props: YuesaoPageProps) {
  const hired = yuesaoById(props.hiredId);
  const interviewing = yuesaoById(props.interviewId);
  return (
    <Section title="招月嫂 · 面試選人">
      {hired ? (
        <>
          <p className="mb-2 text-sm">
            <span className="font-bold">{hired.name}</span> 正在家裡照顧小鼠和寶寶：做月子餐、抱寶寶哄睡、換尿布、洗澡。
            {hired.age} 歲，{hired.years} 年經驗，{hired.personality}，工資 ${hired.wage}/天（每天從錢包扣）。
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-label={`讓${hired.name}說說今天照顧得怎麼樣`}
              onClick={() => props.onReport(hired)}
              className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep"
            >
              聽{hired.name}匯報
            </button>
            <button
              type="button"
              aria-label={`辭退月嫂${hired.name}，換人面試`}
              onClick={props.onFire}
              className="min-h-11 rounded-full bg-coral-soft px-3 text-sm font-semibold text-coral"
            >
              辭退換人
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-2 text-sm text-dim">
            坐月子招個月嫂幫忙：點「請她來面試」，候選人來家裡客廳，小團小鼠看簡歷、提問，再選人錄用。工資按天從錢包扣，可以辭退換人。
          </p>
          <div className="grid gap-2">
            {YUESAO_CANDIDATES.map((c) => (
              <CandidateCard
                key={c.id}
                c={c}
                isInterviewing={interviewing?.id === c.id}
                asked={props.askedMap[c.id] ?? []}
                onStartInterview={props.onStartInterview}
                onAsk={props.onAsk}
                onHire={props.onHire}
                onEndInterview={props.onEndInterview}
              />
            ))}
          </div>
        </>
      )}
    </Section>
  );
}
