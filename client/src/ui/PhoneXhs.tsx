import { useEffect, useState, type ReactNode } from "react";
import { PhotoArt, photoById } from "../photos";
import { OWNER_NAME, type PhoneOwner } from "../social";
import {
  FEED_NOTES, XHS_INFLUENCER_LIKES, bloggerById, formatCount, loadXhs, saveSocial, saveXhs,
  seedNotices, type FanPost, type FeedNote, type XhsNote, type XhsNotice, type XhsSocial,
} from "../xhs";
import { Icon, cx } from "./Controls";
import { XhsDmThread, XhsFanPostView, XhsFeedDetailView, XhsMessagesView } from "./PhoneXhsDetail";
import { XhsMineView, type XhsDraft } from "./PhoneXhsMine";
import { buildPublishAction, buildSocialActions } from "./phoneXhsActions";
import type { PhoneApp } from "./phoneTypes";

export type XhsTab = "discover" | "following" | "messages" | "saved" | "mine";

export interface PhoneXhsProps {
  owner: PhoneOwner;
  active: boolean;
  onApp: (app: PhoneApp) => void;
  onEarn?: (amount: number, label: string) => void;
  xhsDraft: XhsDraft | null;
  setXhsDraft: (d: XhsDraft | null) => void;
  xhsTab: XhsTab;
  setXhsTab: (t: XhsTab) => void;
  openFeed: FeedNote | null;
  setOpenFeed: (n: FeedNote | null) => void;
  openFanPost: string | null;
  setOpenFanPost: (id: string | null) => void;
  dmBlogger: string | null;
  setDmBlogger: (id: string | null) => void;
}

const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

function FanPostTile({ owner, post, onOpen }: { owner: PhoneOwner; post: FanPost; onOpen: (id: string) => void }) {
  return (
    <article className="overflow-hidden rounded-[14px] bg-white shadow-sm">
      <button type="button" aria-label={`打開粉絲帖子：${post.title}`} onClick={() => onOpen(post.id)} className="block w-full text-left">
        <PhotoArt
          photo={{ id: post.id, kind: "couple", label: `和${OWNER_NAME[owner]}合照`, place: post.place, at: post.at }}
          className="block h-32 w-full"
        />
        <span className="block px-2.5 pt-2 text-[14px] leading-snug font-semibold">{post.title}</span>
        <span className="block px-2.5 text-[12px] font-semibold text-[#ff2442]">@{OWNER_NAME[owner]}的日常 · 📍{post.place}</span>
      </button>
      <div className="flex items-center gap-1.5 px-2.5 py-1.5">
        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ff2442] text-[12px] font-bold text-white">
          粉
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-dim">{post.fanName}</span>
        <span className="text-[13px] text-dim">♥ {formatCount(post.likes)}</span>
      </div>
    </article>
  );
}

