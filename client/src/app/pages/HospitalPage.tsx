import { Section } from "../../HomeUI";
import { babyItemById } from "../../babyshop";
import {
  babyAgeLabel, babyAgeNow, babyStage, bellyStageLabel, genderLabel, sleepPlace, SLEEP_RULE,
  personalityById, weekNote, type PregnancyState,
} from "../../pregnancy";
import {
  GIFTS, GIRLS, TALK_OPTIONS, girlById, grandchildMonths, type RomanceState,
} from "../../romance";
import type { PlaceId } from "../../sceneTypes";

export interface HospitalPageProps {
  pregnancy: PregnancyState;
  babyItemIds: string[];
  romance: RomanceState;
  testWaiting: boolean;
  pregnancyTest: () => void;
  doUltrasound: () => void;
  doCheckup: () => void;
  doParentClass: () => void;
  doDelivery: () => void;
  careBaby: () => void;
  hospitalStep: (step: string) => void;
  celebrateMilestone: (months: number) => void;
  goUpstairs: () => void;
  meetGirl: (id: string) => void;
  romanceDate: (place: PlaceId, label: string) => void;
  romanceGift: (id: string) => void;
  romanceTalk: (id: string, line: string) => void;
  meetParents: () => void;
  confess: () => void;
  propose: () => void;
  welcomeGrandchild: () => void;
  holdGrandchild: () => void;
  stayWardNight: () => void;
  dischargeHome: () => void;
}

function RomanceBlock(props: HospitalPageProps) {
  const { romance } = props;
  const girl = romance.girlId ? girlById(romance.girlId) : null;
  return (
    <div className="mt-3 rounded-2xl bg-tile p-3">
      <p className="mb-1 text-sm font-bold">小小團的戀愛（女生有自己的意願，不強迫）</p>
      {romance.stage === "none" && (
        <>
          <p className="mb-2 text-sm">認識一位女生，慢慢相處：</p>
          <div className="grid grid-cols-2 gap-2">
            {GIRLS.filter((g) => !romance.rejectedIds.includes(g.id)).map((g) => (
              <button
                key={g.id} type="button" aria-label={`認識${g.name}，${g.job}，${g.personality}`}
                onClick={() => props.meetGirl(g.id)}
                className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep"
              >
                {g.name} · {g.job}
              </button>
            ))}
          </div>
          {romance.rejectedIds.length > 0 && (
            <p className="mt-2 text-sm">被禮貌拒絕過也沒關係，爸媽陪著，再認識別人。</p>
          )}
        </>
      )}
      {girl && romance.stage !== "none" && (
        <RomanceActiveBlock romance={romance} girl={girl} props={props} />
      )}
    </div>
  );
}

