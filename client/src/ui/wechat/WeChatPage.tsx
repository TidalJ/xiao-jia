/* ------------------------------------------------------------------ */
/* Main WeChatPage shell composing tabs, chat conversation & calls.   */
/* ------------------------------------------------------------------ */

import { useEffect, useState } from "react";
import { cx, Icon } from "../../HomeUI";
import { contactById, contactsFor, markRead, OWNER_NAME, typingNow, useSocial, type Contact, type PhoneOwner } from "../../social";
import { CallButtons, MissedCalls, type OpenChat, type PhoneEventHandler } from "./shared";
import { Composer, MessageList } from "./Conversation";
import { CallOverlay } from "./CallOverlay";
import { ChatsTab, ContactsTab } from "./WeChatTabs";
import { DiscoverTab, MeTab } from "./WeChatDiscover";

type WxTab = "chats" | "contacts" | "discover" | "me";

const TABS = [
  ["chats", "message", "微信"],
  ["contacts", "people", "通訊錄"],
  ["discover", "globe", "發現"],
  ["me", "person", "我"],
] as const;

const TITLES: Record<WxTab, string> = { chats: "微信", contacts: "通訊錄", discover: "發現", me: "我" };

function WeChatNav(p: { tab: WxTab; setTab: (t: WxTab) => void; totalUnread: number; reqCount: number }) {
  const badgeCls = "absolute top-1 right-[22%] flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d5553f] px-1 text-[12px] font-bold text-white";
  return (
    <nav aria-label="微信分頁" className="mt-1 grid shrink-0 grid-cols-4 rounded-[22px] bg-tile p-1">
      {TABS.map(([id, icon, label]) => (
        <button
          key={id}
          type="button"
          aria-label={id === "chats" && p.totalUnread ? `微信，${p.totalUnread} 條未讀` : label}
          aria-current={p.tab === id ? "page" : undefined}
          onClick={() => p.setTab(id)}
          className={cx(
            "press relative flex flex-col items-center gap-0.5 rounded-[18px] py-1 text-[13px] leading-[17px] font-semibold",
            p.tab === id ? "bg-white text-sage-deep" : "text-dim",
          )}
        >
          <Icon name={icon} size={23} />
          {label}
          {id === "chats" && p.totalUnread > 0 && <span className={badgeCls}>{p.totalUnread}</span>}
          {id === "contacts" && p.reqCount > 0 && <span className={badgeCls}>{p.reqCount}</span>}
        </button>
      ))}
    </nav>
  );
}

function ActiveChatView(p: {
  chat: Contact;
  owner: PhoneOwner;
  current: OpenChat | null;
  controlled: boolean;
  msgs: ReturnType<typeof useSocial>["accounts"][PhoneOwner]["messages"][string];
  setCurrent: (chat: OpenChat | null) => void;
  onPhoneEvent?: PhoneEventHandler;
}) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px]">
      {!p.controlled && (
        <div className="flex items-center gap-1 bg-tile px-1 py-1">
          <button
            type="button"
            aria-label="返回聊天列表"
            onClick={() => p.setCurrent(null)}
            className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-white"
          >
            <Icon name="back" size={22} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-bold">{p.chat.name}</p>
            <p className="truncate text-[12px] text-dim">{typingNow(p.owner, p.chat.id) ? "正在輸入…" : p.chat.role}</p>
          </div>
          <CallButtons chat={{ id: p.chat.id }} onChat={p.setCurrent} />
        </div>
      )}
      <MessageList contact={p.chat} msgs={p.msgs} owner={p.owner} onPhoneEvent={p.onPhoneEvent} />
      <Composer contact={p.chat} owner={p.owner} onPhoneEvent={p.onPhoneEvent} />
      {p.current?.call && (
        <CallOverlay
          contact={p.chat}
          owner={p.owner}
          video={p.current.call === "video"}
          onClose={() => p.setCurrent({ id: p.chat.id })}
          onPhoneEvent={p.onPhoneEvent}
        />
      )}
    </div>
  );
}

export function WeChatPage({
  owner = "shu", open, onChat, openChatId, nonce, onPhoneEvent,
}: {
  owner?: PhoneOwner;
  open?: OpenChat | null;
  onChat?: (chat: OpenChat | null) => void;
  openChatId?: string | null;
  nonce?: number;
  onPhoneEvent?: PhoneEventHandler;
}) {
  const [innerOpen, setInnerOpen] = useState<OpenChat | null>(null);
  const current = onChat ? open ?? null : innerOpen;
  const setCurrent = (chat: OpenChat | null) => { if (onChat) onChat(chat); else setInnerOpen(chat); };
  const social = useSocial();
  const account = social.accounts[owner];
  const me = OWNER_NAME[owner];
  const [tab, setTab] = useState<WxTab>("chats");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (openChatId) { setTab("chats"); setCurrent({ id: openChatId }); markRead(owner, openChatId); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  const friends = contactsFor(owner).filter((x) => account.friends.includes(x.id));
  const chatList = friends
    .map((x) => ({ x, last: account.messages[x.id]?.at(-1), unread: account.unread[x.id] ?? 0 }))
    .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
  const totalUnread = chatList.reduce((n, q) => n + q.unread, 0);
  const chat = current && current.id !== `partner-${owner}` ? contactById(current.id) : undefined;
  const say = (t: string) => { setNotice(t); setTimeout(() => setNotice(""), 2600); };
  const openChat = (id: string) => { setCurrent({ id }); markRead(owner, id); };

  if (chat) {
    return (
      <ActiveChatView
        chat={chat} owner={owner} current={current} controlled={Boolean(onChat)}
        msgs={account.messages[chat.id] ?? []} setCurrent={setCurrent} onPhoneEvent={onPhoneEvent}
      />
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {!onChat && (
        <div className="flex items-center justify-between px-1 py-1">
          <p className="text-[17px] font-bold">
            {TITLES[tab]}
            {tab === "chats" && totalUnread > 0 && <span className="text-dim">（{totalUnread}）</span>}
          </p>
          <button
            type="button"
            aria-label="添加朋友"
            onClick={() => setTab("contacts")}
            className="press flex h-11 w-11 items-center justify-center rounded-full active:bg-tile"
          >
            <Icon name="plus" size={22} />
          </button>
        </div>
      )}
      <MissedCalls owner={owner} />
      {notice && <p role="status" className="mb-2 rounded-[18px] bg-sage-soft px-3.5 py-2 text-[14px] text-sage-deep">{notice}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "chats" && <ChatsTab chatList={chatList} openChat={openChat} />}
        {tab === "contacts" && (
          <ContactsTab
            owner={owner} account={account} social={social} friends={friends} say={say}
            onStartChat={(id) => { setTab("chats"); openChat(id); }}
          />
        )}
        {tab === "discover" && <DiscoverTab owner={owner} me={me} account={account} social={social} say={say} />}
        {tab === "me" && <MeTab owner={owner} me={me} social={social} />}
      </div>
      <WeChatNav tab={tab} setTab={setTab} totalUnread={totalUnread} reqCount={account.requests.length} />
    </div>
  );
}
