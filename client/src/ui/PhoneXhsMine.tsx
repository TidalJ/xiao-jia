import { PhotoArt, photoById, photoTime, type Photo } from "../photos";
import { OWNER_NAME, type PhoneOwner } from "../social";
import {
  XHS_AD_LIKES, XHS_INFLUENCER_LIKES, currentOffer, formatCount, followerCount,
  recordAd, saveXhs, scaledLikes, type XhsNote,
} from "../xhs";
import { Icon, cx } from "./Controls";
import { XHS_ACCOUNT, type PhoneApp } from "./phoneTypes";

export interface XhsDraft {
  photo: Photo;
  title: string;
  caption: string;
}

export interface XhsMineProps {
  owner: PhoneOwner;
  myNotes: XhsNote[];
  setMyNotes: (n: XhsNote[]) => void;
  myTotalLikes: number;
  xhsDraft: XhsDraft | null;
  setXhsDraft: (d: XhsDraft | null) => void;
  publishXhs: () => void;
  updateMyNote: (id: string, fn: (n: XhsNote) => XhsNote) => void;
  xhsComment: Record<string, string>;
  setXhsComment: (c: Record<string, string>) => void;
  onApp: (app: PhoneApp) => void;
  onEarn?: (amount: number, label: string) => void;
  setXhsNotice: (s: string) => void;
  bumpAdTick: () => void;
}

function XhsAdOfferCard({
  owner, myNotes, myTotalLikes, setMyNotes, onEarn, setXhsNotice, bumpAdTick,
}: Pick<XhsMineProps, "owner" | "myNotes" | "myTotalLikes" | "setMyNotes" | "onEarn" | "setXhsNotice" | "bumpAdTick">) {
  const offer = currentOffer(owner);
  const acceptAd = () => {
    const ad: XhsNote = {
      id: `xhs-ad-${owner}-${Date.now()}`,
      photoId: myNotes[0]?.photoId ?? "libie-1",
      title: `【廣告】${offer.product}，真的好用`,
      caption: `${offer.brand}邀請分享：${offer.product}。${offer.line}（廣告合作，酬勞 $${offer.pay}）`,
      place: "品牌合作",
      at: Date.now(),
      likes: scaledLikes("海邊", myTotalLikes),
      liked: false,
      comments: [{ who: owner === "tuan" ? "小鼠" : "小團", text: "接廣告啦，賺錢進錢包！" }],
    };
    const next = [ad, ...myNotes];
    setMyNotes(next);
    saveXhs(owner, next);
    recordAd(owner);
    bumpAdTick();
    onEarn?.(offer.pay, `${offer.brand}廣告酬勞`);
    setXhsNotice(`廣告筆記已發布，${offer.brand}酬勞 $${offer.pay} 已進小團小鼠錢包`);
  };
  return (
    <section aria-label="品牌私信廣告邀請" className="mb-3 rounded-[14px] bg-white p-3 shadow-sm">
      <p className="text-[13px] font-bold text-[#ff2442]">品牌私信 · 總點讚超過 {XHS_AD_LIKES}</p>
      <p className="mt-1 text-[16px] font-bold">{offer.brand}邀請你發廣告</p>
      <p className="text-[14px] leading-relaxed">{offer.line}</p>
      <p className="mt-1 text-[14px] text-dim">
        產品：{offer.product} · 酬勞 <span className="font-bold text-ink">${offer.pay}</span>，進小團小鼠錢包
      </p>
      <div className="mt-2 flex gap-2">
        <button
          type="button" aria-label={`接單發廣告：${offer.brand}，酬勞 ${offer.pay} 元`} onClick={acceptAd}
          className="flex-1 rounded-[10px] bg-[#ff2442] px-3.5 text-[15px] font-bold text-white"
        >
          接單發廣告，賺 ${offer.pay}
        </button>
        <button
          type="button" aria-label="婉拒這個廣告邀請"
          onClick={() => { recordAd(owner); bumpAdTick(); setXhsNotice("已婉拒，看看下一家品牌私信"); }}
          className="rounded-[10px] bg-tile px-3.5 text-[14px] font-semibold"
        >
          婉拒
        </button>
      </div>
    </section>
  );
}

function XhsDraftCard({ draft, setDraft, publishXhs }: { draft: XhsDraft; setDraft: (d: XhsDraft | null) => void; publishXhs: () => void }) {
  return (
    <section aria-label="發小紅書筆記" className="mb-3 rounded-[14px] bg-white p-3 shadow-sm">
      <PhotoArt photo={draft.photo} className="block h-44 w-full rounded-[12px]" />
      <p className="mt-2 text-[13px] font-semibold text-[#ff2442]">
        📍 {draft.photo.place ?? "我們的小家"}打卡{photoTime(draft.photo.at) ? ` · ${photoTime(draft.photo.at)}` : ""}
      </p>
      <input aria-label="小紅書筆記標題" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="field mt-2 w-full" placeholder="標題" />
      <textarea aria-label="小紅書筆記文案" value={draft.caption} rows={3} onChange={(e) => setDraft({ ...draft, caption: e.target.value })} className="field mt-2 w-full py-2" placeholder="文案" />
      <div className="mt-2 flex gap-2">
        <button type="button" aria-label="發布小紅書筆記" onClick={publishXhs} className="flex-1 rounded-[10px] bg-[#ff2442] px-3.5 text-[15px] font-bold text-white">一鍵發布打卡</button>
        <button type="button" aria-label="取消發小紅書" onClick={() => setDraft(null)} className="rounded-[10px] bg-tile px-3.5 text-[14px] font-semibold">取消</button>
      </div>
    </section>
  );
}

