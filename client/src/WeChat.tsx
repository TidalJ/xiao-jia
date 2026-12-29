import { useEffect, useRef, useState } from "react";
import { ICONS, type IconName } from "./parts/icons/icons";
import {
  addFriend, commentMoment, contactById, contactsFor, declineRequest, isFriend, likeMoment,
  markRead, meetNpc, NPC_CONTACTS, OWNER_NAME, partnerOf, postMoment, sendChat, timeLabel, typingNow, useSocial,
  type Contact, type Msg, type PhoneOwner,
} from "./social";
import {
  playAnswerBeep, playHangupBeep, playSendWhoosh, playVoiceStart, speak, startRingtone, stopSpeech, unlockAudio,
} from "./sound";
import { PhotoArt, allPhotos, photoById } from "./photos";
import { api } from "./api";

/** What the phone is doing, so 小團 and 小鼠 in the room can react to it. */
export interface PhoneEvent {
  kind: "ringing" | "talking" | "ended" | "voice-play" | "voice-send" | "photo";
  name: string;
  video?: boolean;
}
export type PhoneEventHandler = (event: PhoneEvent) => void;

const VOICE_PHRASES: Record<PhoneOwner, string[]> = {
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
const OWNER_AVATAR: Record<PhoneOwner, { text: string; bg: string; pitch: number; wxid: string; sign: string }> = {
  tuan: { text: "團", bg: "#5b7fa6", pitch: 0.8, wxid: "tuan_ade", sign: "寫代碼也要陪老婆和 libie" },
  shu: { text: "鼠", bg: "#c9859b", pitch: 1.28, wxid: "shu_ade", sign: "和 libie 一起，日子慢慢過" },
};

/* WeChat on one person's own phone (owner), and talking to people face
   to face outside. 小團 and 小鼠 each have their own account in the
   social store (social.ts): switching person switches phone, and
   private chats are never shared. */

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Avatar({ contact, size = 44 }: { contact: Contact; size?: number }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center rounded-[10px] font-bold text-white"
      style={{ width: size, height: size, background: contact.color, fontSize: size * 0.42 }}>
      {contact.group ? <Icon name="people" size={size * 0.55} /> : contact.name.replace(/^(同事|顧客|遊客|病人|警員|收銀員|救生員|護士|前台|鄰居|同學|健身房|爆米花|椰子攤|小朋友|探病|急救員)/, "").slice(0, 1)}
    </span>
  );
}

const STICKERS = ["😊", "😂", "🥰", "😭", "😱", "👍", "❤️", "🐱", "🎉", "🙏", "😴", "🤔"];
const QUICK = ["在嗎？", "哈哈哈哈", "好的好的", "週末一起玩嗎？", "libie 向你問好", "晚安啦"];

/* ---------------- conversation ---------------- */

function Bubble({ msg, contact, owner, playing, onPlay }: { msg: Msg; contact: Contact; owner: PhoneOwner; playing: boolean; onPlay: () => void }) {
  const mine = msg.from === "me";
  return (
    <div className={cx("flex items-start gap-2", mine && "flex-row-reverse")}>
      {mine
        ? <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] font-bold text-white" style={{ background: OWNER_AVATAR[owner].bg }}>{OWNER_AVATAR[owner].text}</span>
        : <Avatar contact={contact} size={36} />}
      <div className={cx("max-w-[72%]", mine && "text-right")}>
        {!mine && msg.who && <p className="mb-0.5 text-[12px] text-dim">{msg.who}</p>}
        {msg.kind === "voice" ? (
          <button type="button" aria-label={`播放語音，${msg.secs ?? 3} 秒${playing ? "，播放中" : ""}`} onClick={onPlay}
            className={cx("flex items-center gap-1.5 rounded-[12px] px-3 py-2.5 text-[14px]", mine ? "bg-[#95ec69] text-ink" : "bg-white text-ink shadow-sm")}>
            <span aria-hidden="true" className="flex items-end gap-[2px]">
              {[6, 11, 8, 13, 7].map((h, i) => (
                <span key={i} className={cx("w-[3px] rounded bg-current", playing && "animate-pulse")} style={{ height: h }} />
              ))}
            </span>
            {msg.secs ?? 3}″
          </button>
        ) : msg.kind === "photo" ? (
          <span className="block overflow-hidden rounded-[12px] shadow-sm">
            <PhotoArt photo={photoById(msg.photoId)} className="block h-32 w-44" />
            <span className="block bg-white px-2 py-1 text-left text-[12px] text-dim">{photoById(msg.photoId).label}</span>
          </span>
        ) : msg.kind === "sticker" ? (
          <span className="block px-1 text-[44px] leading-none">{msg.text}</span>
        ) : (
          <p className={cx("inline-block rounded-[12px] px-3 py-2 text-left text-[15px] leading-snug", mine ? "bg-[#95ec69] text-ink" : "bg-white text-ink shadow-sm")}>
            {msg.text}
          </p>
        )}
      </div>
    </div>
  );
}

