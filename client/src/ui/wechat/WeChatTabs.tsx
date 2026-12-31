/* ------------------------------------------------------------------ */
/* WeChat Chats & Contacts tabs extracted from WeChat.tsx.            */
/* ------------------------------------------------------------------ */

import { useState } from "react";
import { Icon } from "../../HomeUI";
import {
  addFriend, contactById, contactsFor, declineRequest, NPC_CONTACTS,
  timeLabel, type Contact, type Msg, type PhoneOwner, type useSocial,
} from "../../social";
import { Avatar } from "./shared";

type SocialState = ReturnType<typeof useSocial>;
type AccountState = SocialState["accounts"][PhoneOwner];

export function ChatsTab(p: {
  chatList: { x: Contact; last: Msg | undefined; unread: number }[];
  openChat: (id: string) => void;
}) {
  const badge = "absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d5553f] px-1 text-[12px] font-bold text-white";
  return (
    <ul className="grid gap-1">
      {p.chatList.map(({ x, last, unread }) => {
        const preview = last
          ? (last.kind === "voice" ? "[語音]" : last.kind === "photo" ? "[照片]" : last.kind === "sticker" ? "[表情]"
            : `${last.who ? `${last.who}：` : ""}${last.text}`)
          : x.sign;
        return (
          <li key={x.id}>
            <button
              type="button"
              onClick={() => p.openChat(x.id)}
              aria-label={`打開與${x.name}的聊天`}
              className="press flex w-full items-center gap-3 rounded-[18px] px-2 py-2 text-left active:bg-tile"
            >
              <span className="relative">
                <Avatar contact={x} size={48} />
                {unread > 0 && <span className={badge}>{unread}</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[16px] font-semibold">{x.name}</span>
                  <span className="shrink-0 text-[13px] text-dim">{last ? timeLabel(last.at) : ""}</span>
                </span>
                <span className="block truncate text-[14px] text-dim">{preview}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ContactRow(p: { x: Contact; sub: string; actionLabel: string; actionAria: string; onAction: () => void }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <Avatar contact={p.x} size={42} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{p.x.name}</span>
        <span className="block truncate text-[13px] text-dim">{p.sub}</span>
      </span>
      <button
        type="button"
        aria-label={p.actionAria}
        onClick={p.onAction}
        className="press rounded-full bg-sage px-3.5 text-[14px] font-semibold text-white"
      >
        {p.actionLabel}
      </button>
    </li>
  );
}

function ContactSearch(p: { owner: PhoneOwner; friendIds: readonly string[]; say: (t: string) => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim();
  const searchHits = q
    ? contactsFor(p.owner).filter((x) => !p.friendIds.includes(x.id) && (x.name.includes(q) || x.wxid.includes(q) || x.role.includes(q)))
    : [];
  const onScan = () => {
    const x = NPC_CONTACTS.find((c) => !p.friendIds.includes(c.id));
    if (x) { addFriend(p.owner, x.id); p.say(`掃一掃成功，已添加 ${x.name} 為好友，去聊天吧`); }
    else p.say("掃一掃：附近的人都已經是好友啦");
  };
  return (
    <div>
      <div className="flex gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-tile px-4">
          <Icon name="search" size={18} />
          <input
            aria-label="搜索微信號、手機號或名字添加好友"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="微信號、手機號或名字"
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none"
          />
        </div>
        <button
          type="button"
          aria-label="掃一掃添加好友"
          onClick={onScan}
          className="press flex shrink-0 items-center gap-1.5 rounded-full bg-tile px-4 text-[14px] font-semibold"
        >
          <Icon name="camera" size={18} />掃一掃
        </button>
      </div>
      {q && (searchHits.length ? (
        <ul className="mt-2 divide-y divide-line">
          {searchHits.map((x) => (
            <ContactRow
              key={x.id} x={x} sub={`微信號：${x.wxid} · ${x.role}`}
              actionLabel="加好友" actionAria={`添加好友：${x.name}`}
              onAction={() => { addFriend(p.owner, x.id); p.say(`已添加 ${x.name} 為好友，去打個招呼吧`); }}
            />
          ))}
        </ul>
      ) : <p className="py-3 text-center text-[14px] text-dim">沒有找到這個人，換個微信號試試。</p>)}
    </div>
  );
}

function FriendRequestsBox(p: { owner: PhoneOwner; requests: readonly string[]; say: (t: string) => void }) {
  if (!p.requests.length) return null;
  return (
    <section aria-label="新的朋友" className="rounded-[18px] bg-tile px-3.5 py-2">
      <h3 className="py-1 text-[14px] font-bold text-dim">新的朋友</h3>
      <ul className="divide-y divide-line">
        {p.requests.map((id) => {
          const x = contactById(id);
          if (!x) return null;
          return (
            <li key={id} className="flex items-center gap-3 py-2">
              <Avatar contact={x} size={42} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{x.name}</span>
                <span className="block truncate text-[13px] text-dim">{x.greeting}</span>
              </span>
              <button
                type="button"
                aria-label={`通過好友請求：${x.name}`}
                onClick={() => { addFriend(p.owner, id); p.say(`已通過，${x.name} 是你的好友了`); }}
                className="press rounded-full bg-sage px-3 text-[14px] font-semibold text-white"
              >
                通過
              </button>
              <button
                type="button"
                aria-label={`拒絕好友請求：${x.name}`}
                onClick={() => declineRequest(p.owner, id)}
                className="press rounded-full bg-white px-3 text-[14px] font-semibold text-dim"
              >
                拒絕
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ContactsTab(p: {
  owner: PhoneOwner;
  account: AccountState;
  social: SocialState;
  friends: Contact[];
  say: (t: string) => void;
  onStartChat: (id: string) => void;
}) {
  const maybe = [
    ...NPC_CONTACTS.filter((x) => (p.social.metCount[x.id] ?? 0) > 0 && !p.account.friends.includes(x.id)),
    ...contactsFor(p.owner).filter((x) => x.id === "find-zihan" && !p.account.friends.includes(x.id)),
  ];
  return (
    <div className="space-y-3 pb-3">
      <ContactSearch owner={p.owner} friendIds={p.account.friends} say={p.say} />
      <FriendRequestsBox owner={p.owner} requests={p.account.requests} say={p.say} />
      {maybe.length > 0 && (
        <section aria-label="可能認識的人" className="rounded-[18px] bg-tile px-3.5 py-2">
          <h3 className="py-1 text-[14px] font-bold text-dim">可能認識的人</h3>
          <ul className="divide-y divide-line">
            {maybe.map((x) => (
              <ContactRow
                key={x.id} x={x}
                sub={(p.social.metCount[x.id] ?? 0) > 0 ? `在${x.role.split(" · ")[0]}見過面` : x.role}
                actionLabel="加好友" actionAria={`添加好友：${x.name}`}
                onAction={() => { addFriend(p.owner, x.id); p.say(`已添加 ${x.name} 為好友`); }}
              />
            ))}
          </ul>
        </section>
      )}
      <section aria-label="好友列表" className="rounded-[18px] bg-tile px-3.5 py-2">
        <h3 className="py-1 text-[14px] font-bold text-dim">好友（{p.friends.length}）</h3>
        <ul className="divide-y divide-line">
          {p.friends.map((x) => (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => p.onStartChat(x.id)}
                aria-label={`與${x.name}聊天`}
                className="flex w-full items-center gap-3 py-2 text-left"
              >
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
  );
}
