/* ------------------------------------------------------------------ */
/* WeChat Discover (Moments) & Me profile tabs extracted from WeChat. */
/* ------------------------------------------------------------------ */

import { useState } from "react";
import { cx, Icon } from "../../HomeUI";
import {
  commentMoment, contactById, likeMoment, NPC_CONTACTS,
  OWNER_NAME, postMoment, timeLabel, type PhoneOwner, type useSocial,
} from "../../social";
import { PhotoArt, allPhotos, photoById } from "../../photos";
import { Avatar, OWNER_AVATAR } from "./shared";

type SocialState = ReturnType<typeof useSocial>;
type AccountState = SocialState["accounts"][PhoneOwner];

function MomentCard(p: {
  m: SocialState["moments"][number];
  owner: PhoneOwner;
  me: string;
  draft: string;
  setDraft: (v: string) => void;
}) {
  const m = p.m;
  const author = m.authorId === "tuan" || m.authorId === "shu" || m.authorId === "me" ? null : contactById(m.authorId);
  const authorOwner: PhoneOwner = m.authorId === "tuan" ? "tuan" : "shu";
  const liked = m.likes.includes(p.me);
  return (
    <li className="flex gap-2.5">
      {author ? <Avatar contact={author} size={42} /> : (
        <span
          aria-hidden="true"
          className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full font-bold text-white"
          style={{ background: OWNER_AVATAR[authorOwner].bg }}
        >
          {OWNER_AVATAR[authorOwner].text}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-sage-deep">{author?.name ?? OWNER_NAME[authorOwner]}</p>
        <p className="text-[15px] leading-snug">{m.text}</p>
        {m.photoId ? (
          <PhotoArt photo={photoById(m.photoId)} className="mt-1.5 block h-36 w-48 rounded-[10px]" />
        ) : (
          <div aria-hidden="true" className="mt-1.5 h-24 w-36 rounded-[10px]" style={{ background: m.hue }} />
        )}
        <div className="mt-1 flex items-center gap-3">
          <span className="text-[13px] text-dim">{timeLabel(m.at)}</span>
          <button
            type="button"
            aria-label={`點贊朋友圈：${m.text}`}
            aria-pressed={liked}
            onClick={() => likeMoment(p.owner, m.id)}
            className={cx("flex min-w-11 items-center justify-center gap-1 px-2 text-[13px] font-semibold", liked ? "text-[#b04468]" : "text-dim")}
          >
            <Icon name="heart" size={15} />{m.likes.length || "贊"}
          </button>
        </div>
        {(m.likes.length > 0 || m.comments.length > 0) && (
          <div className="mt-1 rounded-[12px] bg-white px-3 py-1.5 text-[13px]">
            {m.likes.length > 0 && <p className="text-sage-deep">♥ {m.likes.join("、")}</p>}
            {m.comments.map((cm, i) => <p key={i}><span className="font-semibold text-sage-deep">{cm.who}：</span>{cm.text}</p>)}
          </div>
        )}
        <div className="mt-1 flex gap-1.5">
          <input
            aria-label={`評論朋友圈：${m.text}`}
            value={p.draft}
            onChange={(e) => p.setDraft(e.target.value)}
            placeholder="評論…"
            className="field min-w-0 flex-1"
          />
          <button
            type="button"
            aria-label="發送評論"
            disabled={!p.draft.trim()}
            onClick={() => { commentMoment(p.owner, m.id, p.draft.trim()); p.setDraft(""); }}
            className="press shrink-0 rounded-full bg-white px-3 text-[14px] font-semibold disabled:opacity-40"
          >
            評論
          </button>
        </div>
      </div>
    </li>
  );
}

function MomentComposer(p: { owner: PhoneOwner; say: (t: string) => void }) {
  const [text, setText] = useState("");
  const [photoId, setPhotoId] = useState<string | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const publish = () => {
    postMoment(p.owner, text.trim() || "分享小家的日常", photoId);
    setText(""); setPhotoId(undefined); setPicking(false); p.say("朋友圈發表成功");
  };
  return (
    <>
      <div className="mb-3 flex gap-2">
        <input aria-label="發表朋友圈" value={text} onChange={(e) => setText(e.target.value)} placeholder="分享小家的日常…" className="field min-w-0 flex-1" />
        <button
          type="button"
          aria-label="朋友圈配圖，選照片"
          aria-expanded={picking}
          onClick={() => setPicking(!picking)}
          className="press flex w-11 shrink-0 items-center justify-center rounded-full bg-white"
        >
          <Icon name="camera" size={20} />
        </button>
        <button
          type="button"
          disabled={!text.trim() && !photoId}
          onClick={publish}
          className="press shrink-0 rounded-full bg-sage px-4 text-[15px] font-semibold text-white disabled:opacity-40"
        >
          發表
        </button>
      </div>
      {picking && (
        <div className="mb-3 grid grid-cols-4 gap-1.5" role="group" aria-label="選一張照片發朋友圈">
          {allPhotos(p.owner).slice(0, 12).map((photo) => (
            <button
              key={photo.id}
              type="button"
              aria-label={`朋友圈配圖：${photo.label}`}
              aria-pressed={photoId === photo.id}
              onClick={() => setPhotoId(photoId === photo.id ? undefined : photo.id)}
              className={cx("overflow-hidden rounded-[14px]", photoId === photo.id && "outline-3 outline-sage")}
            >
              <PhotoArt photo={photo} className="block h-16 w-full" />
            </button>
          ))}
        </div>
      )}
      {photoId && <p role="status" className="mb-2 text-[13px] text-sage-deep">已選照片：{photoById(photoId).label}</p>}
    </>
  );
}

export function DiscoverTab(p: { owner: PhoneOwner; me: string; account: AccountState; social: SocialState; say: (t: string) => void }) {
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [fun, setFun] = useState("");
  const tileCls = "press flex flex-col items-center gap-1 rounded-[18px] bg-tile py-3 text-[14px] font-semibold";
  const shake = () => {
    const pool = NPC_CONTACTS.filter((x) => !p.account.friends.includes(x.id));
    const x = pool[Math.floor(Math.random() * pool.length)];
    setFun(x ? `搖一搖：搖到了${x.role.split(" · ")[0]}的${x.name}，去通訊錄加好友吧。` : "搖一搖：附近的人都已經是好友啦。");
  };
  const nearby = () => {
    const names = NPC_CONTACTS.filter((x) => !p.account.friends.includes(x.id)).slice(0, 3).map((x) => x.name).join("、");
    setFun(`附近的人：${names}……出門走走就能遇見他們。`);
  };
  return (
    <div className="space-y-3 pb-3">
      <div className="grid grid-cols-3 gap-2">
        <button type="button" aria-label="掃一掃" onClick={() => setFun(`掃一掃：掃到了${p.me}的微信名片，微信號 ${OWNER_AVATAR[p.owner].wxid}。`)} className={tileCls}>
          <Icon name="camera" size={24} />掃一掃
        </button>
        <button type="button" aria-label="搖一搖" onClick={shake} className={tileCls}><Icon name="refresh" size={24} />搖一搖</button>
        <button type="button" aria-label="附近的人" onClick={nearby} className={tileCls}><Icon name="pin" size={24} />附近的人</button>
      </div>
      {fun && <p role="status" className="rounded-[18px] bg-sage-soft px-3.5 py-2.5 text-[14px] text-sage-deep">{fun}</p>}
      <section aria-label="朋友圈" className="rounded-[18px] bg-tile px-3.5 py-2">
        <h3 className="py-1 text-[15px] font-bold">朋友圈</h3>
        <MomentComposer owner={p.owner} say={p.say} />
        <ul className="space-y-4">
          {p.social.moments.map((m) => (
            <MomentCard
              key={m.id} m={m} owner={p.owner} me={p.me}
              draft={commentDraft[m.id] ?? ""}
              setDraft={(v) => setCommentDraft({ ...commentDraft, [m.id]: v })}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}

const QR_BITS = [1, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1];
const TOGGLE_ITEMS = [["notify", "消息通知"], ["sound", "新消息提示音"], ["shake", "搖一搖找朋友"]] as const;

export function MeTab(p: { owner: PhoneOwner; me: string; social: SocialState }) {
  const [toggles, setToggles] = useState({ notify: true, sound: true, shake: false });
  const myMoments = p.social.moments.filter((m) => m.authorId === p.owner || (p.owner === "shu" && m.authorId === "me")).length;
  const rowCls = "flex items-center gap-3 px-4 py-3 text-[15px]";
  return (
    <div className="space-y-3 pb-3">
      <section className="flex items-center gap-3 rounded-[18px] bg-tile px-4 py-4" aria-label="個人資料">
        <span
          aria-hidden="true"
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-[26px] font-bold text-white"
          style={{ background: OWNER_AVATAR[p.owner].bg }}
        >
          {OWNER_AVATAR[p.owner].text}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[19px] font-bold">{p.me}</p>
          <p className="text-[14px] text-dim">微信號：{OWNER_AVATAR[p.owner].wxid}</p>
          <p className="text-[14px] text-dim">{OWNER_AVATAR[p.owner].sign}</p>
        </div>
        <span aria-label="我的二維碼" role="img" className="grid shrink-0 grid-cols-5 gap-[2px] rounded-[8px] bg-white p-1.5 shadow-sm">
          {QR_BITS.map((b, i) => <span key={i} className={cx("h-[7px] w-[7px]", b ? "bg-ink" : "bg-white")} />)}
        </span>
      </section>
      <section className="divide-y divide-line rounded-[18px] bg-tile" aria-label="錢包和收藏">
        <p className={rowCls}><span className="text-sage-deep"><Icon name="wallet" size={21} /></span>錢包<span className="ml-auto text-dim">餘額 ¥520.00</span></p>
        <p className={rowCls}><span className="text-[#e08a4c]"><Icon name="star" size={21} /></span>收藏<span className="ml-auto text-dim">libie 的照片 ×12</span></p>
        <p className={rowCls}><span className="text-[#5b7fa6]"><Icon name="camera" size={21} /></span>朋友圈相冊<span className="ml-auto text-dim">{myMoments} 條</span></p>
      </section>
      <section className="divide-y divide-line rounded-[18px] bg-tile" aria-label="設置">
        {TOGGLE_ITEMS.map(([key, label]) => (
          <div key={key} className="flex items-center gap-3 px-4 py-1">
            <span className="flex-1 text-[15px]">{label}</span>
            <button
              type="button"
              role="switch"
              aria-checked={toggles[key]}
              aria-label={label}
              onClick={() => setToggles({ ...toggles, [key]: !toggles[key] })}
              className="flex h-11 shrink-0 items-center"
            >
              <span className={cx("relative block h-8 w-14 rounded-full transition-colors", toggles[key] ? "bg-sage" : "bg-line")}>
                <span className={cx("absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all", toggles[key] ? "left-7" : "left-1")} />
              </span>
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
