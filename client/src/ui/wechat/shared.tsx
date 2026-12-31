/* ------------------------------------------------------------------ */
/* Shared WeChat types, avatars, call buttons & missed-calls banner.  */
/* ------------------------------------------------------------------ */

import { useEffect, useState } from "react";
import { Icon } from "../../HomeUI";
import { contactById, OWNER_NAME, type Contact, type PhoneOwner } from "../../social";
import { unlockAudio } from "../../sound";
import { api } from "../../api";

/** What the phone is doing, so 小團 and 小鼠 in the room can react to it. */
export interface PhoneEvent {
  kind: "ringing" | "talking" | "ended" | "voice-play" | "voice-send" | "photo";
  name: string;
  video?: boolean;
  caller?: string;
  callee?: string;
}
export type PhoneEventHandler = (event: PhoneEvent) => void;

/** The conversation that is open, and the call in it. */
export interface OpenChat { id: string; call?: "voice" | "video" }

export const VOICE_PHRASES: Record<PhoneOwner, string[]> = {
  shu: [
    "喂喂，聽得到嗎？我是小鼠。",
    "今天也要開開心心的哦，libie 向你問好。",
    "晚點一起吃火鍋吧，我請客。",
    "剛才 libie 趴在我腿上睡著了，好可愛。",
  ],
  tuan: [
    "喂喂，聽得到嗎？我是小團。",
    "代碼寫完了，晚上陪你們吃火鍋。",
    "libie 的罐頭我買好了，放心。",
    "今天也要開開心心的哦。",
  ],
};

export const OWNER_AVATAR: Record<PhoneOwner, { text: string; bg: string; pitch: number; wxid: string; sign: string }> = {
  tuan: { text: "團", bg: "#5b7fa6", pitch: 0.8, wxid: "tuan_ade", sign: "寫代碼也要陪老婆和 libie" },
  shu: { text: "鼠", bg: "#c9859b", pitch: 1.28, wxid: "shu_ade", sign: "和 libie 一起，日子慢慢過" },
};

const ROLE_PREFIX = /^(同事|顧客|遊客|病人|警員|收銀員|救生員|護士|前台|鄰居|同學|健身房|爆米花|椰子攤|小朋友|探病|急救員)/;

export function Avatar({ contact, size = 44 }: { contact: Contact; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ width: size, height: size, background: contact.color, fontSize: size * 0.42 }}
    >
      {contact.group ? <Icon name="people" size={size * 0.55} /> : contact.name.replace(ROLE_PREFIX, "").slice(0, 1)}
    </span>
  );
}

/** The two ways to call, for the header over a conversation. */
export function CallButtons({ chat, onChat }: { chat: OpenChat; onChat: (chat: OpenChat | null) => void }) {
  const name = contactById(chat.id)?.name ?? "";
  return (
    <>
      {([["語音", "voice", "phoneCall"], ["視頻", "video", "camera"]] as const).map(([word, call, icon]) => (
        <button
          key={call}
          type="button"
          aria-label={`${word}通話：${name}`}
          onClick={() => { unlockAudio(); onChat({ id: chat.id, call }); }}
          className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sage-deep active:bg-tile"
        >
          <Icon name={icon} size={22} />
        </button>
      ))}
    </>
  );
}

/* Missed calls belong to the phone that missed them. */
export function MissedCalls({ owner }: { owner: PhoneOwner }) {
  const [calls, setCalls] = useState<{ id: number; contact: string; kind: string; at: number }[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => {
      void api.listMissedCalls({ owner }).then((r: { calls: { id: number; contact: string; kind: string; at: number }[] }) => {
        if (live) setCalls(r.calls);
      }).catch(() => {});
    };
    load();
    const t = document.documentElement.dataset.inspectMode ? 0 : setInterval(load, 15000);
    return () => { live = false; clearInterval(t); };
  }, [owner]);
  if (!calls.length) return null;
  const fmt = { timeZone: "Australia/Adelaide", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" } as const;
  return (
    <div className="mb-2 rounded-[18px] bg-coral-soft px-3.5 py-2.5" role="status" aria-label={`未接來電記錄，${OWNER_NAME[owner]}的手機`}>
      <p className="text-[14px] font-bold text-coral">未接來電（{OWNER_NAME[owner]}的手機）</p>
      {calls.slice(0, 3).map((c) => (
        <p key={c.id} className="text-[13px] text-ink">
          {c.contact}的{c.kind === "video" ? "視頻" : "語音"}通話未接 · {new Date(c.at).toLocaleString("zh-TW", fmt)}
        </p>
      ))}
    </div>
  );
}