function RomanceActiveBlock({
  romance, girl, props,
}: {
  romance: RomanceState; girl: NonNullable<ReturnType<typeof girlById>>; props: HospitalPageProps;
}) {
  return (
    <>
      <p className="mb-2 text-sm">
        {romance.stage === "married" ? `已和${girl.name}結婚成家，住二樓。`
          : romance.stage === "dating" ? `和${girl.name}戀愛中（${girl.personality}）`
          : `正在認識${girl.name}（${girl.age} 歲，${girl.job}，${girl.personality}）`}
        {romance.stage !== "married" && ` · 好感度 ${romance.affection}/100 · 約會 ${romance.dates} 次`}
      </p>
      {romance.stage !== "married" && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" aria-label="約會去公園" onClick={() => props.romanceDate("play", "公園")}
              className="min-h-11 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">約會·公園</button>
            <button type="button" aria-label="約會去後花園" onClick={() => props.romanceDate("garden", "後花園")}
              className="min-h-11 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">約會·後花園</button>
            <button type="button" aria-label="約會去超市買菜做飯" onClick={() => props.romanceDate("market", "超市")}
              className="min-h-11 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">約會·超市</button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {GIFTS.map((gift) => (
              <button key={gift.id} type="button" aria-label={`送${girl.name}${gift.name}，${gift.cost} 元`}
                onClick={() => props.romanceGift(gift.id)}
                className="min-h-11 rounded-full bg-tile px-2 text-sm font-semibold">送{gift.name} ${gift.cost}</button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {TALK_OPTIONS.map((o) => (
              <button key={o.id} type="button" aria-label={`說話：${o.label}`} onClick={() => props.romanceTalk(o.id, o.line)}
                className="min-h-11 rounded-full bg-tile px-2 text-sm font-semibold">{o.label}</button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" aria-label="帶她回家見家長" onClick={props.meetParents}
              className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">見家長</button>
            {romance.stage === "knowing" ? (
              <button type="button" aria-label={`向${girl.name}表白，她可以答應或拒絕`} onClick={props.confess}
                className="min-h-11 rounded-full bg-[#a83a5a] px-3 text-sm font-bold text-white">表白</button>
            ) : (
              <button type="button" aria-label={`向${girl.name}求婚，她可以答應或拒絕`} onClick={props.propose}
                className="min-h-11 rounded-full bg-[#a83a5a] px-3 text-sm font-bold text-white">求婚</button>
            )}
          </div>
        </>
      )}
      {romance.stage === "married" && romance.grandchildBornAt === 0 && (
        <button type="button" aria-label="迎接孫輩，小小團和伴侶的孩子出生" onClick={props.welcomeGrandchild}
          className="min-h-11 w-full rounded-full bg-[#a83a5a] px-3 text-sm font-bold text-white">
          {romance.grandchildDueAt ? "孫輩出生啦" : "伴侶懷孕，迎接孫輩"}
        </button>
      )}
      {romance.grandchildBornAt > 0 && (
        <>
          <p className="mb-2 text-sm">
            孫輩{romance.grandchildName} {babyAgeLabel(grandchildMonths(romance))}，也會長大；小鼠小团是爺爺奶奶。
          </p>
          <button type="button" aria-label="爺爺奶奶抱孫照顧" onClick={props.holdGrandchild}
            className="min-h-11 w-full rounded-full bg-[#e8a0a8] px-3 text-sm font-bold text-white">爺爺奶奶抱孫</button>
        </>
      )}
    </>
  );
}

function PregnancyStatusHeader({
  pregnancy, months, babyItemIds,
}: {
  pregnancy: PregnancyState; months: number; babyItemIds: string[];
}) {
  const stage = babyStage(months);
  return (
    <>
      {pregnancy.stage === "none" && (
        <p className="mb-2 text-sm text-dim">
          候診區有其他懷孕的媽媽和家人。驗孕隨機成功或沒成功：兩條線開心抱抱，一條線小團會安慰小鼠，可以再試。
          {pregnancy.lastTest === "negative" && `上次驗孕一條線沒懷上（已驗 ${pregnancy.testAttempts} 次），肚子沒有變化，慢慢來。`}
          {pregnancy.lastTest === "positive" && "上次驗孕兩條線成功啦。"}
        </p>
      )}
      {pregnancy.stage === "pregnant" && (
        <>
          <p className="mb-1 text-sm">
            小鼠懷孕 <span className="font-bold">{pregnancy.weeks} 週</span>
            {pregnancy.genderRevealed ? ` · ${genderLabel(pregnancy.gender)}` : " · B超揭曉性別"}
            {` · 產檢 ${pregnancy.checkups} 次`}{pregnancy.classDone ? " · 已上課" : ""}
          </p>
          <div className="mb-2 h-2.5 overflow-hidden rounded-full bg-tile" role="progressbar"
            aria-label={`懷孕進度 ${pregnancy.weeks} 週`} aria-valuenow={pregnancy.weeks} aria-valuemin={0} aria-valuemax={40}>
            <div className="h-full rounded-full bg-[#e8a0a8]" style={{ width: `${Math.min(100, pregnancy.weeks / 40 * 100)}%` }} />
          </div>
          <p className="mb-2 text-[13px] text-dim">
            {bellyStageLabel(pregnancy.weeks)} · {weekNote(pregnancy.weeks)}。衣服跟著肚子，生產後肚子恢復。
          </p>
        </>
      )}
      {pregnancy.stage === "born" && (
        <p className="mb-2 text-sm">
          小小團現在 <span className="text-base font-black text-[#a83a5a]">{babyAgeLabel(months)}</span>
          <span className="font-bold"> · {stage.label}階段</span>：{genderLabel(pregnancy.gender)}，
          性格「{personalityById(pregnancy.personality).label}」——{personalityById(pregnancy.personality).desc}。
          {stage.line}。照顧方式：{stage.care}。小鼠小團保持現在的樣子，只有寶寶長大：現實 1 小時長 1 個月，兩邊同步同一個年齡。
          {babyItemIds.length > 0 && `家裡有母嬰店買的：${babyItemIds.map((id) => babyItemById(id)?.name).filter(Boolean).join("、")}。`}
          <br />小小團現在晚上睡：<span className="font-bold">{sleepPlace(months).label}</span>。{SLEEP_RULE}。
          {babyItemIds.includes("baby-crib")
            ? "實木嬰兒床已擺在主臥大床旁邊，木色床身有「實木嬰兒床」名牌。"
            : "還沒買實木嬰兒床時先用白色嬰兒床，母嬰店買了就換成主臥的實木床。"}
        </p>
      )}
    </>
  );
}

export function HospitalPage(props: HospitalPageProps) {
  const { pregnancy, babyItemIds, testWaiting } = props;
  const months = babyAgeNow(pregnancy);
  const stage = babyStage(months);
  return (
    <Section title="醫院婦產科">
      <PregnancyStatusHeader pregnancy={pregnancy} months={months} babyItemIds={babyItemIds} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-label="驗孕隨機結果" disabled={testWaiting} onClick={props.pregnancyTest}
          className="min-h-11 rounded-full bg-[#e8a0a8] px-3 text-sm font-bold text-white disabled:opacity-60">
          {testWaiting ? "等驗孕結果…" : "驗孕（隨機）"}
        </button>
        <button type="button" aria-label="B超醫生說結果" onClick={props.doUltrasound}
          className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">B超醫生說結果</button>
        <button type="button" aria-label="產檢推進週數" onClick={props.doCheckup}
          className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">產檢（週數+8）</button>
        <button type="button" aria-label="上課老師講課學照顧寶寶" onClick={props.doParentClass}
          className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">上課老師講課</button>
        <button type="button" aria-label="去產房生產" onClick={props.doDelivery}
          className="min-h-11 rounded-full bg-[#a03a4a] px-3 text-sm font-bold text-white">產房生產</button>
        {pregnancy.stage === "born" ? (
          <button type="button" aria-label={`照顧寶寶，${stage.care}`} onClick={props.careBaby}
            className="min-h-11 rounded-full bg-[#e8a0a8] px-3 text-sm font-bold text-white">照顧寶寶（長大一個月）</button>
        ) : (
          <button type="button" aria-label="去嬰兒房看寶寶" onClick={() => props.hospitalStep("nursery")}
            className="min-h-11 rounded-full bg-tile px-3 text-sm font-semibold">嬰兒房看寶寶</button>
        )}
      </div>
      {pregnancy.stage === "born" && months >= 48 && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" aria-label="慶祝小小團人生大事，全家對話慶祝" onClick={() => props.celebrateMilestone(months)}
            className="min-h-11 rounded-full bg-[#a83a5a] px-3 text-sm font-bold text-white">慶祝人生大事</button>
          <button type="button" aria-label="去二樓看看小小團成家後的生活" disabled={months < 300} onClick={props.goUpstairs}
            className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep disabled:opacity-50">
            {months >= 300 ? "去二樓看她成家" : "成家後住二樓"}
          </button>
        </div>
      )}
      {pregnancy.stage === "born" && months >= 216 && <RomanceBlock {...props} />}
      {pregnancy.stage === "born" && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" aria-label="住院一晚，產後病房陪床，護士查房送餐" onClick={props.stayWardNight}
            className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">住院一晚（陪床）</button>
          <button type="button" aria-label="第二天抱寶寶出院回家" onClick={props.dischargeHome}
            className="min-h-11 rounded-full bg-[#a03a4a] px-3 text-sm font-bold text-white">抱寶寶出院回家</button>
        </div>
      )}
    </Section>
  );
}
