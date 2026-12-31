import type { ReactNode } from "react";
import { PhotoArt, photoTime } from "../photos";
import { OWNER_NAME, type PhoneOwner } from "../social";
import { BLOGGERS, FAN_REPLIES, bloggerById, formatCount, type FanPost, type FeedNote, type XhsNotice, type XhsSocial } from "../xhs";
import { Icon, cx } from "./Controls";

export function XhsDmThread({
  dmBlogger, xhsSocial, dmDraft, setDmDraft, sendDm, onBack, followButton,
}: {
  dmBlogger: string;
  xhsSocial: XhsSocial;
  dmDraft: string;
  setDmDraft: (s: string) => void;
  sendDm: () => void;
  onBack: () => void;
  followButton: (bloggerId: string, small?: boolean) => ReactNode;
}) {
  const b = bloggerById(dmBlogger);
  return (
    <section aria-label={`私信${b.name}`}>
      <div className="mb-2 flex items-center gap-2">
        <button type="button" aria-label="返回小紅書消息" onClick={onBack} className="min-h-11 rounded-full bg-tile px-3.5 text-[14px] font-semibold">
          返回
        </button>
        <span
          aria-hidden="true" style={{ background: b.bg }}
          className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-white"
        >
          {b.avatar}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{b.name}</span>
          <span className="block text-[12px] text-dim">{b.bio} · 粉絲 {formatCount(b.followers)}</span>
        </span>
        {followButton(dmBlogger)}
      </div>
      <div className="space-y-2 rounded-[14px] bg-tile p-3">
        {(xhsSocial.dms[dmBlogger] ?? []).length === 0 && <p className="text-[14px] text-dim">和{b.name}打個招呼吧</p>}
        {(xhsSocial.dms[dmBlogger] ?? []).map((m, i) => (
          <p
            key={i}
            className={cx(
              "max-w-[82%] rounded-2xl px-3 py-2 text-[14px] leading-relaxed",
              m.from === "me" ? "ml-auto bg-[#ff2442] text-white" : "bg-white",
            )}
          >
            {m.text}
          </p>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5">
        <input
          aria-label={`私信${b.name}`} value={dmDraft} onChange={(e) => setDmDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") sendDm(); }} placeholder="發私信…" className="field min-w-0 flex-1"
        />
        <button
          type="button" aria-label="發送私信" disabled={!dmDraft.trim()} onClick={sendDm}
          className="shrink-0 rounded-[10px] bg-[#ff2442] px-4 text-[14px] font-bold text-white disabled:opacity-40"
        >
          發送
        </button>
      </div>
    </section>
  );
}

function submitFanComment(
  owner: PhoneOwner,
  post: FanPost,
  comment: string,
  setComment: (v: string) => void,
  updateXhsSocial: (fn: (s: XhsSocial) => XhsSocial) => void,
) {
  const text = comment.trim();
  if (!text) return;
  updateXhsSocial((s) => ({
    ...s,
    fanPosts: (s.fanPosts ?? []).map((p) => (p.id === post.id
      ? { ...p, comments: [...p.comments, { who: OWNER_NAME[owner], text }] } : p)),
  }));
  setComment("");
  window.setTimeout(() => {
    const reply = FAN_REPLIES[Math.floor(Math.random() * FAN_REPLIES.length)]!.replaceAll("{name}", OWNER_NAME[owner]);
    updateXhsSocial((s) => ({
      ...s,
      fanPosts: (s.fanPosts ?? []).map((p) => (p.id === post.id
        ? { ...p, comments: [...p.comments, { who: post.fanName, text: reply }] } : p)),
      notices: [{
        id: `n-fan-reply-${Date.now()}`, kind: "comment" as const, who: post.fanName,
        text: `回覆了你在《${post.title}》的評論：${reply}`, noteTitle: post.title,
        fanPostId: post.id, at: Date.now(), read: false,
      }, ...s.notices],
    }));
  }, 2200);
}

export function XhsFanPostView({
  owner, post, comment, setComment, updateXhsSocial, onBack,
}: {
  owner: PhoneOwner;
  post: FanPost;
  comment: string;
  setComment: (v: string) => void;
  updateXhsSocial: (fn: (s: XhsSocial) => XhsSocial) => void;
  onBack: () => void;
}) {
  const commentFan = () => submitFanComment(owner, post, comment, setComment, updateXhsSocial);
  return (
    <article aria-label={`粉絲帖子：${post.title}`}>
      <button type="button" aria-label="返回小紅書消息" onClick={onBack} className="mb-2 min-h-11 rounded-full bg-tile px-3.5 text-[14px] font-semibold">
        返回
      </button>
      <PhotoArt
        photo={{ id: post.id, kind: "couple", label: `和${OWNER_NAME[owner]}合照`, place: post.place, at: post.at }}
        className="block h-52 w-full rounded-[14px]"
      />
      <div className="mt-2 flex items-center gap-2">
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ff2442] font-bold text-white">粉</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{post.fanName}</span>
          <span className="block text-[12px] text-dim">在{post.place}遇見{OWNER_NAME[owner]} · {photoTime(post.at)}</span>
        </span>
      </div>
      <h3 className="mt-2 text-[17px] font-bold">{post.title}</h3>
      <p className="text-[13px] font-semibold text-[#ff2442]">#偶遇{OWNER_NAME[owner]} · 📍 {post.place} · @{OWNER_NAME[owner]}的日常</p>
      <p className="mt-1 text-[14px] leading-relaxed">{post.caption}</p>
      <button
        type="button" aria-label={`點贊粉絲帖子：${post.title}`} aria-pressed={post.liked}
        onClick={() => updateXhsSocial((s) => ({
          ...s,
          fanPosts: (s.fanPosts ?? []).map((p) => (p.id === post.id
            ? { ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) } : p)),
        }))}
        className={cx(
          "mt-2 flex min-h-11 items-center gap-1 rounded-full bg-tile px-4 text-[14px] font-semibold",
          post.liked ? "text-[#ff2442]" : "text-dim",
        )}
      >
        <Icon name="heart" size={16} filled={post.liked} />{formatCount(post.likes)}
      </button>
      <ul className="mt-3 space-y-1.5 rounded-[10px] bg-tile px-3 py-2 text-[13px]">
        {post.comments.map((cm, i) => (<li key={i}><span className="font-semibold">{cm.who}：</span>{cm.text}</li>))}
      </ul>
      <div className="mt-2 flex gap-1.5">
        <input
          aria-label={`回覆粉絲帖子：${post.title}`} value={comment} onChange={(e) => setComment(e.target.value)}
          placeholder={`回覆${post.fanName}…`} className="field min-w-0 flex-1"
        />
        <button
          type="button" aria-label="發送回覆" disabled={!comment.trim()} onClick={commentFan}
          className="shrink-0 rounded-[10px] bg-[#ff2442] px-4 text-[14px] font-bold text-white disabled:opacity-40"
        >
          回覆
        </button>
      </div>
    </article>
  );
}

export function XhsFeedDetailView({
  openFeed, xhsSocial, comment, setComment, commentFeed, onBack, onDm, followButton, feedLikeButton, feedSaveButton,
}: {
  openFeed: FeedNote;
  xhsSocial: XhsSocial;
  comment: string;
  setComment: (v: string) => void;
  commentFeed: (n: FeedNote) => void;
  onBack: () => void;
  onDm: (id: string) => void;
  followButton: (bloggerId: string, small?: boolean) => ReactNode;
  feedLikeButton: (n: FeedNote, small?: boolean) => ReactNode;
  feedSaveButton: (n: FeedNote, small?: boolean) => ReactNode;
}) {
  const b = bloggerById(openFeed.bloggerId);
  return (
    <article aria-label={`筆記：${openFeed.title}`}>
      <button type="button" aria-label="返回小紅書發現" onClick={onBack} className="mb-2 min-h-11 rounded-full bg-tile px-3.5 text-[14px] font-semibold">
        返回
      </button>
      <PhotoArt
        photo={{ id: openFeed.id, kind: openFeed.kind, label: openFeed.title, place: openFeed.place, at: 0 }}
        className="block h-52 w-full rounded-[14px]"
      />
      <div className="mt-2 flex items-center gap-2">
        <span aria-hidden="true" style={{ background: b.bg }} className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-white">
          {b.avatar}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{b.name}</span>
          <span className="block text-[12px] text-dim">{b.bio} · 粉絲 {formatCount(b.followers)}</span>
        </span>
        {followButton(openFeed.bloggerId)}
        <button
          type="button" aria-label={`私信${b.name}`} onClick={() => onDm(openFeed.bloggerId)}
          className="min-h-11 shrink-0 rounded-full bg-tile px-3.5 text-[14px] font-semibold"
        >
          私信
        </button>
      </div>
      <h3 className="mt-2 text-[17px] font-bold">{openFeed.title}</h3>
      <p className="text-[13px] font-semibold text-[#ff2442]">#{openFeed.topic} · 📍 {openFeed.place}</p>
      <p className="mt-1 text-[14px] leading-relaxed">{openFeed.caption}</p>
      <div className="mt-2 flex gap-2">{feedLikeButton(openFeed)}{feedSaveButton(openFeed)}</div>
      <ul className="mt-3 space-y-1.5 rounded-[10px] bg-tile px-3 py-2 text-[13px]">
        {[...openFeed.comments, ...(xhsSocial.feedComments[openFeed.id] ?? [])].map((cm, i) => (
          <li key={i}><span className="font-semibold">{cm.who}：</span>{cm.text}</li>
        ))}
      </ul>
      <div className="mt-2 flex gap-1.5">
        <input
          aria-label={`評論筆記：${openFeed.title}`} value={comment} onChange={(e) => setComment(e.target.value)}
          placeholder="寫評論…" className="field min-w-0 flex-1"
        />
        <button
          type="button" aria-label="發送評論" disabled={!comment.trim()} onClick={() => commentFeed(openFeed)}
          className="shrink-0 rounded-[10px] bg-[#ff2442] px-4 text-[14px] font-bold text-white disabled:opacity-40"
        >
          評論
        </button>
      </div>
    </article>
  );
}

export function XhsMessagesView({
  xhsSocial, openNotice, onOpenDm,
}: {
  xhsSocial: XhsSocial;
  openNotice: (n: XhsNotice) => void;
  onOpenDm: (id: string) => void;
}) {
  const kindWord: Record<XhsNotice["kind"], string> = { tag: " tag 了你", dm: "私信你", comment: "評論了你", like: "讚了你", follow: "關注了你" };
  const kindTag: Record<XhsNotice["kind"], string> = { tag: "@ tag", comment: "評論", like: "點讚", dm: "私信", follow: "關注" };
  return (
    <section aria-label="小紅書消息通知">
      <h3 className="mb-2 text-[15px] font-bold">消息{xhsSocial.notices.some((n) => !n.read) ? "（有未讀）" : ""}</h3>
      <div className="space-y-2">
        {xhsSocial.notices.map((n) => (
          <button
            key={n.id} type="button" aria-label={`${n.who}${kindWord[n.kind]}：${n.text}`} onClick={() => openNotice(n)}
            className={cx("block w-full rounded-[14px] px-3 py-2.5 text-left", n.read ? "bg-tile" : "bg-[#fdeef0]")}
          >
            <span className="flex items-center gap-1.5 text-[14px] font-bold">
              <span className="rounded-full bg-[#ff2442] px-2 py-0.5 text-[12px] text-white">{kindTag[n.kind]}</span>
              {n.who}
              {!n.read && <span className="text-[12px] text-[#ff2442]">未讀</span>}
            </span>
            <span className="mt-0.5 block text-[14px] leading-relaxed">{n.text}</span>
            {n.noteTitle && <span className="block text-[13px] text-dim">筆記：{n.noteTitle}（點開查看回覆）</span>}
          </button>
        ))}
        {xhsSocial.notices.length === 0 && <p className="text-[14px] text-dim">還沒有消息</p>}
      </div>
      <h3 className="mt-4 mb-2 text-[15px] font-bold">私信</h3>
      <div className="space-y-2">
        {BLOGGERS.filter((b) => (xhsSocial.dms[b.id] ?? []).length > 0).map((b) => (
          <button
            key={b.id} type="button" aria-label={`打開私信：${b.name}`} onClick={() => onOpenDm(b.id)}
            className="flex w-full items-center gap-2.5 rounded-[14px] bg-tile px-3 py-2.5 text-left"
          >
            <span
              aria-hidden="true" style={{ background: b.bg }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-white"
            >
              {b.avatar}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold">{b.name}</span>
              <span className="block truncate text-[13px] text-dim">{xhsSocial.dms[b.id]!.at(-1)?.text}</span>
            </span>
          </button>
        ))}
        {BLOGGERS.every((b) => (xhsSocial.dms[b.id] ?? []).length === 0) && (
          <p className="text-[14px] text-dim">還沒有私信，去發現頁找博主聊聊</p>
        )}
      </div>
    </section>
  );
}
