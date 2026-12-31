/* ------------------------------------------------------------------ */
/* Voice & video call overlay extracted from WeChat.tsx.              */
/* ------------------------------------------------------------------ */

import { useEffect, useRef, useState } from "react";
import { cx, Icon } from "../../HomeUI";
import { OWNER_NAME, partnerOf, type Contact, type PhoneOwner } from "../../social";
import { playAnswerBeep, playHangupBeep, speak, startRingtone, stopSpeech, unlockAudio } from "../../sound";
import { api } from "../../api";
import { Avatar, OWNER_AVATAR, type PhoneEventHandler } from "./shared";

function RingingControls(p: { contactName: string; me: string; onAnswer: () => void; onReject: () => void }) {
  return (
    <div className="mt-auto flex w-full flex-col items-center gap-3 pb-1">
      <div
        className="w-full max-w-[320px] rounded-[16px] bg-white/12 px-4 py-3 text-center"
        role="status"
        aria-label={`${p.contactName}的手機來電`}
      >
        <p className="text-[13px] opacity-80">{p.contactName}的手機響鈴中</p>
        <p className="text-[16px] font-bold">{p.me}給你打電話，接不接？</p>
        <div className="mt-2 flex justify-center gap-8">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              aria-label={`${p.contactName}拒絕接聽`}
              onClick={p.onReject}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[#d5553f]"
            >
              <span className="rotate-[135deg]"><Icon name="phoneCall" size={24} /></span>
            </button>
            <span className="text-[12px]">拒絕</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              aria-label={`${p.contactName}接聽電話`}
              onClick={p.onAnswer}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-sage"
            >
              <span className="phone-ringing"><Icon name="phoneCall" size={24} /></span>
            </button>
            <span className="text-[12px]">接聽</span>
          </div>
        </div>
      </div>
      <button
        type="button"
        aria-label={`取消呼叫${p.contactName}`}
        onClick={p.onReject}
        className="press rounded-full bg-white/20 px-6 py-2.5 text-[14px] font-semibold"
      >
        取消呼叫
      </button>
    </div>
  );
}

function ActiveCallControls(p: {
  muted: boolean;
  speaker: boolean;
  onHangUp: () => void;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
}) {
  const btnCls = "press mb-1.5 flex h-16 w-16 items-center justify-center rounded-full";
  return (
    <div className="mt-auto flex items-start gap-7 pb-1 text-center text-[13px]">
      <div className="w-16">
        <button
          type="button"
          aria-label={p.muted ? "取消靜音" : "靜音"}
          aria-pressed={p.muted}
          onClick={p.onToggleMute}
          className={cx(btnCls, p.muted ? "bg-white text-ink" : "bg-white/20")}
        >
          <Icon name="message" size={26} />
        </button>
        靜音
      </div>
      <div className="w-16">
        <button type="button" aria-label="掛斷" onClick={p.onHangUp} className={cx(btnCls, "bg-[#d5553f]")}>
          <span className="rotate-[135deg]"><Icon name="phoneCall" size={28} /></span>
        </button>
        掛斷
      </div>
      <div className="w-16">
        <button
          type="button"
          aria-label={p.speaker ? "關閉揚聲器" : "打開揚聲器"}
          aria-pressed={p.speaker}
          onClick={p.onToggleSpeaker}
          className={cx(btnCls, p.speaker ? "bg-white text-ink" : "bg-white/20")}
        >
          <Icon name="bell" size={26} />
        </button>
        揚聲器
      </div>
    </div>
  );
}

function CallHeader(p: {
  contact: Contact;
  phase: "ringing" | "talking" | "missed";
  video: boolean;
  clock: string;
  line: string;
  connected: boolean;
  speaker: boolean;
  muted: boolean;
}) {
  const status = p.phase === "ringing"
    ? `正在呼叫${p.contact.name}（微信${p.video ? "視頻" : "語音"}）…`
    : p.phase === "missed" ? `${p.contact.name}未接聽 · 未接來電記在${p.contact.name}手機` : `通話中 ${p.clock}`;
  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <span className={p.phase === "ringing" ? "phone-ringing" : ""}><Avatar contact={p.contact} size={52} /></span>
      <p className="text-[20px] font-bold">{p.contact.name}</p>
      <p role="status" className="text-[14px] opacity-90">{status}</p>
      {p.phase === "ringing" && (
        <span aria-hidden="true" className="flex items-end gap-1">
          {[10, 16, 22, 16, 10].map((h, i) => (
            <span key={i} className="ring-wave w-[4px] rounded bg-white/85" style={{ height: h, animationDelay: `${i * 0.13}s` }} />
          ))}
        </span>
      )}
      <p className="max-w-[280px] rounded-[12px] bg-black/35 px-3 py-2 text-[15px] leading-snug">
        {p.connected && p.speaker ? "說話中：" : ""}{p.line}
      </p>
      {p.connected && (
        <span aria-hidden="true" className="flex items-end gap-1">
          {[8, 15, 20, 13, 18, 10].map((h, i) => (
            <span key={i} className="talk-wave w-[4px] rounded bg-[#d7e8cb]" style={{ height: h, animationDelay: `${i * 0.11}s` }} />
          ))}
        </span>
      )}
      {p.muted && p.connected && <p className="text-[13px] opacity-80">你已靜音，對方聽不到你說話</p>}
      {!p.speaker && p.connected && <p className="text-[13px] opacity-80">揚聲器已關，只看字幕</p>}
    </div>
  );
}

