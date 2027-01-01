/* ------------------------------------------------------------------ */
/* Hospital & Pregnancy Journey Domain Hook:                          */
/* pregnancyTest, ultrasound, checkup, parenting class, delivery,     */
/* postnatal ward night, and discharge home.                          */
/* ------------------------------------------------------------------ */

import { useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { localNow } from "../homeClock";
import { pickLine } from "../homeConstants";
import { savePhoto } from "../../photos";
import { PLACE_ACTS } from "../../placeActs";
import {
  bellyStageLabel, genderLabel, personalityById, randomGender, randomPersonality,
  randomTestResult, weekNote, type PregnancyState,
} from "../../pregnancy";
import type { ActorScene, PlaceId, Who } from "../../sceneTypes";
import { playBabyCoo, playBabyCry, unlockAudio } from "../../sound";

export interface OwnAction {
  label: string;
  scene: ActorScene;
  seconds?: number;
}

export interface HospitalHookInput {
  pregnancy: PregnancyState;
  updatePregnancy: (fn: (p: PregnancyState) => PregnancyState) => void;
  money: number;
  spend: (amount: number, label: string, place?: string, who?: string) => boolean;
  doThere: (place: PlaceId, step: number, keepTry?: boolean) => void;
  goHome: () => void;
  say: (text: string) => void;
  bump: (patch: { mood?: number; energy?: number }) => void;
  setOwn: Dispatch<SetStateAction<Partial<Record<Who, OwnAction>>>>;
  doctorSays: (text: string, emotion?: "happy" | "calm") => void;
  teacherSays: (text: string) => void;
  nurseSays: (text: string) => void;
  shuSays: (text: string, emotion?: "happy" | "cry" | "affection") => void;
  tuanSays: (text: string, emotion?: "happy" | "cry" | "affection") => void;
}

function runStep(ctx: HospitalHookInput, name: string) {
  const step = PLACE_ACTS.hospital.findIndex((a) => a.step === name);
  if (step >= 0) ctx.doThere("hospital", step, true);
}

function runPregnancyTest(
  ctx: HospitalHookInput,
  seqRef: MutableRefObject<number>,
  testWaiting: boolean,
  setTestWaiting: Dispatch<SetStateAction<boolean>>,
) {
  unlockAudio();
  if (testWaiting) return ctx.say("等一下，驗孕棒還在等結果……");
  if (ctx.pregnancy.stage === "pregnant") return ctx.say(`小鼠已經懷孕 ${ctx.pregnancy.weeks} 週啦，${bellyStageLabel(ctx.pregnancy.weeks)}，記得產檢`);
  if (ctx.pregnancy.stage === "born") { ctx.say("寶寶已經出生啦，去嬰兒房看寶寶吧"); runStep(ctx, "nursery"); return; }
  const seq = ++seqRef.current;
  setTestWaiting(true);
  runStep(ctx, "test");
  ctx.say("小鼠拿著驗孕棒等結果，小團握著她的手一起等……隨機結果，成功或沒成功都有可能");
  window.setTimeout(() => {
    setTestWaiting(false);
    if (seqRef.current !== seq) return;
    if (randomTestResult() === "positive") {
      ctx.updatePregnancy((p) => ({
        ...p, stage: "pregnant", weeks: 6, gender: randomGender(), genderRevealed: false,
        personality: randomPersonality().id, checkups: 0, ultrasoundDone: false, classDone: false,
        bornAt: 0, testAttempts: p.testAttempts + 1, lastTest: "positive", lastTestAt: Date.now(),
        babyAgeMonths: 0, babyAgeAt: 0,
      }));
      runStep(ctx, "testHappy");
      ctx.bump({ mood: 18 });
      ctx.say(pickLine("test-happy", [
        "兩條線！小鼠懷孕啦！小團抱著小鼠又笑又哭，libie 要當姐姐啦",
        "驗孕棒兩條線，成功啦！兩個人開心抱抱，肚子慢慢會有變化",
        "兩條線！小鼠眼睛亮了，小團把她抱起來轉圈圈",
      ]));
      ctx.tuanSays(pickLine("test-happy-tuan", [
        "兩條線！老婆，我們有寶寶啦！",
        "懷孕了！我要當爸爸了，老婆你太棒了！",
        "真的嗎真的嗎，兩條線！抱抱，我們的寶寶來了！",
      ]));
      window.setTimeout(() => {
        if (seqRef.current === seq) ctx.shuSays(pickLine("test-happy-shu", [
          "我懷孕啦！肚子裡有小寶寶了，好開心好開心。",
          "兩條線……我們等到了。寶寶，媽媽在這裡哦。",
          "太好了！小團，我們要一起迎接寶寶啦。",
        ]));
      }, 2600);
      return;
    }
    ctx.updatePregnancy((p) => ({ ...p, stage: "none", weeks: 0, testAttempts: p.testAttempts + 1, lastTest: "negative", lastTestAt: Date.now() }));
    runStep(ctx, "testSad");
    ctx.bump({ mood: -8 });
    ctx.say(pickLine("test-sad", [
      "一條線，這次沒懷上。小鼠有點傷心，小團抱著她安慰：沒關係，下次再試",
      "驗孕棒一條線，沒成功。小鼠低著頭，小團輕輕抱住她",
      "這次是一條線。小鼠眼圈紅了，小團握著她的手陪著她",
    ]));
    ctx.shuSays(pickLine("test-sad-shu", [
      "一條線……這次沒有寶寶，有一點傷心。",
      "沒懷上……我本來好期待的。",
      "又是一條線。沒關係，我緩一緩就好。",
    ]), "cry");
    window.setTimeout(() => {
      if (seqRef.current === seq) ctx.tuanSays(pickLine("test-sad-tuan", [
        "沒關係老婆，我們慢慢來，寶寶會來的。我陪著你。",
        "別傷心，抱抱。下次再試，我一直都在。",
        "這次沒有，不代表下次沒有。今晚我做你愛吃的，好不好？",
      ]), "affection");
    }, 2800);
  }, 4500);
}

function runUltrasound(ctx: HospitalHookInput, seqRef: MutableRefObject<number>) {
  unlockAudio();
  if (ctx.pregnancy.stage !== "pregnant") { ctx.say("先驗孕，確認懷孕再做B超哦"); return; }
  const seq = ++seqRef.current;
  runStep(ctx, "ultrasound");
  const weeks = Math.max(ctx.pregnancy.weeks, 12);
  const gender = genderLabel(ctx.pregnancy.gender);
  const firstReveal = !ctx.pregnancy.genderRevealed;
  window.setTimeout(() => {
    if (seqRef.current !== seq) return;
    ctx.doctorSays(pickLine("us-intro", [
      "來，小鼠躺好，放鬆。我們看看寶寶，探頭有點涼，忍一下哦。",
      "小團站在旁邊牽著手就好。屏幕上這個小小的，就是你們的寶寶。",
      "開始檢查了，聽，這是寶寶的心跳，咚咚咚，很有力。",
    ]));
  }, 2200);
  window.setTimeout(() => {
    if (seqRef.current !== seq) return;
    ctx.updatePregnancy((p) => ({ ...p, weeks: Math.max(p.weeks, 12), ultrasoundDone: true, genderRevealed: true }));
    runStep(ctx, "ultrasoundResult");
    ctx.doctorSays(firstReveal ? pickLine("us-result", [
      `檢查結果很好，寶寶發育正常，心跳很有力。現在懷孕${weeks}週，恭喜你們，是${gender}。`,
      `寶寶很健康，小手小腳都長好了。懷孕${weeks}週，這一胎是${gender}，恭喜小團小鼠。`,
      `一切正常，羊水和胎盤都很好。${weeks}週了，告訴你們一個好消息，是${gender}。`,
    ]) : pickLine("us-again", [
      `複查結果很好，${gender}長大了一點，活動很有勁。懷孕${weeks}週，繼續保持。`,
      `寶寶一切正常，${gender}在肚子裡翻身呢。${weeks}週，記得按時產檢。`,
      `檢查完了，${gender}很健康。${weeks}週，肚子會慢慢變大，注意休息。`,
    ]), "happy");
    ctx.say(`醫生面對小鼠小團說B超結果：寶寶健康，懷孕 ${weeks} 週，是${gender}。兩個人開心得不得了`);
    ctx.bump({ mood: 14 });
    window.setTimeout(() => {
      if (seqRef.current === seq) {
        ctx.shuSays(pickLine("us-shu", [
          `是${gender}！寶寶，媽媽聽到你的心跳了。`,
          `太好了，寶寶健康就好。${gender}，我們等你哦。`,
          "心跳咚咚咚，好有力。寶寶要乖乖長大呀。",
        ]));
      }
    }, 4200);
    window.setTimeout(() => {
      if (seqRef.current === seq) {
        ctx.tuanSays(pickLine("us-tuan", [
          `醫生說是${gender}！老婆辛苦了，回家我給你燉湯。`,
          "寶寶健康太好了。我要開始準備嬰兒床和奶瓶了！",
          "聽到心跳那一刻，我差點哭出來。我們的小寶寶呀。",
        ]));
      }
    }, 7600);
  }, 6500);
}

function runParentClass(ctx: HospitalHookInput, seqRef: MutableRefObject<number>) {
  unlockAudio();
  if (ctx.pregnancy.stage === "none") { ctx.say("先驗孕，懷孕了再來上孕婦課哦"); return; }
  const seq = ++seqRef.current;
  runStep(ctx, "class");
  const lessons: [string, string, string][] = [
    [
      "同學們好，今天我們學抱寶寶：托住頭和屁股，貼近胸口，寶寶最有安全感。",
      "餵完奶要輕輕拍嗝，豎抱靠在肩膀上，拍到打嗝為止。",
      "換尿布先擦乾淨再包好，動作輕一點。大家拿娃娃練習一下。",
    ],
    [
      "歡迎小團小鼠，今天講餵奶：姿勢舒服最重要，媽媽背後墊個枕頭。",
      "寶寶哭不一定是餓，也可能是尿布濕了或者想被抱，先檢查再安撫。",
      "爸爸也要學會抱和拍嗝，媽媽休息的時候就靠爸爸啦。",
    ],
    [
      "今天的課程是新生兒護理：洗澡水溫三十七度左右，先洗臉再洗身子。",
      "寶寶睡覺要仰睡，嬰兒床裡不要放枕頭和毛絨玩具，安全第一。",
      "半夜寶寶哭，抱起來安撫、餵奶、換尿布，慢慢就會重新睡著。",
    ],
  ];
  const lesson = lessons[Math.floor(Math.random() * lessons.length)]!;
  window.setTimeout(() => { if (seqRef.current === seq) ctx.teacherSays(lesson[0]); }, 2000);
  window.setTimeout(() => { if (seqRef.current === seq) ctx.teacherSays(lesson[1]); }, 6500);
  window.setTimeout(() => {
    if (seqRef.current !== seq) return;
    ctx.teacherSays(lesson[2]);
    runStep(ctx, "classPractice");
    ctx.updatePregnancy((p) => ({ ...p, classDone: true }));
    ctx.say("老師面對學員講課，小鼠小團認真聽，拿娃娃練習抱寶寶、餵奶拍嗝、換尿布");
    ctx.bump({ mood: 8 });
  }, 11000);
  window.setTimeout(() => {
    if (seqRef.current === seq) {
      ctx.shuSays(pickLine("class-shu", [
        "老師，我學會托住頭了，這樣抱對嗎？",
        "拍嗝要輕輕的，我記住了。寶寶出生就這樣照顧。",
        "換尿布先擦乾淨，記住了。謝謝老師，講得真清楚。",
      ]));
    }
  }, 14500);
  window.setTimeout(() => {
    if (seqRef.current === seq) {
      ctx.tuanSays(pickLine("class-tuan", [
        "我也來練習，抱娃娃的手勢老師幫我看看。",
        "半夜寶寶哭就交給我，我抱起來安撫，讓小鼠多睡一會兒。",
        "學到了學到了，爸爸也要能幹，餵奶換尿布我都行。",
      ]));
    }
  }, 18000);
}

function runWardNight(ctx: HospitalHookInput, seqRef: MutableRefObject<number>) {
  unlockAudio();
  if (ctx.pregnancy.stage !== "born") { ctx.say("寶寶還沒出生，先去醫院一步步來哦"); return; }
  const seq = ++seqRef.current;
  runStep(ctx, "ward");
  ctx.say(pickLine("ward", [
    "生產後住院一晚：小鼠躺在病房病床上休息，寶寶在旁邊嬰兒床睡覺，小團陪床握著她的手",
    "轉到產後病房啦，母嬰同室。小鼠好好休息，寶寶萌萌的臉睡得香香的，小團在旁邊陪著",
    "住院一晚觀察：小鼠睡病床，寶寶睡嬰兒床，小團陪床，護士定時查房送月子餐",
  ]));
  window.setTimeout(() => {
    if (seqRef.current === seq) {
      ctx.nurseSays(pickLine("ward-nurse", [
        "小鼠，我來查房啦。傷口恢復得很好，寶寶吃奶也正常。這是月子餐，趁熱吃。",
        "量一下體溫……正常。寶寶睡得很香，你們也休息，夜裡有事按鈴叫我。",
        "母子平安，今晚好好睡。明天醫生檢查完，就可以抱寶寶回家啦。",
      ]));
    }
  }, 3500);
  window.setTimeout(() => {
    if (seqRef.current === seq) {
      ctx.shuSays(pickLine("ward-shu", [
        "寶寶就在旁邊睡著，小臉粉粉的，我看著就安心。",
        "小團，謝謝你陪我。寶寶的小手小腳好可愛。",
        "有點累，但好幸福。明天我們就抱寶寶回家啦。",
      ]), "affection");
    }
  }, 8000);
  window.setTimeout(() => {
    if (seqRef.current !== seq) return;
    runStep(ctx, "wardNight");
    ctx.say("夜裡病房安安靜靜：小鼠和寶寶睡了，小團在陪床沙發上睡。半夜寶寶哼哼，小團起來看看，拍拍哄哄又睡著了");
    playBabyCoo(0.35);
  }, 14000);
  window.setTimeout(() => {
    if (seqRef.current !== seq) return;
    ctx.say("第二天早上啦，醫生檢查完說母子平安，可以出院。點「抱寶寶出院回家」，小鼠抱著寶寶回家");
    ctx.nurseSays(pickLine("ward-morning", [
      "早上好，檢查都正常，可以出院啦。回家好好坐月子，記得回來複查。",
      "小鼠恢復得很好，寶寶也健康。出院手續辦好了，抱寶寶回家吧。",
    ]));
  }, 21000);
}

function runDischargeHome(ctx: HospitalHookInput, seqRef: MutableRefObject<number>) {
  unlockAudio();
  if (ctx.pregnancy.stage !== "born") { ctx.say("寶寶還沒出生，先去醫院一步步來哦"); return; }
  const seq = ++seqRef.current;
  runStep(ctx, "discharge");
  try { localStorage.setItem("home-held-baby", "1"); } catch { /* ignore */ }
  ctx.say(pickLine("discharge", [
    "出院啦：小鼠抱著寶寶，托住頭和屁股貼近胸口，寶寶萌萌的臉靠著媽媽；小團提著待產包，兩個人抱寶寶回家",
    "第二天抱寶寶回家：小鼠抱姿正確，寶寶在懷裡揮揮小手；小團在旁邊護著，慢慢走回家",
  ]));
  ctx.shuSays(pickLine("discharge-shu", [
    "寶寶，我們回家啦。libie 姐姐在家等你哦。",
    "抱著你好安心，媽媽帶你回家，爸爸提東西。",
  ]), "affection");
  window.setTimeout(() => {
    if (seqRef.current === seq) {
      ctx.tuanSays(pickLine("discharge-tuan", [
        "慢點走老婆，我護著你們。回家我給你燉湯。",
        "寶寶到家啦，我們一家四口，libie 也在。",
      ]));
    }
  }, 4000);
  window.setTimeout(() => {
    if (seqRef.current !== seq) return;
    ctx.goHome();
    ctx.say("抱寶寶到家啦！libie 在門口迎接，聞聞寶寶。坐月子可以招月嫂幫忙：在出門面板醫院區或狀態裡點月嫂面試，選人錄用");
    savePhoto("shu", "couple", "抱小小團出院回家", "家門口");
    const hour = localNow().hour;
    const cribSpot = hour >= 7 && hour < 22 ? ("crib.shu" as const) : ("cribNight.shu" as const);
    window.setTimeout(() => {
      if (seqRef.current !== seq) return;
      ctx.setOwn((all) => ({
        ...all, shu: { label: "抱小小團回嬰兒床", scene: { spot: cribSpot, pose: "stand" as const, action: "holdBaby" as const }, seconds: 20 },
      }));
    }, 9000);
    window.setTimeout(() => {
      if (seqRef.current !== seq) return;
      try { localStorage.removeItem("home-held-baby"); } catch { /* ignore */ }
      ctx.setOwn((all) => ({
        ...all, shu: { label: "放小小團進嬰兒床", scene: { spot: cribSpot, pose: "stand" as const, action: "putDown" as const }, seconds: 6 },
      }));
    }, 15000);
  }, 7500);
}

export function useHospitalJourney(ctx: HospitalHookInput) {
  const [testWaiting, setTestWaiting] = useState(false);
  const hospitalSeq = useRef(0);

  const doCheckup = () => {
    unlockAudio();
    if (ctx.pregnancy.stage !== "pregnant") { ctx.say("先驗孕，懷孕了再產檢哦"); return; }
    const seq = ++hospitalSeq.current;
    runStep(ctx, "checkup");
    const weeks = Math.min(38, ctx.pregnancy.weeks + 8);
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      ctx.updatePregnancy((p) => ({ ...p, weeks, checkups: p.checkups + 1 }));
      ctx.say(`產檢完成：懷孕 ${weeks} 週，${bellyStageLabel(weeks)}。醫生說：${weekNote(weeks)}`);
      ctx.doctorSays(pickLine("checkup", [
        `懷孕${weeks}週，${weekNote(weeks)}。下次產檢記得帶產檢本。`,
        `這次產檢一切順利，已經${weeks}週了。${weekNote(weeks)}，有不舒服隨時來。`,
        `${weeks}週，寶寶和媽媽都很好。${weekNote(weeks)}，小團要多陪陪小鼠散步。`,
      ]));
    }, 4500);
  };

  const stayWardNight = () => runWardNight(ctx, hospitalSeq);

  const doDelivery = () => {
    unlockAudio();
    if (ctx.pregnancy.stage === "born") { ctx.say("寶寶已經出生啦，去嬰兒房看寶寶"); runStep(ctx, "nursery"); return; }
    if (ctx.pregnancy.stage !== "pregnant") { ctx.say("先驗孕，一步步來哦"); return; }
    if (ctx.pregnancy.weeks < 36) { ctx.say(`寶寶才 ${ctx.pregnancy.weeks} 週，還沒足月，先產檢到 36 週再生產`); return; }
    const seq = ++hospitalSeq.current;
    runStep(ctx, "delivery");
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      if (ctx.money >= 300) ctx.spend(300, "醫院生產費", "醫院", "小團小鼠");
      const bornAt = Date.now();
      ctx.updatePregnancy((p) => ({ ...p, stage: "born", weeks: 40, genderRevealed: true, bornAt, babyAgeMonths: 0, babyAgeAt: bornAt }));
      const pers = personalityById(ctx.pregnancy.personality);
      ctx.say(
        `寶寶出生啦！是${genderLabel(ctx.pregnancy.gender)}，哭聲響亮。性格是「${pers.label}」：`
        + `${pers.desc}。小鼠肚子慢慢恢復，小團握著她的手，兩個人都哭了`,
      );
      playBabyCry(0.45);
      window.setTimeout(() => ctx.doctorSays(pickLine("delivery", [
        `恭喜，${genderLabel(ctx.pregnancy.gender)}出生啦，母子平安。寶寶哭聲響亮，很健康。`,
        `生出來了，是${genderLabel(ctx.pregnancy.gender)}！媽媽辛苦了，寶寶一切正常。`,
        `恭喜小團小鼠，${genderLabel(ctx.pregnancy.gender)}平安出生，先抱給媽媽看看。`,
      ]), "happy"), 1200);
      savePhoto("shu", "couple", `寶寶出生：${genderLabel(ctx.pregnancy.gender)}`, "醫院產房");
      window.setTimeout(() => { if (hospitalSeq.current === seq) stayWardNight(); }, 8000);
    }, 9000);
  };

  return {
    testWaiting,
    hospitalStep: (name: string) => runStep(ctx, name),
    pregnancyTest: () => runPregnancyTest(ctx, hospitalSeq, testWaiting, setTestWaiting),
    doUltrasound: () => runUltrasound(ctx, hospitalSeq),
    doCheckup,
    doParentClass: () => runParentClass(ctx, hospitalSeq),
    doDelivery,
    stayWardNight,
    dischargeHome: () => runDischargeHome(ctx, hospitalSeq),
  };
}
