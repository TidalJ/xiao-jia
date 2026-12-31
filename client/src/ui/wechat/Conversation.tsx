/* ------------------------------------------------------------------ */
/* WeChat message bubbles, composer, message list & face-to-face NPC. */
/* ------------------------------------------------------------------ */

import { useEffect, useRef, useState } from "react";
import { cx, Icon } from "../../HomeUI";
import {
  addFriend, contactById, isFriend, meetNpc, OWNER_NAME, partnerOf, sendChat, typingNow, useSocial,
  type Contact, type Msg, type PhoneOwner,
} from "../../social";
import { playSendWhoosh, playVoiceStart, speak, stopSpeech, unlockAudio } from "../../sound";
import { PhotoArt, allPhotos, photoById } from "../../photos";
import { Avatar, OWNER_AVATAR, VOICE_PHRASES, type PhoneEventHandler } from "./shared";

const STICKERS = ["😊", "😂", "🥰", "😭", "😱", "👍", "❤️", "🐱", "🎉", "🙏", "😴", "🤔"];
const QUICK = ["在嗎？", "哈哈哈哈", "好的好的", "週末一起玩嗎？", "libie 向你問好", "晚安啦"];

function Bubble({
  msg, contact, owner, playing, onPlay,
}: { msg: Msg; contact: Contact; owner: PhoneOwner; playing: boolean; onPlay: () => void }) {
  const mine = msg.from === "me";
  return (
    <div className={cx("flex items-start gap-2", mine && "flex-row-reverse")}>
      {mine ? (
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold text-white"
          style={{ background: OWNER_AVATAR[owner].bg }}
        >
          {OWNER_AVATAR[owner].text}
        </span>
      ) : (
        <Avatar contact={contact} size={36} />
      )}
      <div className={cx("max-w-[72%]", mine && "text-right")}>
        {!mine && msg.who && <p className="mb-0.5 text-[13px] text-dim">{msg.who}</p>}
        {msg.kind === "voice" ? (
          <button
            type="button"
            aria-label={`播放語音，${msg.secs ?? 3} 秒${playing ? "，播放中" : ""}`}
            onClick={onPlay}
            className={cx("flex items-center gap-1.5 rounded-[18px] px-3.5 py-2.5 text-[14px]", mine ? "bg-[#d7e8cb] text-ink" : "bg-white text-ink")}
          >
            <span aria-hidden="true" className="flex items-end gap-[2px]">
              {[6, 11, 8, 13, 7].map((h, i) => (
                <span key={i} className={cx("w-[3px] rounded bg-current", playing && "animate-pulse")} style={{ height: h }} />
              ))}
            </span>
            {msg.secs ?? 3}″
          </button>
        ) : msg.kind === "photo" ? (
          <span className="block overflow-hidden rounded-[18px] shadow-sm">
            <PhotoArt photo={photoById(msg.photoId)} className="block h-32 w-44" />
            <span className="block bg-white px-2 py-1 text-left text-[13px] text-dim">{photoById(msg.photoId).label}</span>
          </span>
        ) : msg.kind === "sticker" ? (
          <span className="block px-1 text-[44px] leading-none">{msg.text}</span>
        ) : (
          <p className={cx("inline-block rounded-[18px] px-3.5 py-2 text-left text-[15px] leading-snug", mine ? "bg-[#d7e8cb] text-ink" : "bg-white text-ink")}>
            {msg.text}
          </p>
        )}
      </div>
    </div>
  );
}