function useCallSession(contact: Contact, owner: PhoneOwner, video: boolean, onClose: () => void, onPhoneEvent?: PhoneEventHandler) {
  const [phase, setPhase] = useState<"ringing" | "talking" | "missed">("ringing");
  const [secs, setSecs] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const ringStopRef = useRef<(() => void) | null>(null);
  const calleeOwner: PhoneOwner | null = contact.id === "partner-tuan" ? "tuan" : contact.id === "partner-shu" ? "shu" : null;
  const connected = phase === "talking";
  const me = OWNER_NAME[owner];
  const partnerPitch = contact.id.startsWith("partner-") ? OWNER_AVATAR[partnerOf(owner)].pitch : 0.92;
  const script = [
    { who: contact.name, text: contact.greeting, pitch: partnerPitch },
    { who: me, text: `喂喂，聽得到嗎？我是${me}，我這邊都好著呢。`, pitch: OWNER_AVATAR[owner].pitch },
    ...contact.replies.map((text, i) => ({
      who: i % 2 === 0 ? contact.name : me,
      text: i % 2 === 0 ? text : "嗯嗯，我聽著呢，libie 也在旁邊。",
      pitch: i % 2 === 0 ? partnerPitch : OWNER_AVATAR[owner].pitch,
    })),
  ];
  const lineIndex = connected ? Math.floor(secs / 4) % script.length : -1;
  const current = connected ? script[lineIndex]! : null;
  const kind = video ? "video" : "voice";

  useEffect(() => {
    unlockAudio();
    stopSpeech();
    onPhoneEvent?.({ kind: "ringing", name: contact.name, video, caller: me, callee: contact.name });
    const stopRing = startRingtone();
    ringStopRef.current = stopRing;
    const timeout = window.setTimeout(() => {
      stopRing();
      setPhase((p) => {
        if (p === "ringing") void api.recordMissedCall({ contact: me, kind, owner: calleeOwner ?? owner }).catch(() => {});
        return p === "ringing" ? "missed" : p;
      });
      onPhoneEvent?.({ kind: "ended", name: contact.name, video });
    }, 20_000);
    return () => { stopRing(); window.clearTimeout(timeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!connected) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [connected]);

  useEffect(() => {
    if (!connected || !speaker || !current) return;
    speak(current.text, { pitch: current.pitch, rate: 1.0, emotion: current.who === me ? "affection" : "happy" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineIndex, connected, speaker]);

  const answer = () => {
    ringStopRef.current?.(); unlockAudio(); playAnswerBeep(); setPhase("talking"); setSecs(0);
    onPhoneEvent?.({ kind: "talking", name: contact.name, video });
  };
  const reject = () => {
    ringStopRef.current?.(); playHangupBeep();
    void api.recordMissedCall({ contact: me, kind, owner: calleeOwner ?? owner }).catch(() => {});
    setPhase("missed"); onPhoneEvent?.({ kind: "ended", name: contact.name, video });
  };
  const redial = () => {
    ringStopRef.current = startRingtone(); setPhase("ringing"); setSecs(0);
    onPhoneEvent?.({ kind: "ringing", name: contact.name, video, caller: me, callee: contact.name });
  };
  const hangUp = () => { playHangupBeep(); onPhoneEvent?.({ kind: "ended", name: contact.name, video }); onClose(); };
  return {
    phase, secs, muted, speaker, connected, me, current,
    answer, reject, redial, hangUp,
    toggleMute: () => setMuted((m) => !m),
    toggleSpeaker: () => { setSpeaker((s) => { if (s) stopSpeech(); return !s; }); },
  };
}

export function CallOverlay({
  contact, owner, video, onClose, onPhoneEvent,
}: { contact: Contact; owner: PhoneOwner; video: boolean; onClose: () => void; onPhoneEvent?: PhoneEventHandler }) {
  const s = useCallSession(contact, owner, video, onClose, onPhoneEvent);
  const line = s.phase === "missed"
    ? `${contact.name}沒有接聽，未接來電記在${contact.name}的手機上`
    : s.current ? `${s.current.who}：${s.current.text}` : `${s.me}正在呼叫${contact.name}，等${contact.name}接聽……`;
  const clock = `${String(Math.floor(s.secs / 60)).padStart(2, "0")}:${String(s.secs % 60).padStart(2, "0")}`;
  const bg = video ? `linear-gradient(160deg, ${contact.color}, #2c2c2c)` : "linear-gradient(160deg,#3a3f4a,#1d1f26)";

  return (
    <div
      className="absolute inset-0 z-10 flex flex-col items-center justify-start gap-3 overflow-y-auto rounded-[18px] px-4 pt-6 pb-4 text-white"
      style={{ background: bg }}
      role="dialog"
      aria-label={`${video ? "視頻" : "語音"}通話：${contact.name}`}
    >
      <CallHeader
        contact={contact} phase={s.phase} video={video} clock={clock}
        line={line} connected={s.connected} speaker={s.speaker} muted={s.muted}
      />
      {video && s.connected && (
        <div className="absolute top-4 right-4 flex h-28 w-20 flex-col items-center justify-center gap-1 rounded-[12px] bg-black/45 text-[12px]">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-full font-bold"
            style={{ background: OWNER_AVATAR[owner].bg }}
          >
            {OWNER_AVATAR[owner].text}
          </span>
          {s.me}
        </div>
      )}
      {s.phase === "ringing" ? (
        <RingingControls contactName={contact.name} me={s.me} onAnswer={s.answer} onReject={s.reject} />
      ) : s.phase === "missed" ? (
        <div className="mt-auto flex items-end gap-8 pb-1">
          <button type="button" aria-label={`再次呼叫${contact.name}`} onClick={s.redial} className="press h-12 rounded-full bg-sage px-7 text-[16px] font-bold">回撥</button>
          <button type="button" aria-label="關閉未接來電" onClick={onClose} className="press h-12 rounded-full bg-white/20 px-7 text-[16px] font-bold">關閉</button>
        </div>
      ) : (
        <ActiveCallControls muted={s.muted} speaker={s.speaker} onHangUp={s.hangUp} onToggleMute={s.toggleMute} onToggleSpeaker={s.toggleSpeaker} />
      )}
    </div>
  );
}