function XhsFeedGrid({
  owner, xhsTab, xhsSocial, feedList, myNotes, myTotalLikes,
  setOpenFanPost, setOpenFeed, feedLikeButton, followButton, feedSaveButton,
}: {
  owner: PhoneOwner;
  xhsTab: XhsTab;
  xhsSocial: XhsSocial;
  feedList: FeedNote[];
  myNotes: XhsNote[];
  myTotalLikes: number;
  setOpenFanPost: (id: string) => void;
  setOpenFeed: (n: FeedNote) => void;
  feedLikeButton: (n: FeedNote, small?: boolean) => ReactNode;
  followButton: (bloggerId: string, small?: boolean) => ReactNode;
  feedSaveButton: (n: FeedNote, small?: boolean) => ReactNode;
}) {
  return (
    <>
      <h3 className="mb-2 text-[15px] font-bold">
        {xhsTab === "discover" ? "發現 · 推薦流" : xhsTab === "following" ? "關注的博主" : "我的收藏"}
      </h3>
      {xhsTab === "following" && xhsSocial.following.length === 0 && (
        <p className="mb-2 text-[14px] text-dim">還沒有關注博主，去發現頁點關注吧</p>
      )}
      {xhsTab === "saved" && xhsSocial.savedFeed.length === 0 && (
        <p className="mb-2 text-[14px] text-dim">還沒有收藏筆記，看到喜歡的點收藏</p>
      )}
      <div className="grid grid-cols-2 items-start gap-2">
        {xhsTab === "discover" && (xhsSocial.fanPosts ?? []).slice(0, 4).map((post: FanPost) => (
          <FanPostTile key={post.id} owner={owner} post={post} onOpen={setOpenFanPost} />
        ))}
        {feedList.map((n, i) => (
          <div key={n.id} className="contents">
            {xhsTab === "discover" && i === 4 && myTotalLikes > XHS_INFLUENCER_LIKES && myNotes.length > 0 && (() => {
              const hot = [...myNotes].sort((a, b) => b.likes - a.likes)[0]!;
              return (
                <article key="own-hot" aria-label={`熱門推薦：${hot.title}`} className="overflow-hidden rounded-[14px] bg-white shadow-sm">
                  <PhotoArt photo={photoById(hot.photoId)} className="block h-28 w-full" />
                  <div className="px-2.5 py-2">
                    <p className="text-[12px] font-bold text-[#ff2442]">熱門推薦 · 刷到自己</p>
                    <p className="text-[14px] leading-snug font-semibold">{hot.title}</p>
                    <p className="text-[12px] text-dim">{OWNER_NAME[owner]}的日常 · ♥ {hot.likes}</p>
                  </div>
                </article>
              );
            })()}
            <article key={n.id} className="overflow-hidden rounded-[14px] bg-white shadow-sm">
              <button type="button" aria-label={`打開筆記：${n.title}`} onClick={() => setOpenFeed(n)} className="block w-full text-left">
                <PhotoArt
                  photo={{ id: n.id, kind: n.kind, label: n.title, place: n.place, at: 0 }}
                  className={cx("block w-full", i % 3 === 0 ? "h-36" : "h-28")}
                />
                <span className="block px-2.5 pt-2 text-[14px] leading-snug font-semibold">{n.title}</span>
                <span className="block px-2.5 text-[12px] font-semibold text-[#ff2442]">#{n.topic} · 📍{n.place}</span>
              </button>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                <span
                  aria-hidden="true" style={{ background: bloggerById(n.bloggerId).bg }}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                >
                  {bloggerById(n.bloggerId).avatar}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-dim">{bloggerById(n.bloggerId).name}</span>
                {feedLikeButton(n, true)}
              </div>
              <div className="flex gap-1.5 px-2.5 pb-2.5">
                {followButton(n.bloggerId, true)}
                {feedSaveButton(n, true)}
              </div>
            </article>
          </div>
        ))}
      </div>
    </>
  );
}