function Composer({ contact, owner, face = false, onPhoneEvent }: { contact: Contact; owner: PhoneOwner; face?: boolean; onPhoneEvent?: PhoneEventHandler }) {
  const [text, setText] = useState("");
  const [panel, setPanel] = useState<"none" | "sticker" | "quick" | "photo">("none");
  const send = () => {
    const t = text.trim();
    if (!t) return;
    sendChat(owner, contact.id, t, "text", undefined, face);
    setText("");
  };
  return (
    <div className="border-t border-line bg-[#f7f7f7] px-2 pt-2 pb-1">
      {panel === "sticker" && (
        <div className="mb-2 grid grid-cols-6 gap-1" role="group" aria-label="表情">
          {STICKERS.map((s) => (
            <button key={s} type="button" aria-label={`發送表情 ${s}`}
              onClick={() => { sendChat(owner, contact.id, s, "sticker", undefined, face); setPanel("none"); }}
              className="rounded-[10px] bg-white text-[26px]">{s}</button>
          ))}
        </div>
      )}
      {panel === "photo" && (
        <div className="mb-2" role="group" aria-label="相冊，選一張照片發送">
          <p className="mb-1.5 text-[13px] font-semibold text-dim">相冊 · 點一張發送</p>
          <div className="grid grid-cols-4 gap-1.5">
            {allPhotos(owner).slice(0, 12).map((photo) => (
              <button key={photo.id} type="button" aria-label={`發送照片：${photo.label}`}
                onClick={() => { sendChat(owner, contact.id, photo.label, "photo", undefined, face, photo.id); setPanel("none"); }}
                className="overflow-hidden rounded-[10px]">
                <PhotoArt photo={photo} className="block h-16 w-full" />
              </button>
            ))}
          </div>
        </div>
      )}
      {panel === "quick" && (
        <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="快捷短句">
          {QUICK.map((q) => (
            <button key={q} type="button" onClick={() => { sendChat(owner, contact.id, q, "text", undefined, face); setPanel("none"); }}
              className="rounded-full bg-white px-3 text-[14px] shadow-sm">{q}</button>
          ))}
          {contact.topics.map(([q]) => (
            <button key={q} type="button" onClick={() => { sendChat(owner, contact.id, q, "text", undefined, face); setPanel("none"); }}
              className="rounded-full bg-sage-soft px-3 text-[14px] text-sage-deep">{q}</button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label="發送語音消息"
          onClick={() => {
            unlockAudio();
            const phrases = VOICE_PHRASES[owner];
            const phrase = phrases[Math.floor(Date.now() / 1000) % phrases.length]!;
            playSendWhoosh();
            speak(phrase, { pitch: OWNER_AVATAR[owner].pitch, rate: 1.0, emotion: "affection" });
            onPhoneEvent?.({ kind: "voice-send", name: contact.name });
            sendChat(owner, contact.id, phrase, "voice", Math.max(3, Math.round(phrase.length / 4)), face);
          }}
          className="flex w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
          <Icon name="message" size={20} />
        </button>
        <input aria-label={face ? `跟${contact.name}說話` : `發消息給${contact.name}`} value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          placeholder={face ? "說點什麼…" : "發消息…"}
          className="field min-w-0 flex-1" />
        <button type="button" aria-label="表情和快捷短句" aria-expanded={panel !== "none"}
          onClick={() => setPanel(panel === "none" ? "sticker" : "none")}
          className="flex w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
          <Icon name="smile" size={21} />
        </button>
        <button type="button" aria-label="發照片" aria-expanded={panel === "photo"}
          onClick={() => setPanel(panel === "photo" ? "none" : "photo")}
          className="flex w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
          <Icon name="camera" size={20} />
        </button>
        <button type="button" aria-label="快捷短句" onClick={() => setPanel(panel === "quick" ? "none" : "quick")}
          className="flex w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
          <Icon name="plus" size={20} />
        </button>
        <button type="button" onClick={send} disabled={!text.trim()}
          className="shrink-0 rounded-[10px] bg-[#07c160] px-4 text-[15px] font-semibold text-white disabled:opacity-40">
          發送
        </button>
      </div>
    </div>
  );
}

function MessageList({ contact, msgs, owner, face = false, onPhoneEvent }: { contact: Contact; msgs: Msg[]; owner: PhoneOwner; face?: boolean; onPhoneEvent?: PhoneEventHandler }) {
  const ref = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const social = useSocial();
  void social;
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);
  return (
    <div ref={ref} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#ededed] px-3 py-3">
      {msgs.length === 0 && (
        <p className="py-8 text-center text-[14px] text-dim">
          {face ? contact.greeting : "還沒有聊過，說句你好吧。"}
        </p>
      )}
      {msgs.map((m, i) => (
        <Bubble key={i} msg={m} contact={contact} owner={owner} playing={playing === i}
          onPlay={() => {
            unlockAudio();
            stopSpeech();
            playVoiceStart();
            const phrases = VOICE_PHRASES[m.from === "me" ? owner : partnerOf(owner)];
            const spoken = m.text && m.text !== "語音消息" ? m.text : phrases[i % phrases.length]!;
            speak(spoken, { pitch: m.from === "me" ? OWNER_AVATAR[owner].pitch : contact.id.startsWith("partner-") ? OWNER_AVATAR[partnerOf(owner)].pitch : 0.92, rate: 1.0, emotion: m.from === "me" ? "affection" : "happy" });
            onPhoneEvent?.({ kind: "voice-play", name: contact.name });
            setPlaying(i);
            setTimeout(() => setPlaying(null), Math.max(1600, (m.secs ?? 3) * 800));
          }} />
      ))}
      {typingNow(owner, contact.id) && (
        <p className="pl-11 text-[13px] text-dim">{contact.name} 正在輸入…</p>
      )}
    </div>
  );
}

/* ---------------- call ---------------- */

function CallOverlay({ contact, owner, video, onClose, onPhoneEvent }: {
  contact: Contact; owner: PhoneOwner; video: boolean; onClose: () => void; onPhoneEvent?: PhoneEventHandler;
}) {
  // State machine: ringing (incoming, no talking yet) -> talking only after
  // answering; reject or 20s without answering -> missed call.
  const [phase, setPhase] = useState<"ringing" | "talking" | "missed">("ringing");
  const [secs, setSecs] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const ringStopRef = useRef<(() => void) | null>(null);
  const connected = phase === "talking";
  const me = OWNER_NAME[owner];
  const script = [
    { who: contact.name, text: contact.greeting, pitch: contact.id.startsWith("partner-") ? OWNER_AVATAR[partnerOf(owner)].pitch : 0.92 },
    { who: me, text: `喂喂，聽得到嗎？我是${me}，我這邊都好著呢。`, pitch: OWNER_AVATAR[owner].pitch },
    ...contact.replies.map((text, i) => ({
      who: i % 2 === 0 ? contact.name : me,
      text: i % 2 === 0 ? text : "嗯嗯，我聽著呢，libie 也在旁邊。",
      pitch: i % 2 === 0 ? (contact.id.startsWith("partner-") ? OWNER_AVATAR[partnerOf(owner)].pitch : 0.92) : OWNER_AVATAR[owner].pitch,
    })),
  ];
  const lineIndex = connected ? Math.floor(secs / 4) % script.length : -1;
  const current = connected ? script[lineIndex]! : null;
  const line = phase === "missed"
    ? `未接來電：${contact.name}的${video ? "視頻" : "語音"}通話沒有接聽`
    : current ? `${current.who}：${current.text}` : `微信來電：${contact.name}正在呼叫${me}……`;
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");

  useEffect(() => {
    unlockAudio();
    stopSpeech(); // nothing talks before the call is answered
    onPhoneEvent?.({ kind: "ringing", name: contact.name, video });
    const stopRing = startRingtone();
    ringStopRef.current = stopRing;
    const timeout = window.setTimeout(() => {
      stopRing();
      setPhase((p) => { if (p === "ringing") void api.recordMissedCall({ contact: contact.name, kind: video ? "video" : "voice", owner }).catch(() => {}); return p === "ringing" ? "missed" : p; });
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
    ringStopRef.current?.();
    unlockAudio();
    playAnswerBeep();
    setPhase("talking");
    setSecs(0);
    onPhoneEvent?.({ kind: "talking", name: contact.name, video });
  };
  const reject = () => {
    ringStopRef.current?.();
    playHangupBeep();
    void api.recordMissedCall({ contact: contact.name, kind: video ? "video" : "voice", owner }).catch(() => {});
    setPhase("missed");
    onPhoneEvent?.({ kind: "ended", name: contact.name, video });
  };
  const hangUp = () => {
    playHangupBeep();
    onPhoneEvent?.({ kind: "ended", name: contact.name, video });
    onClose();
  };

  return (
    <div className="fixed inset-x-3 top-[10dvh] bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] z-40 mx-auto flex max-w-[440px] flex-col items-center justify-start gap-3 overflow-y-auto rounded-[18px] px-4 py-4 text-white"
      style={{ background: video ? `linear-gradient(160deg, ${contact.color}, #2c2c2c)` : "linear-gradient(160deg,#3a3f4a,#1d1f26)" }}
      role="dialog" aria-label={`${video ? "視頻" : "語音"}通話：${contact.name}`}>
      <div className="flex flex-col items-center gap-1.5 text-center">
        <span className={phase === "ringing" ? "phone-ringing" : ""}>
          <Avatar contact={contact} size={52} />
        </span>
        <p className="text-[20px] font-bold">{contact.name}</p>
        <p role="status" className="text-[14px] opacity-90">
          {phase === "ringing" ? `微信${video ? "視頻" : "語音"}來電，${me}的手機響鈴中…`
            : phase === "missed" ? `未接來電（記在${me}的手機上）`
            : `通話中 ${mm}:${ss}`}
        </p>
        {phase === "ringing" && (
          <span aria-hidden="true" className="flex items-end gap-1">
            {[10, 16, 22, 16, 10].map((hgt, i) => (
              <span key={i} className="ring-wave w-[4px] rounded bg-white/85" style={{ height: hgt, animationDelay: `${i * 0.13}s` }} />
            ))}
          </span>
        )}
        <p className="max-w-[280px] rounded-[12px] bg-black/35 px-3 py-2 text-[15px] leading-snug">
          {connected && speaker ? "說話中：" : ""}{line}
        </p>
        {connected && (
          <span aria-hidden="true" className="flex items-end gap-1">
            {[8, 15, 20, 13, 18, 10].map((hgt, i) => (
              <span key={i} className="talk-wave w-[4px] rounded bg-[#95ec69]" style={{ height: hgt, animationDelay: `${i * 0.11}s` }} />
            ))}
          </span>
        )}
        {muted && connected && <p className="text-[13px] opacity-80">你已靜音，對方聽不到你說話</p>}
        {!speaker && connected && <p className="text-[13px] opacity-80">揚聲器已關，只看字幕</p>}
      </div>
      {video && connected && (
        <div className="absolute top-4 right-4 flex h-28 w-20 flex-col items-center justify-center gap-1 rounded-[12px] bg-black/45 text-[12px]">
          <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-[9px] font-bold" style={{ background: OWNER_AVATAR[owner].bg }}>{OWNER_AVATAR[owner].text}</span>
          {me}
        </div>
      )}
      {phase === "ringing" ? (
        <div className="mt-auto flex items-end gap-12 pb-1">
          <div className="flex flex-col items-center gap-1.5">
            <button type="button" aria-label="拒絕接聽" onClick={reject}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fa5151]">
              <span className="rotate-[135deg]"><Icon name="phoneCall" size={28} /></span>
            </button>
            <span className="text-[13px]">拒絕</span>
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <button type="button" aria-label="接聽電話" onClick={answer}
              className="phone-ringing flex h-16 w-16 items-center justify-center rounded-full bg-[#07c160]">
              <Icon name="phoneCall" size={28} />
            </button>
            <span className="text-[13px]">接聽</span>
          </div>
        </div>
      ) : phase === "missed" ? (
        <div className="mt-auto flex items-end gap-8 pb-1">
          <button type="button" aria-label="回撥電話" onClick={() => { ringStopRef.current = startRingtone(); setPhase("ringing"); setSecs(0); onPhoneEvent?.({ kind: "ringing", name: contact.name, video }); }}
            className="rounded-full bg-[#07c160] px-6 py-3.5 text-[16px] font-bold">回撥</button>
          <button type="button" aria-label="關閉未接來電" onClick={onClose}
            className="rounded-full bg-white/20 px-6 py-3.5 text-[16px] font-bold">關閉</button>
        </div>
      ) : (
        <div className="mt-auto flex items-end gap-8 pb-1">
          <button type="button" aria-label={muted ? "取消靜音" : "靜音"} aria-pressed={muted} onClick={() => setMuted(!muted)}
            className={cx("flex h-14 w-14 items-center justify-center rounded-full", muted ? "bg-white text-ink" : "bg-white/20")}>
            <Icon name="message" size={24} />
          </button>
          <button type="button" aria-label="掛斷" onClick={hangUp}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fa5151]">
            <span className="rotate-[135deg]"><Icon name="phoneCall" size={28} /></span>
          </button>
          <button type="button" aria-label={speaker ? "關閉揚聲器" : "打開揚聲器"} aria-pressed={speaker}
            onClick={() => { setSpeaker(!speaker); if (speaker) stopSpeech(); }}
            className={cx("flex h-14 w-14 items-center justify-center rounded-full", speaker ? "bg-white text-ink" : "bg-white/20")}>
            <Icon name="bell" size={24} />
          </button>
        </div>
      )}
    </div>
  );
}

/* Missed calls belong to the phone that missed them. */
function MissedCalls({ owner }: { owner: PhoneOwner }) {
  const [calls, setCalls] = useState<{ id: number; contact: string; kind: string; at: number }[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => { void api.listMissedCalls({ owner }).then((r) => { if (live) setCalls(r.calls); }).catch(() => {}); };
    load();
    const t = setInterval(load, 15000);
    return () => { live = false; clearInterval(t); };
  }, [owner]);
  if (!calls.length) return null;
  return (
    <div className="mx-3 mb-2 rounded-[10px] bg-[#fdecec] px-3 py-2" role="status" aria-label={`未接來電記錄，${OWNER_NAME[owner]}的手機`}>
      <p className="text-[14px] font-bold text-[#b34f38]">未接來電（{OWNER_NAME[owner]}的手機）</p>
      {calls.slice(0, 3).map((c) => (
        <p key={c.id} className="text-[13px] text-ink">{c.contact}的{c.kind === "video" ? "視頻" : "語音"}通話未接 · {new Date(c.at).toLocaleString("zh-TW", { timeZone: "Australia/Adelaide", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
      ))}
    </div>
  );
}

/* ---------------- WeChat ---------------- */

type WxTab = "chats" | "contacts" | "discover" | "me";

export function WeChatPage({ owner, openChatId, nonce, onPhoneEvent }: { owner: PhoneOwner; openChatId?: string | null; nonce?: number; onPhoneEvent?: PhoneEventHandler }) {
  const social = useSocial();
  const account = social.accounts[owner];
  const me = OWNER_NAME[owner];
  const [tab, setTab] = useState<WxTab>("chats");
  const [chatId, setChatId] = useState<string | null>(null);
  const [call, setCall] = useState<{ id: string; video: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [momentText, setMomentText] = useState("");
  const [momentPhoto, setMomentPhoto] = useState<string | undefined>(undefined);
  const [pickMomentPhoto, setPickMomentPhoto] = useState(false);
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [fun, setFun] = useState("");
  const [toggles, setToggles] = useState({ notify: true, sound: true, shake: false });

  useEffect(() => {
    if (openChatId) { setTab("chats"); setChatId(openChatId); markRead(owner, openChatId); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  const friends = contactsFor(owner).filter((x) => account.friends.includes(x.id));
  const chatList = friends
    .map((x) => ({ x, last: account.messages[x.id]?.at(-1), unread: account.unread[x.id] ?? 0 }))
    .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
  const totalUnread = chatList.reduce((n, q) => n + q.unread, 0);
  const chat = chatId ? contactById(chatId) : undefined;
  const say = (t: string) => { setNotice(t); setTimeout(() => setNotice(""), 2600); };

  const openChat = (id: string) => { setChatId(id); markRead(owner, id); };

  if (chat) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px]">
        <div className="flex items-center gap-1 bg-[#ededed] px-1 py-1">
          <button type="button" aria-label="返回聊天列表" onClick={() => setChatId(null)}
            className="flex w-11 items-center justify-center"><Icon name="back" size={22} /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-bold">{chat.name}</p>
            <p className="truncate text-[12px] text-dim">{typingNow(owner, chat.id) ? "正在輸入…" : chat.role}</p>
          </div>
          <button type="button" aria-label={`語音通話：${chat.name}`} onClick={() => { unlockAudio(); setCall({ id: chat.id, video: false }); }}
            className="flex w-11 items-center justify-center text-sage-deep"><Icon name="phoneCall" size={21} /></button>
          <button type="button" aria-label={`視頻通話：${chat.name}`} onClick={() => { unlockAudio(); setCall({ id: chat.id, video: true }); }}
            className="flex w-11 items-center justify-center text-sage-deep"><Icon name="camera" size={22} /></button>
        </div>
        <MessageList contact={chat} msgs={account.messages[chat.id] ?? []} owner={owner} onPhoneEvent={onPhoneEvent} />
        <Composer contact={chat} owner={owner} onPhoneEvent={onPhoneEvent} />
        {call && <CallOverlay contact={contactById(call.id)!} owner={owner} video={call.video} onClose={() => setCall(null)} onPhoneEvent={onPhoneEvent} />}
      </div>
    );
  }

  const searchHits = query.trim()
    ? contactsFor(owner).filter((x) => !account.friends.includes(x.id) && (x.name.includes(query.trim()) || x.wxid.includes(query.trim()) || x.role.includes(query.trim())))
    : [];
  const maybe = [...NPC_CONTACTS.filter((x) => (social.metCount[x.id] ?? 0) > 0 && !account.friends.includes(x.id)),
    ...contactsFor(owner).filter((x) => x.id === "find-zihan" && !account.friends.includes(x.id))];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] bg-[#ededed]">
      <div className="flex items-center justify-between bg-[#ededed] px-4 py-2.5">
        <p className="text-[17px] font-bold">
          {{ chats: "微信", contacts: "通訊錄", discover: "發現", me: "我" }[tab]}
          {tab === "chats" && totalUnread > 0 && <span className="text-dim">（{totalUnread}）</span>}
        </p>
        <button type="button" aria-label="添加朋友" onClick={() => setTab("contacts")}
          className="flex w-11 items-center justify-center"><Icon name="plus" size={22} /></button>
      </div>
      <MissedCalls owner={owner} />
      {notice && <p role="status" className="mx-3 mb-2 rounded-[10px] bg-sage-soft px-3 py-2 text-[14px] text-sage-deep">{notice}</p>}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "chats" && (
          <ul className="divide-y divide-line bg-white">
            {chatList.map(({ x, last, unread }) => (
              <li key={x.id}>
                <button type="button" onClick={() => openChat(x.id)} aria-label={`打開與${x.name}的聊天`}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
                  <span className="relative">
                    <Avatar contact={x} size={48} />
                    {unread > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#fa5151] px-1 text-[12px] font-bold text-white">{unread}</span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[16px] font-semibold">{x.name}</span>
                      <span className="shrink-0 text-[12px] text-dim">{last ? timeLabel(last.at) : ""}</span>
                    </span>
                    <span className="block truncate text-[14px] text-dim">
                      {last ? (last.kind === "voice" ? "[語音]" : last.kind === "photo" ? "[照片]" : last.kind === "sticker" ? "[表情]" : `${last.who ? `${last.who}：` : ""}${last.text}`) : x.sign}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {tab === "contacts" && (
          <div className="space-y-3 pb-3">
            <div className="grid grid-cols-3 gap-2 px-3 pt-1">
              <button type="button" aria-label="添加好友，搜索微信號或手機號"
                onClick={() => say("在下面輸入微信號、手機號或名字，就能搜索添加好友")}
                className="flex flex-col items-center gap-1 rounded-[12px] bg-[#07c160] py-3 text-[14px] font-bold text-white">
                <Icon name="plus" size={24} />添加好友
              </button>
              <button type="button" aria-label="掃一掃添加好友"
                onClick={() => {
                  const pool = NPC_CONTACTS.filter((x) => !account.friends.includes(x.id));
                  const x = pool[0];
                  if (x) { addFriend(owner, x.id); say(`掃一掃成功，已添加 ${x.name} 為好友，去聊天吧`); }
                  else say("掃一掃：附近的人都已經是好友啦");
                }}
                className="flex flex-col items-center gap-1 rounded-[12px] bg-white py-3 text-[14px] font-semibold">
                <Icon name="camera" size={24} />掃一掃
              </button>
              <button type="button" aria-label="手機號添加好友"
                onClick={() => say("輸入對方的手機號或微信號搜索，就能添加好友")}
                className="flex flex-col items-center gap-1 rounded-[12px] bg-white py-3 text-[14px] font-semibold">
                <Icon name="phoneCall" size={24} />手機號
              </button>
            </div>
            <div className="bg-white px-3 py-2">
              <div className="flex items-center gap-2 rounded-[10px] bg-[#ededed] px-3">
                <Icon name="search" size={18} />
                <input aria-label="搜索微信號、手機號或名字添加好友" value={query} onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索微信號／手機號／名字，添加好友" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
              </div>
              {query.trim() && (
                searchHits.length ? (
                  <ul className="mt-2 divide-y divide-line">
                    {searchHits.map((x) => (
                      <li key={x.id} className="flex items-center gap-3 py-2">
                        <Avatar contact={x} size={42} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold">{x.name}</span>
                          <span className="block truncate text-[13px] text-dim">微信號：{x.wxid} · {x.role}</span>
                        </span>
                        <button type="button" aria-label={`添加好友：${x.name}`}
                          onClick={() => { addFriend(owner, x.id); say(`已添加 ${x.name} 為好友，去打個招呼吧`); }}
                          className="rounded-[9px] bg-[#07c160] px-3.5 text-[14px] font-semibold text-white">加好友</button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="py-3 text-center text-[14px] text-dim">沒有找到這個人，換個微信號試試。</p>
              )}
            </div>

            {account.requests.length > 0 && (
              <section aria-label="新的朋友" className="bg-white px-3 py-2">
                <h3 className="py-1 text-[14px] font-bold text-dim">新的朋友</h3>
                <ul className="divide-y divide-line">
                  {account.requests.map((id) => {
                    const x = contactById(id);
                    if (!x) return null;
                    return (
                      <li key={id} className="flex items-center gap-3 py-2">
                        <Avatar contact={x} size={42} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold">{x.name}</span>
                          <span className="block truncate text-[13px] text-dim">{x.greeting}</span>
                        </span>
                        <button type="button" aria-label={`通過好友請求：${x.name}`}
                          onClick={() => { addFriend(owner, id); say(`已通過，${x.name} 是你的好友了`); }}
                          className="rounded-[9px] bg-[#07c160] px-3 text-[14px] font-semibold text-white">通過</button>
                        <button type="button" aria-label={`拒絕好友請求：${x.name}`}
                          onClick={() => declineRequest(owner, id)}
                          className="rounded-[9px] bg-tile px-3 text-[14px] font-semibold text-dim">拒絕</button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {maybe.length > 0 && (
              <section aria-label="可能認識的人" className="bg-white px-3 py-2">
                <h3 className="py-1 text-[14px] font-bold text-dim">可能認識的人</h3>
                <ul className="divide-y divide-line">
                  {maybe.map((x) => (
                    <li key={x.id} className="flex items-center gap-3 py-2">
                      <Avatar contact={x} size={42} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{x.name}</span>
                        <span className="block truncate text-[13px] text-dim">
                          {(social.metCount[x.id] ?? 0) > 0 ? `在${x.role.split(" · ")[0]}見過面` : x.role}
                        </span>
                      </span>
                      <button type="button" aria-label={`添加好友：${x.name}`}
                        onClick={() => { addFriend(owner, x.id); say(`已添加 ${x.name} 為好友`); }}
                        className="rounded-[9px] bg-[#07c160] px-3.5 text-[14px] font-semibold text-white">加好友</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-label="好友列表" className="bg-white px-3 py-2">
              <h3 className="py-1 text-[14px] font-bold text-dim">好友（{friends.length}）</h3>
              <ul className="divide-y divide-line">
                {friends.map((x) => (
                  <li key={x.id}>
                    <button type="button" onClick={() => { setTab("chats"); openChat(x.id); }} aria-label={`與${x.name}聊天`}
                      className="flex w-full items-center gap-3 py-2 text-left">
                      <Avatar contact={x} size={42} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{x.name}</span>
                        <span className="block truncate text-[13px] text-dim">{x.role}{x.sign ? ` · ${x.sign}` : ""}</span>
                      </span>
                      <Icon name="message" size={19} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {tab === "discover" && (
          <div className="space-y-3 pb-3">
            <div className="grid grid-cols-3 gap-2 px-3 pt-1">
              <button type="button" aria-label="掃一掃"
                onClick={() => setFun(`掃一掃：掃到了${me}的微信名片，微信號 ${OWNER_AVATAR[owner].wxid}。`)}
                className="flex flex-col items-center gap-1 rounded-[12px] bg-white py-3 text-[14px] font-semibold">
                <Icon name="camera" size={24} />掃一掃
              </button>
              <button type="button" aria-label="搖一搖"
                onClick={() => {
                  const pool = NPC_CONTACTS.filter((x) => !account.friends.includes(x.id));
                  const x = pool[Math.floor(Math.random() * pool.length)];
                  setFun(x ? `搖一搖：搖到了${x.role.split(" · ")[0]}的${x.name}，去通訊錄加好友吧。` : "搖一搖：附近的人都已經是好友啦。");
                }}
                className="flex flex-col items-center gap-1 rounded-[12px] bg-white py-3 text-[14px] font-semibold">
                <Icon name="refresh" size={24} />搖一搖
              </button>
              <button type="button" aria-label="附近的人"
                onClick={() => setFun(`附近的人：${NPC_CONTACTS.filter((x) => !account.friends.includes(x.id)).slice(0, 3).map((x) => x.name).join("、")}……出門走走就能遇見他們。`)}
                className="flex flex-col items-center gap-1 rounded-[12px] bg-white py-3 text-[14px] font-semibold">
                <Icon name="pin" size={24} />附近的人
              </button>
            </div>
            {fun && <p role="status" className="mx-3 rounded-[10px] bg-white px-3 py-2 text-[14px]">{fun}</p>}

            <section aria-label="朋友圈" className="bg-white px-3 py-2">
              <h3 className="py-1 text-[15px] font-bold">朋友圈</h3>
              <div className="mb-3 flex gap-2">
                <input aria-label="發表朋友圈" value={momentText} onChange={(e) => setMomentText(e.target.value)}
                  placeholder="分享小家的日常…" className="field min-w-0 flex-1" />
                <button type="button" aria-label="朋友圈配圖，選照片" aria-expanded={pickMomentPhoto}
                  onClick={() => setPickMomentPhoto(!pickMomentPhoto)}
                  className="flex w-11 shrink-0 items-center justify-center rounded-[10px] bg-tile">
                  <Icon name="camera" size={20} />
                </button>
                <button type="button" disabled={!momentText.trim() && !momentPhoto}
                  onClick={() => { postMoment(owner, momentText.trim() || "分享小家的日常", momentPhoto); setMomentText(""); setMomentPhoto(undefined); setPickMomentPhoto(false); say("朋友圈發表成功"); }}
                  className="shrink-0 rounded-[10px] bg-[#07c160] px-4 text-[15px] font-semibold text-white disabled:opacity-40">發表</button>
              </div>
              {pickMomentPhoto && (
                <div className="mb-3 grid grid-cols-4 gap-1.5" role="group" aria-label="選一張照片發朋友圈">
                  {allPhotos(owner).slice(0, 12).map((photo) => (
                    <button key={photo.id} type="button" aria-label={`朋友圈配圖：${photo.label}`} aria-pressed={momentPhoto === photo.id}
                      onClick={() => setMomentPhoto(momentPhoto === photo.id ? undefined : photo.id)}
                      className={cx("overflow-hidden rounded-[10px]", momentPhoto === photo.id && "outline-3 outline-[#07c160]")}>
                      <PhotoArt photo={photo} className="block h-16 w-full" />
                    </button>
                  ))}
                </div>
              )}
              {momentPhoto && <p role="status" className="mb-2 text-[13px] text-sage-deep">已選照片：{photoById(momentPhoto).label}</p>}
              <ul className="space-y-4">
                {social.moments.map((m) => {
                  const author = m.authorId === "tuan" || m.authorId === "shu" || m.authorId === "me" ? null : contactById(m.authorId);
                  const authorOwner: PhoneOwner = m.authorId === "tuan" ? "tuan" : "shu";
                  const liked = m.likes.includes(me);
                  return (
                    <li key={m.id} className="flex gap-2.5">
                      {author ? <Avatar contact={author} size={42} />
                        : <span aria-hidden="true" className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[10px] font-bold text-white" style={{ background: OWNER_AVATAR[authorOwner].bg }}>{OWNER_AVATAR[authorOwner].text}</span>}
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-[#576b95]">{author?.name ?? OWNER_NAME[authorOwner]}</p>
                        <p className="text-[15px] leading-snug">{m.text}</p>
                        {m.photoId ? <PhotoArt photo={photoById(m.photoId)} className="mt-1.5 block h-36 w-48 rounded-[10px]" /> : <div aria-hidden="true" className="mt-1.5 h-24 w-36 rounded-[10px]" style={{ background: m.hue }} />}
                        <div className="mt-1 flex items-center gap-3">
                          <span className="text-[12px] text-dim">{timeLabel(m.at)}</span>
                          <button type="button" aria-label={`點贊朋友圈：${m.text}`} aria-pressed={liked} onClick={() => likeMoment(owner, m.id)}
                            className={cx("flex items-center gap-1 px-2 text-[13px] font-semibold", liked ? "text-[#e0304a]" : "text-dim")}>
                            <Icon name="heart" size={15} />{m.likes.length || "贊"}
                          </button>
                        </div>
                        {(m.likes.length > 0 || m.comments.length > 0) && (
                          <div className="mt-1 rounded-[8px] bg-[#f7f7f7] px-2.5 py-1.5 text-[13px]">
                            {m.likes.length > 0 && <p className="text-[#576b95]">♥ {m.likes.join("、")}</p>}
                            {m.comments.map((cm, i) => (
                              <p key={i}><span className="font-semibold text-[#576b95]">{cm.who}：</span>{cm.text}</p>
                            ))}
                          </div>
                        )}
                        <div className="mt-1 flex gap-1.5">
                          <input aria-label={`評論朋友圈：${m.text}`} value={commentDraft[m.id] ?? ""}
                            onChange={(e) => setCommentDraft({ ...commentDraft, [m.id]: e.target.value })}
                            placeholder="評論…" className="min-h-[40px] min-w-0 flex-1 rounded-[9px] border border-line bg-white px-2.5 text-[14px] outline-none" />
                          <button type="button" aria-label="發送評論" disabled={!(commentDraft[m.id] ?? "").trim()}
                            onClick={() => { commentMoment(owner, m.id, commentDraft[m.id]!.trim()); setCommentDraft({ ...commentDraft, [m.id]: "" }); }}
                            className="shrink-0 rounded-[9px] bg-tile px-3 text-[14px] font-semibold disabled:opacity-40">評論</button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}

        {tab === "me" && (
          <div className="space-y-3 pb-3">
            <section className="flex items-center gap-3 bg-white px-4 py-4" aria-label="個人資料">
              <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[14px] text-[26px] font-bold text-white" style={{ background: OWNER_AVATAR[owner].bg }}>{OWNER_AVATAR[owner].text}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[19px] font-bold">{me}</p>
                <p className="text-[14px] text-dim">微信號：{OWNER_AVATAR[owner].wxid}</p>
                <p className="text-[14px] text-dim">{OWNER_AVATAR[owner].sign}</p>
              </div>
              <span aria-label="我的二維碼" role="img" className="grid shrink-0 grid-cols-5 gap-[2px] rounded-[8px] bg-white p-1.5 shadow-sm">
                {[1,1,1,0,1, 1,0,1,0,0, 1,1,1,1,0, 0,1,0,1,1, 1,0,1,0,1].map((b, i) => (
                  <span key={i} className={cx("h-[7px] w-[7px]", b ? "bg-ink" : "bg-white")} />
                ))}
              </span>
            </section>
            <section className="divide-y divide-line bg-white" aria-label="錢包和收藏">
              <p className="flex items-center gap-3 px-4 py-3 text-[15px]"><span className="text-[#07c160]"><Icon name="wallet" size={21} /></span>錢包<span className="ml-auto text-dim">餘額 ¥520.00</span></p>
              <p className="flex items-center gap-3 px-4 py-3 text-[15px]"><span className="text-[#e08a4c]"><Icon name="star" size={21} /></span>收藏<span className="ml-auto text-dim">libie 的照片 ×12</span></p>
              <p className="flex items-center gap-3 px-4 py-3 text-[15px]"><span className="text-[#5b7fa6]"><Icon name="camera" size={21} /></span>朋友圈相冊<span className="ml-auto text-dim">{social.moments.filter((m) => m.authorId === owner || (owner === "shu" && m.authorId === "me")).length} 條</span></p>
            </section>
            <section className="divide-y divide-line bg-white" aria-label="設置">
              {([["notify", "消息通知"], ["sound", "新消息提示音"], ["shake", "搖一搖找朋友"]] as const).map(([key, label]) => (
                <div key={key} className="flex items-center gap-3 px-4 py-2">
                  <span className="flex-1 text-[15px]">{label}</span>
                  <button type="button" role="switch" aria-checked={toggles[key]} aria-label={label}
                    onClick={() => setToggles({ ...toggles, [key]: !toggles[key] })}
                    className={cx("relative h-8 w-14 shrink-0 rounded-full transition-colors", toggles[key] ? "bg-[#07c160]" : "bg-line")}>
                    <span className={cx("absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all", toggles[key] ? "left-7" : "left-1")} />
                  </button>
                </div>
              ))}
            </section>
          </div>
        )}
      </div>

      <nav aria-label="微信分頁" className="grid grid-cols-4 border-t border-line bg-[#f7f7f7]">
        {([["chats", "message", "微信"], ["contacts", "people", "通訊錄"], ["discover", "globe", "發現"], ["me", "person", "我"]] as const).map(([id, icon, label]) => (
          <button key={id} type="button" aria-label={id === "chats" && totalUnread ? `微信，${totalUnread} 條未讀` : label}
            aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}
            className={cx("relative flex flex-col items-center gap-0.5 py-1.5 text-[12px] font-semibold", tab === id ? "text-[#07c160]" : "text-dim")}>
            <Icon name={icon} size={23} />
            {label}
            {id === "chats" && totalUnread > 0 && (
              <span className="absolute top-1 right-[22%] flex h-5 min-w-5 items-center justify-center rounded-full bg-[#fa5151] px-1 text-[12px] font-bold text-white">{totalUnread}</span>
            )}
            {id === "contacts" && account.requests.length > 0 && (
              <span className="absolute top-1 right-[22%] flex h-5 min-w-5 items-center justify-center rounded-full bg-[#fa5151] px-1 text-[12px] font-bold text-white">{account.requests.length}</span>
            )}
          </button>
        ))}
      </nav>
      {call && <CallOverlay contact={contactById(call.id)!} owner={owner} video={call.video} onClose={() => setCall(null)} onPhoneEvent={onPhoneEvent} />}
    </div>
  );
}

/* ---------------- face to face, outside ---------------- */

export function NpcPanel({ id, owner, onOpenWeChat, onPhoneEvent }: { id: string; owner: PhoneOwner; onOpenWeChat: (id: string) => void; onPhoneEvent?: PhoneEventHandler }) {
  const social = useSocial();
  const contact = contactById(id);
  const [added, setAdded] = useState(false);
  useEffect(() => { meetNpc(id); }, [id]);
  if (!contact) return <p className="py-6 text-center text-dim">這個人走開了。</p>;
  const friend = isFriend(owner, id);
  const met = social.metCount[id] ?? 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px]">
      <div className="flex items-center gap-3 bg-white px-3 py-2.5">
        <Avatar contact={contact} size={52} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-bold">{contact.name}</p>
          <p className="truncate text-[13px] text-dim">{contact.role}{met > 1 ? ` · 見過 ${met} 次` : " · 第一次見面"}</p>
          <p className="truncate text-[13px] text-dim">{contact.sign}</p>
        </div>
        {friend ? (
          <button type="button" onClick={() => onOpenWeChat(id)} aria-label={`在微信裡和${contact.name}聊天`}
            className="shrink-0 rounded-[10px] bg-[#07c160] px-3.5 text-[14px] font-semibold text-white">
            發微信
          </button>
        ) : (
          <button type="button" aria-label={`加${contact.name}為微信好友`}
            onClick={() => { addFriend(owner, id); setAdded(true); }}
            className="shrink-0 rounded-[10px] bg-[#07c160] px-3.5 text-[14px] font-semibold text-white">
            加微信好友
          </button>
        )}
      </div>
      {added && (
        <p role="status" className="bg-sage-soft px-3 py-2 text-[14px] text-sage-deep">
          已添加 {contact.name} 為{OWNER_NAME[owner]}的微信好友，{contact.name} 發來了第一條消息。
          <button type="button" onClick={() => onOpenWeChat(id)} className="ml-2 font-bold underline">去微信看看</button>
        </p>
      )}
      <MessageList contact={contact} msgs={social.met[id] ?? []} owner={owner} face onPhoneEvent={onPhoneEvent} />
      <Composer contact={contact} owner={owner} face onPhoneEvent={onPhoneEvent} />
    </div>
  );
}