function MyNoteCard({
  owner, note: n, comment, setComment, updateMyNote,
}: {
  owner: PhoneOwner;
  note: XhsNote;
  comment: string;
  setComment: (v: string) => void;
  updateMyNote: (id: string, fn: (n: XhsNote) => XhsNote) => void;
}) {
  return (
    <article className="overflow-hidden rounded-[14px] bg-white shadow-sm">
      <PhotoArt photo={photoById(n.photoId)} className="block h-44 w-full" />
      <div className="px-3 py-2.5">
        <p className="text-[16px] font-bold">{n.title}</p>
        <p className="text-[13px] font-semibold text-[#ff2442]">📍 {n.place}打卡 · {photoTime(n.at)}</p>
        <p className="mt-1 text-[14px] leading-relaxed">{n.caption}</p>
        <button
          type="button" aria-label={`點贊我的筆記：${n.title}`} aria-pressed={n.liked}
          onClick={() => updateMyNote(n.id, (x) => ({ ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) }))}
          className={cx("mt-1 flex items-center gap-1 px-2 text-[14px] font-semibold", n.liked ? "text-[#ff2442]" : "text-dim")}
        >
          <Icon name="heart" size={16} filled={n.liked} />{n.likes || "點贊"}
        </button>
        {n.comments.length > 0 && (
          <ul className="mt-1 space-y-1 rounded-[8px] bg-tile px-2.5 py-1.5 text-[13px]">
            {n.comments.map((cm, i) => (<li key={i}><span className="font-semibold">{cm.who}：</span>{cm.text}</li>))}
          </ul>
        )}
        <div className="mt-2 flex gap-1.5">
          <input
            aria-label={`評論我的筆記：${n.title}`} value={comment} onChange={(e) => setComment(e.target.value)}
            placeholder="寫評論…" className="min-h-[40px] min-w-0 flex-1 rounded-[9px] border border-line bg-white px-2.5 text-[14px] outline-none"
          />
          <button
            type="button" aria-label="發送小紅書評論" disabled={!comment.trim()}
            onClick={() => {
              updateMyNote(n.id, (x) => ({ ...x, comments: [...x.comments, { who: OWNER_NAME[owner], text: comment.trim() }] }));
              setComment("");
            }}
            className="shrink-0 rounded-[9px] bg-tile px-3 text-[14px] font-semibold disabled:opacity-40"
          >
            評論
          </button>
        </div>
      </div>
    </article>
  );
}

export function XhsMineView(p: XhsMineProps) {
  const { owner, myNotes, myTotalLikes, xhsDraft, setXhsDraft, publishXhs, updateMyNote, xhsComment, setXhsComment, onApp } = p;
  return (
    <>
      <section aria-label={`${OWNER_NAME[owner]}的小紅書帳號`} className="mb-3 flex items-center gap-3 rounded-[14px] bg-tile px-3 py-2.5">
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ background: XHS_ACCOUNT[owner].bg }}>
          {XHS_ACCOUNT[owner].avatar}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[16px] font-bold">
            {OWNER_NAME[owner]}的日常
            {myTotalLikes > XHS_INFLUENCER_LIKES && (
              <span className="rounded-full bg-[#ff2442] px-2 py-0.5 text-[12px] font-bold text-white">網紅認證</span>
            )}
          </span>
          <span className="block text-[13px] text-dim">
            小紅書號：{XHS_ACCOUNT[owner].id} · {myNotes.length} 篇筆記 · 粉絲 {formatCount(followerCount(owner))} · 總點讚 {myTotalLikes}
            {myTotalLikes <= XHS_INFLUENCER_LIKES
              ? `（超過 ${XHS_INFLUENCER_LIKES} 成為網紅）`
              : myTotalLikes <= XHS_AD_LIKES
                ? `（超過 ${XHS_AD_LIKES} 有品牌私信接廣告賺錢）`
                : "（品牌私信中，可接廣告賺錢）"}
          </span>
        </span>
        <button type="button" aria-label="從相冊選照片發小紅書" onClick={() => onApp("album")} className="shrink-0 rounded-[10px] bg-[#ff2442] px-3.5 text-[14px] font-bold text-white">
          發筆記
        </button>
      </section>
      {myTotalLikes > XHS_AD_LIKES && <XhsAdOfferCard {...p} />}
      {xhsDraft && <XhsDraftCard draft={xhsDraft} setDraft={setXhsDraft} publishXhs={publishXhs} />}
      <h3 className="mb-2 text-[15px] font-bold">我的筆記</h3>
      {myNotes.length === 0 && <p className="text-[14px] text-dim">還沒有筆記，去相冊選照片發一篇吧</p>}
      <div className="space-y-3">
        {myNotes.map((n) => (
          <MyNoteCard
            key={n.id} owner={owner} note={n} comment={xhsComment[n.id] ?? ""}
            setComment={(v) => setXhsComment({ ...xhsComment, [n.id]: v })} updateMyNote={updateMyNote}
          />
        ))}
      </div>
    </>
  );
}