function makeXhsButtons(xhsSocial: XhsSocial, updateXhsSocial: (fn: (s: XhsSocial) => XhsSocial) => void) {
  const followButton = (bloggerId: string, small = false) => {
    const on = xhsSocial.following.includes(bloggerId);
    return (
      <button
        type="button" aria-label={`${on ? "取消關注" : "關注"}${bloggerById(bloggerId).name}`} aria-pressed={on}
        onClick={() => updateXhsSocial((s) => ({ ...s, following: toggleIn(s.following, bloggerId) }))}
        className={cx(
          "min-h-11 shrink-0 rounded-full font-bold",
          small ? "flex-1 px-2 text-[13px]" : "px-3.5 text-[14px]",
          on ? "bg-tile text-dim" : "bg-[#ff2442] text-white",
        )}
      >
        {on ? "已關注" : "關注"}
      </button>
    );
  };
  const feedLikeButton = (n: FeedNote, small = false) => {
    const on = xhsSocial.likedFeed.includes(n.id);
    return (
      <button
        type="button" aria-label={`點贊筆記：${n.title}`} aria-pressed={on}
        onClick={() => updateXhsSocial((s) => ({ ...s, likedFeed: toggleIn(s.likedFeed, n.id) }))}
        className={cx(
          "flex min-h-11 items-center gap-1 font-semibold tabular-nums",
          small ? "px-1.5 text-[13px]" : "rounded-full bg-tile px-4 text-[14px]",
          on ? "text-[#ff2442]" : "text-dim",
        )}
      >
        <Icon name="heart" size={16} filled={on} />{formatCount(n.likes + (on ? 1 : 0))}
      </button>
    );
  };
  const feedSaveButton = (n: FeedNote, small = false) => {
    const on = xhsSocial.savedFeed.includes(n.id);
    return (
      <button
        type="button" aria-label={`${on ? "取消收藏" : "收藏"}筆記：${n.title}`} aria-pressed={on}
        onClick={() => updateXhsSocial((s) => ({ ...s, savedFeed: toggleIn(s.savedFeed, n.id) }))}
        className={cx(
          "flex min-h-11 items-center justify-center gap-1 rounded-full font-semibold",
          small ? "flex-1 px-2 text-[13px]" : "px-4 text-[14px]",
          on ? "bg-sage-soft text-sage-deep" : "bg-tile text-dim",
        )}
      >
        <Icon name="star" size={16} filled={on} />{on ? "已收藏" : "收藏"}
      </button>
    );
  };
  return { followButton, feedLikeButton, feedSaveButton };
}