function ComposerTray(p: {
  panel: "sticker" | "quick" | "photo";
  setPanel: (v: "none" | "sticker" | "quick" | "photo") => void;
  contact: Contact;
  owner: PhoneOwner;
  face: boolean;
}) {
  return (
    <>
      {p.panel === "sticker" && (
        <div className="mb-2 grid grid-cols-6 gap-1" role="group" aria-label="表情">
          {STICKERS.map((s) => (
            <button
              key={s}
              type="button"
              aria-label={`發送表情 ${s}`}
              onClick={() => { sendChat(p.owner, p.contact.id, s, "sticker", undefined, p.face); p.setPanel("none"); }}
              className="press rounded-[14px] bg-white text-[26px]"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {p.panel === "photo" && (
        <div className="mb-2 grid grid-cols-4 gap-1.5" role="group" aria-label="相冊，選一張照片發送">
          {allPhotos(p.owner).slice(0, 12).map((photo) => (
            <button
              key={photo.id}
              type="button"
              aria-label={`發送照片：${photo.label}`}
              onClick={() => { sendChat(p.owner, p.contact.id, photo.label, "photo", undefined, p.face, photo.id); p.setPanel("none"); }}
              className="overflow-hidden rounded-[14px]"
            >
              <PhotoArt photo={photo} className="block h-16 w-full" />
            </button>
          ))}
        </div>
      )}
      {p.panel === "quick" && (
        <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="快捷短句">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => { sendChat(p.owner, p.contact.id, q, "text", undefined, p.face); p.setPanel("none"); }}
              className="press rounded-full bg-white px-3.5 text-[14px]"
            >
              {q}
            </button>
          ))}
          {p.contact.topics.map(([q]) => (
            <button
              key={q}
              type="button"
              onClick={() => { sendChat(p.owner, p.contact.id, q, "text", undefined, p.face); p.setPanel("none"); }}
              className="rounded-full bg-sage-soft px-3 text-[14px] text-sage-deep"
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <div className="mb-2 flex gap-1" role="group" aria-label="發什麼">
        {([["sticker", "表情"], ["quick", "短句"], ["photo", "照片"]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={p.panel === id}
            onClick={() => p.setPanel(id)}
            className="press flex-1 rounded-full text-[14px] font-semibold text-dim aria-pressed:bg-white aria-pressed:text-sage-deep"
          >
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

export function Composer({
  contact, owner, face = false, onPhoneEvent,
}: { contact: Contact; owner: PhoneOwner; face?: boolean; onPhoneEvent?: PhoneEventHandler }) {
  const [text, setText] = useState("");
  const [panel, setPanel] = useState<"none" | "sticker" | "quick" | "photo">("none");
  const send = () => {
    const t = text.trim();
    if (!t) return;
    sendChat(owner, contact.id, t, "text", undefined, face);
    setText("");
  };
  const sendVoice = () => {
    unlockAudio();
    const phrases = VOICE_PHRASES[owner];
    const phrase = phrases[Math.floor(Date.now() / 1000) % phrases.length]!;
    playSendWhoosh();
    speak(phrase, { pitch: OWNER_AVATAR[owner].pitch, rate: 1.0, emotion: "affection" });
    onPhoneEvent?.({ kind: "voice-send", name: contact.name });
    sendChat(owner, contact.id, phrase, "voice", Math.max(3, Math.round(phrase.length / 4)), face);
  };
  return (
    <div className="bg-tile px-2 pt-2 pb-2">
      {panel !== "none" && <ComposerTray panel={panel} setPanel={setPanel} contact={contact} owner={owner} face={face} />}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="表情、短句和照片"
          aria-expanded={panel !== "none"}
          onClick={() => setPanel(panel === "none" ? "sticker" : "none")}
          className="press flex w-11 shrink-0 items-center justify-center rounded-full bg-white"
        >
          <span className={cx("transition-transform", panel !== "none" && "rotate-45")}><Icon name="plus" size={20} /></span>
        </button>
        <input
          aria-label={face ? `跟${contact.name}說話` : `發消息給${contact.name}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          placeholder={face ? "說點什麼…" : "發消息…"}
          className="field min-w-0 flex-1"
        />
        {text.trim() ? (
          <button type="button" onClick={send} className="press shrink-0 rounded-full bg-sage px-5 text-[15px] font-semibold text-white">發送</button>
        ) : (
          <button type="button" aria-label="發送語音消息" onClick={sendVoice} className="press shrink-0 rounded-full bg-white px-4 text-[14px] font-semibold text-sage-deep">
            語音
          </button>
        )}
      </div>
    </div>
  );
}

export function MessageList({
  contact, msgs, owner, face = false, onPhoneEvent,
}: { contact: Contact; msgs: Msg[]; owner: PhoneOwner; face?: boolean; onPhoneEvent?: PhoneEventHandler }) {
  const ref = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const social = useSocial();
  void social;
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);
  return (
    <div ref={ref} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-tile px-3 py-3">
      {msgs.length === 0 && (
        <p className="py-8 text-center text-[14px] text-dim">{face ? contact.greeting : "還沒有聊過，說句你好吧。"}</p>
      )}
      {msgs.map((m, i) => (
        <Bubble
          key={i}
          msg={m}
          contact={contact}
          owner={owner}
          playing={playing === i}
          onPlay={() => {
            unlockAudio();
            stopSpeech();
            playVoiceStart();
            const phrases = VOICE_PHRASES[m.from === "me" ? owner : partnerOf(owner)];
            const spoken = m.text && m.text !== "語音消息" ? m.text : phrases[i % phrases.length]!;
            const pitch = m.from === "me" ? OWNER_AVATAR[owner].pitch
              : contact.id.startsWith("partner-") ? OWNER_AVATAR[partnerOf(owner)].pitch : 0.92;
            speak(spoken, { pitch, rate: 1.0, emotion: m.from === "me" ? "affection" : "happy" });
            onPhoneEvent?.({ kind: "voice-play", name: contact.name });
            setPlaying(i);
            setTimeout(() => setPlaying(null), Math.max(1600, (m.secs ?? 3) * 800));
          }}
        />
      ))}
      {typingNow(owner, contact.id) && <p className="pl-11 text-[13px] text-dim">{contact.name} 正在輸入…</p>}
    </div>
  );
}

export function NpcPanel({
  id, owner = "shu", onOpenWeChat, onPhoneEvent,
}: { id: string; owner?: PhoneOwner; onOpenWeChat?: (id: string) => void; onPhoneEvent?: PhoneEventHandler }) {
  const social = useSocial();
  const [added, setAdded] = useState(false);
  const contact = contactById(id);
  useEffect(() => { meetNpc(id); }, [id]);
  if (!contact) return <p className="py-6 text-center text-dim">這個人走開了。</p>;
  const friend = isFriend(owner, id);
  const met = social.metCount[id] ?? 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px]">
      <div className="flex items-center gap-3 bg-tile px-3 py-2">
        <Avatar contact={contact} size={44} />
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-dim">
          <span className="block truncate">{met > 1 ? `見過 ${met} 次` : "第一次見面"}</span>
          <span className="block truncate">{contact.sign}</span>
        </p>
        {friend ? (
          <span className="shrink-0 px-2 text-[13px] font-semibold text-sage-deep">已是微信好友</span>
        ) : (
          <button
            type="button"
            aria-label={`加${contact.name}為微信好友`}
            onClick={() => { addFriend(owner, id); setAdded(true); }}
            className="press shrink-0 rounded-full bg-sage px-4 text-[14px] font-semibold text-white"
          >
            加微信好友
          </button>
        )}
      </div>
      {added && (
        <p role="status" className="bg-sage-soft px-3 py-2 text-[14px] text-sage-deep">
          已添加 {contact.name} 為{OWNER_NAME[owner]}的微信好友，{contact.name} 發來了第一條消息。
          {onOpenWeChat && <button type="button" onClick={() => onOpenWeChat(id)} className="ml-2 font-bold underline">去微信看看</button>}
        </p>
      )}
      <MessageList contact={contact} msgs={social.met[id] ?? []} owner={owner} face onPhoneEvent={onPhoneEvent} />
      <Composer contact={contact} owner={owner} face onPhoneEvent={onPhoneEvent} />
    </div>
  );
}
