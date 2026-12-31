import { OWNER_NAME, type PhoneOwner } from "../social";
import {
  XHS_INFLUENCER_LIKES, bloggerById, saveXhs, scaledLikes,
  type FeedNote, type XhsNote, type XhsSocial,
} from "../xhs";
import type { XhsDraft } from "./PhoneXhsMine";

export function buildPublishAction(
  owner: PhoneOwner,
  xhsDraft: XhsDraft | null,
  setXhsDraft: (d: XhsDraft | null) => void,
  myNotes: XhsNote[],
  setMyNotes: (n: XhsNote[]) => void,
  updateXhsSocial: (fn: (s: XhsSocial) => XhsSocial) => void,
  setXhsNotice: (s: string) => void,
) {
  return () => {
    if (!xhsDraft) return;
    const partner = owner === "tuan" ? "小鼠" : "小團";
    const place = xhsDraft.photo.place ?? "我們的小家";
    const note: XhsNote = {
      id: `xhs-${owner}-${Date.now()}`, photoId: xhsDraft.photo.id,
      title: xhsDraft.title.trim() || xhsDraft.photo.label, caption: xhsDraft.caption.trim(),
      place, at: Date.now(), likes: scaledLikes(place, myNotes.reduce((sum, n) => sum + n.likes, 0)),
      liked: false, comments: [{ who: partner, text: "打卡成功，照片拍得真好看！" }],
    };
    const next = [note, ...myNotes];
    setMyNotes(next);
    saveXhs(owner, next);
    setXhsDraft(null);
    const total = next.reduce((sum, n) => sum + n.likes, 0);
    window.setTimeout(() => {
      updateXhsSocial((s) => ({
        ...s,
        notices: [
          {
            id: `n-tag-${Date.now()}`, kind: "tag" as const, who: "貓奴日記",
            text: `@${OWNER_NAME[owner]}的日常 新筆記太好看了，libie 出鏡了嗎？`,
            noteTitle: note.title, bloggerId: "catdiary", at: Date.now(), read: false,
          },
          {
            id: `n-like-${Date.now() + 1}`, kind: "like" as const, who: "海邊日落收集者",
            text: `讚了你的筆記《${note.title}》`, noteTitle: note.title, at: Date.now(), read: false,
          },
          {
            id: `n-comment-${Date.now() + 2}`, kind: "comment" as const, who: "穿搭小May",
            text: `評論了你的筆記《${note.title}》：打卡成功，照片拍得真好看！`,
            noteTitle: note.title, at: Date.now(), read: false,
          },
          ...s.notices,
        ],
      }));
      try {
        window.dispatchEvent(new CustomEvent("xhs-notice", {
          detail: { owner, text: `小紅書消息：有人 @${OWNER_NAME[owner]}、點讚和評論了新筆記` },
        }));
      } catch { /* ignore */ }
    }, 3000);
    setXhsNotice(total > XHS_INFLUENCER_LIKES
      ? `已發到${OWNER_NAME[owner]}的小紅書：${note.title}。總點讚 ${total}，超過 ${XHS_INFLUENCER_LIKES}，${OWNER_NAME[owner]}成為網紅啦！`
      : `已發到${OWNER_NAME[owner]}的小紅書：${note.title}（${note.place}打卡），總點讚 ${total} / ${XHS_INFLUENCER_LIKES}`);
  };
}

export function buildSocialActions(
  owner: PhoneOwner,
  updateXhsSocial: (fn: (s: XhsSocial) => XhsSocial) => void,
  xhsComment: Record<string, string>,
  setXhsComment: (c: Record<string, string>) => void,
  dmBlogger: string | null,
  dmDraft: string,
  setDmDraft: (s: string) => void,
) {
  const commentFeed = (n: FeedNote) => {
    const text = (xhsComment[n.id] ?? "").trim();
    if (!text) return;
    updateXhsSocial((s) => ({
      ...s, feedComments: { ...s.feedComments, [n.id]: [...(s.feedComments[n.id] ?? []), { who: OWNER_NAME[owner], text }] },
    }));
    setXhsComment({ ...xhsComment, [n.id]: "" });
    window.setTimeout(() => {
      const bName = bloggerById(n.bloggerId).name;
      updateXhsSocial((s) => ({
        ...s,
        feedComments: { ...s.feedComments, [n.id]: [...(s.feedComments[n.id] ?? []), { who: bName, text: "謝謝你的評論！" }] },
        notices: [{
          id: `n-reply-${Date.now()}`, kind: "comment" as const, who: bName,
          text: `回覆了你在《${n.title}》的評論`, noteTitle: n.title, feedId: n.id, bloggerId: n.bloggerId, at: Date.now(), read: false,
        }, ...s.notices],
      }));
    }, 2500);
  };
  const sendDm = () => {
    const text = dmDraft.trim();
    if (!text || !dmBlogger) return;
    const blogger = bloggerById(dmBlogger);
    setDmDraft("");
    updateXhsSocial((s) => ({
      ...s, dms: { ...s.dms, [dmBlogger]: [...(s.dms[dmBlogger] ?? []), { from: "me" as const, text, at: Date.now() }] },
    }));
    window.setTimeout(() => {
      updateXhsSocial((s) => {
        const thread = s.dms[dmBlogger] ?? [];
        const reply = blogger.replies[thread.filter((m) => m.from === "them").length % blogger.replies.length]!;
        return {
          ...s,
          dms: { ...s.dms, [dmBlogger]: [...thread, { from: "them" as const, text: reply, at: Date.now() }] },
          notices: [{
            id: `n-dm-${Date.now()}`, kind: "dm" as const, who: blogger.name,
            text: `私信你：${reply}`, bloggerId: dmBlogger, at: Date.now(), read: false,
          }, ...s.notices],
        };
      });
    }, 2200);
  };
  return { commentFeed, sendDm };
}