function XhsTabBar({ xhsTab, unreadNotices, onSelect }: { xhsTab: XhsTab; unreadNotices: number; onSelect: (id: XhsTab) => void }) {
  const tabs: readonly (readonly [XhsTab, string])[] = [
    ["discover", "發現"], ["following", "關注"],
    ["messages", `消息${unreadNotices > 0 ? ` ${unreadNotices}` : ""}`],
    ["saved", "收藏"], ["mine", "我的"],
  ];
  return (
    <div role="tablist" aria-label="小紅書分頁" className="mb-3 grid grid-cols-5 gap-1.5">
      {tabs.map(([id, label]) => (
        <button
          key={id} type="button" role="tab" aria-selected={xhsTab === id} aria-label={`小紅書${label}`}
          onClick={() => onSelect(id)}
          className={cx("min-h-11 rounded-full px-1 text-[14px] font-bold", xhsTab === id ? "bg-[#ff2442] text-white" : "bg-tile text-dim")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function PhoneXhsView(p: PhoneXhsProps) {
  const { owner, active, onApp, onEarn, xhsDraft, setXhsDraft, xhsTab, setXhsTab } = p;
  const { openFeed, setOpenFeed, openFanPost, setOpenFanPost, dmBlogger, setDmBlogger } = p;
  const [dmDraft, setDmDraft] = useState("");
  const [xhsSocial, setXhsSocial] = useState<XhsSocial>(() => seedNotices(owner));
  const [myNotes, setMyNotes] = useState<XhsNote[]>(() => loadXhs(owner));
  const [xhsComment, setXhsComment] = useState<Record<string, string>>({});
  const [xhsNotice, setXhsNotice] = useState("");
  const [, setAdTick] = useState(0);

  useEffect(() => {
    if (active) { setXhsSocial(seedNotices(owner)); setMyNotes(loadXhs(owner)); }
  }, [active, owner]);

  const updateXhsSocial = (fn: (s: XhsSocial) => XhsSocial) => {
    setXhsSocial((prev) => { const next = fn(prev); saveSocial(owner, next); return next; });
  };
  const updateMyNote = (id: string, fn: (n: XhsNote) => XhsNote) => {
    const next = myNotes.map((n) => (n.id === id ? fn(n) : n));
    setMyNotes(next);
    saveXhs(owner, next);
  };
  const myTotalLikes = myNotes.reduce((sum, n) => sum + n.likes, 0);
  const unreadNotices = xhsSocial.notices.filter((n) => !n.read).length;
  const btns = makeXhsButtons(xhsSocial, updateXhsSocial);
  const publishXhs = buildPublishAction(owner, xhsDraft, setXhsDraft, myNotes, setMyNotes, updateXhsSocial, setXhsNotice);
  const { commentFeed, sendDm } = buildSocialActions(owner, updateXhsSocial, xhsComment, setXhsComment, dmBlogger, dmDraft, setDmDraft);
  const openNotice = (n: XhsNotice) => {
    updateXhsSocial((s) => ({ ...s, notices: s.notices.map((x) => (x.id === n.id ? { ...x, read: true } : x)) }));
    if (n.fanPostId) { setOpenFanPost(n.fanPostId); setOpenFeed(null); return; }
    if (n.kind === "dm" && n.bloggerId) { setDmBlogger(n.bloggerId); return; }
    const feed = n.feedId ? FEED_NOTES.find((f) => f.id === n.feedId) : undefined;
    if (feed) { setOpenFeed(feed); return; }
    setXhsTab("mine");
  };
  const feedList = xhsTab === "following"
    ? FEED_NOTES.filter((n) => xhsSocial.following.includes(n.bloggerId))
    : xhsTab === "saved" ? FEED_NOTES.filter((n) => xhsSocial.savedFeed.includes(n.id)) : FEED_NOTES;
  const activeFanPost = openFanPost ? (xhsSocial.fanPosts ?? []).find((f) => f.id === openFanPost) : undefined;
  const setNoteComment = (id: string, v: string) => setXhsComment({ ...xhsComment, [id]: v });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <XhsTabBar xhsTab={xhsTab} unreadNotices={unreadNotices} onSelect={(id) => { setXhsTab(id); setOpenFeed(null); setDmBlogger(null); }} />
      {xhsNotice && <p role="status" className="mb-3 rounded-[10px] bg-sage-soft px-3 py-2 text-[14px] text-sage-deep">{xhsNotice}</p>}
      {dmBlogger ? (
        <XhsDmThread
          dmBlogger={dmBlogger} xhsSocial={xhsSocial} dmDraft={dmDraft} setDmDraft={setDmDraft}
          sendDm={sendDm} onBack={() => setDmBlogger(null)} followButton={btns.followButton}
        />
      ) : activeFanPost ? (
        <XhsFanPostView
          owner={owner} post={activeFanPost} comment={xhsComment[activeFanPost.id] ?? ""}
          setComment={(v) => setNoteComment(activeFanPost.id, v)} updateXhsSocial={updateXhsSocial} onBack={() => setOpenFanPost(null)}
        />
      ) : openFeed ? (
        <XhsFeedDetailView
          openFeed={openFeed} xhsSocial={xhsSocial} comment={xhsComment[openFeed.id] ?? ""}
          setComment={(v) => setNoteComment(openFeed.id, v)} commentFeed={commentFeed}
          onBack={() => setOpenFeed(null)} onDm={setDmBlogger} {...btns}
        />
      ) : xhsTab === "messages" ? (
        <XhsMessagesView xhsSocial={xhsSocial} openNotice={openNotice} onOpenDm={setDmBlogger} />
      ) : xhsTab === "mine" ? (
        <XhsMineView
          owner={owner} myNotes={myNotes} setMyNotes={setMyNotes} myTotalLikes={myTotalLikes}
          xhsDraft={xhsDraft} setXhsDraft={setXhsDraft} publishXhs={publishXhs} updateMyNote={updateMyNote}
          xhsComment={xhsComment} setXhsComment={setXhsComment} onApp={onApp} onEarn={onEarn}
          setXhsNotice={setXhsNotice} bumpAdTick={() => setAdTick((n) => n + 1)}
        />
      ) : (
        <XhsFeedGrid
          owner={owner} xhsTab={xhsTab} xhsSocial={xhsSocial} feedList={feedList} myNotes={myNotes}
          myTotalLikes={myTotalLikes} setOpenFanPost={setOpenFanPost} setOpenFeed={setOpenFeed} {...btns}
        />
      )}
    </div>
  );
}
