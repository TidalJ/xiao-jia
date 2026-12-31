/* ------------------------------------------------------------------ */
/* Laundry Machine State & Timer Hook.                                */
/* ------------------------------------------------------------------ */

import { useEffect, type Dispatch, type SetStateAction } from "react";
import type { NoticeAct } from "../homeConstants";
import type { Situation } from "../../scenes";

export type LaundryStage = Situation["laundry"];

export interface WashState {
  stage: LaundryStage;
  min: number;
}

export function useLaundry(
  wash: WashState,
  setWash: Dispatch<SetStateAction<WashState>>,
  dirtyCount: number,
  say: (text: string, act?: NoticeAct) => void,
) {
  const { stage: laundry, min: laundryMin } = wash;
  const setLaundry = (stage: LaundryStage) => setWash((w) => ({ ...w, stage }));
  const setLaundryMin = (min: number) => setWash((w) => ({ ...w, min }));
  const laundryRunning = laundry === "washing" || laundry === "drying";
  const laundryTotal = laundry === "washing" ? 30 : 20;

  useEffect(() => {
    if (!laundryRunning) return;
    const t = setInterval(() => setWash((w) => ({ ...w, min: w.min + 2 })), 450);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laundryRunning]);

  useEffect(() => {
    if (!laundryRunning || laundryMin < laundryTotal) return;
    if (laundry === "washing") {
      setLaundry("done");
      say("洗好了，可以晾到陽台了", "laundry");
    } else {
      setLaundry("collected");
      say("衣服乾啦，收回衣櫃");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laundryMin]);

  const laundryText: Record<LaundryStage, string> = {
    idle: `髒衣籃 ${dirtyCount} 件`,
    open: "衣服放進去了，還沒開始洗",
    washing: `洗衣中 ${Math.min(laundryMin, 30)}/30 分`,
    done: "洗好了，可以晾到陽台",
    hanging: "晾到陽台晾衣架上",
    drying: `晾乾中 ${Math.min(laundryMin, 20)}/20 分`,
    collected: "乾了，已收回衣櫃",
  };
  const laundryFree = laundry === "idle" || laundry === "collected";

  return {
    laundry, laundryMin, setLaundry, setLaundryMin,
    laundryRunning, laundryTotal, laundryText, laundryFree,
  };
}
