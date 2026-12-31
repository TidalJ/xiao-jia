/* ------------------------------------------------------------------ */
/* Yuesao (Postpartum Caregiver) Domain Hook: interviews, hire & pay. */
/* ------------------------------------------------------------------ */

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { localNow } from "../homeClock";
import { pickLine } from "../homeConstants";
import { unlockAudio } from "../../sound";
import { YUESAO_QUESTIONS, interviewIntro, yuesaoById, type YuesaoCandidate } from "../../yuesao";

export interface YuesaoState {
  hiredId: string;
  interviewId: string;
  hiredAt: number;
  lastPaidDay: string;
}

export interface YuesaoHookInput {
  yuesao: YuesaoState;
  setYuesao: Dispatch<SetStateAction<YuesaoState>>;
  out: boolean;
  goHome: () => void;
  spend: (amount: number, label: string, place?: string, who?: string) => boolean;
  say: (text: string) => void;
  bump: (patch: { mood?: number; energy?: number }) => void;
  showSpeech: (
    speaker: string, text: string, pitch: number, color: string,
    emotion?: "happy" | "calm" | "cry" | "affection", rate?: number,
  ) => void;
  shuSays: (text: string) => void;
  tuanSays: (text: string) => void;
}

export function useYuesao(ctx: YuesaoHookInput) {
  const [yuesaoAsked, setYuesaoAsked] = useState<Record<string, number[]>>({});

  const yuesaoSays = (c: YuesaoCandidate, text: string) =>
    ctx.showSpeech(c.name, text, 1.02 + (c.seed % 5) * 0.05, "#7a5a3a", "calm", 0.95);

  const startInterview = (c: YuesaoCandidate) => {
    unlockAudio();
    ctx.setYuesao((y) => ({ ...y, interviewId: c.id }));
    if (ctx.out) ctx.goHome();
    ctx.say(interviewIntro(c));
    window.setTimeout(() => yuesaoSays(c, pickLine(`ys-hello-${c.id}`, [
      `小團小鼠你們好，我是${c.name}，做月嫂${c.years}年了，帶過${c.babies}個寶寶。`,
      `你們好，我是${c.name}。${c.resume}`,
    ])), 2500);
  };

  const askYuesao = (c: YuesaoCandidate, qi: number) => {
    unlockAudio();
    setYuesaoAsked((m) => ({ ...m, [c.id]: [...new Set([...(m[c.id] ?? []), qi])] }));
    if (qi % 2 === 0) ctx.shuSays(YUESAO_QUESTIONS[qi]!);
    else ctx.tuanSays(YUESAO_QUESTIONS[qi]!);
    window.setTimeout(() => yuesaoSays(c, c.answers[qi]!), 3200);
  };

  const hireYuesao = (c: YuesaoCandidate) => {
    unlockAudio();
    if (!ctx.spend(c.wage, `月嫂${c.name}工資（第一天）`, "家裡", "小團小鼠")) return;
    ctx.setYuesao({ hiredId: c.id, interviewId: "", hiredAt: Date.now(), lastPaidDay: localNow().dateKey });
    ctx.say(
      `${c.name}錄用啦！她來家裡照顧小鼠和寶寶：做月子餐、抱寶寶哄睡、換尿布、洗澡，`
      + `工資 $${c.wage}/天從錢包扣。${c.personality}，小鼠好好坐月子`,
    );
    yuesaoSays(c, pickLine(`ys-hired-${c.id}`, [
      "謝謝你們信任我，我一定把小鼠和寶寶照顧好。先給小鼠燉碗湯去。",
      "放心交給我吧，寶寶我來抱，小鼠好好休息坐月子。",
    ]));
    ctx.bump({ mood: 12, energy: 6 });
  };

  const fireYuesao = () => {
    const c = yuesaoById(ctx.yuesao.hiredId);
    ctx.setYuesao((y) => ({ ...y, hiredId: "", interviewId: "" }));
    if (c) {
      ctx.say(`${c.name}的月嫂工作結束啦，謝謝她的照顧。可以再面試其他月嫂換人`);
      yuesaoSays(c, "寶寶長得很好，小鼠也恢復了。我走啦，你們一家好好過日子。");
    }
  };

  const endInterview = () => {
    const c = yuesaoById(ctx.yuesao.interviewId);
    ctx.setYuesao((y) => ({ ...y, interviewId: "" }));
    if (c) ctx.say(`${c.name}面試結束先回去啦，想好了再錄用，或者看看其他候選人`);
  };

  useEffect(() => {
    const c = yuesaoById(ctx.yuesao.hiredId);
    if (!c) return;
    const today = localNow().dateKey;
    if (ctx.yuesao.lastPaidDay && ctx.yuesao.lastPaidDay !== today) {
      if (ctx.spend(c.wage, `月嫂${c.name}工資（今天）`, "家裡", "小團小鼠")) {
        ctx.setYuesao((y) => ({ ...y, lastPaidDay: today }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.yuesao.hiredId]);

  return { yuesaoAsked, yuesaoSays, startInterview, askYuesao, hireYuesao, fireYuesao, endInterview };
}
