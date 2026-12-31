import { useState, type ReactNode, type RefObject } from "react";
import { WeChatPage, type OpenChat, type PhoneEventHandler } from "../WeChat";
import type { Photo } from "../photos";
import { useSocial, type PhoneOwner } from "../social";
import type { FeedNote } from "../xhs";
import { Icon, Pick } from "./Controls";
import { PhoneAlbumView, PhoneCameraView } from "./PhoneCameraAlbum";
import { PhoneMapView, PhoneMusicView, PhoneSettingsView, PhoneWeatherView } from "./PhoneUtilities";
import { PhoneXhsView, type XhsTab } from "./PhoneXhs";
import type { XhsDraft } from "./PhoneXhsMine";
import { HOME_APPS, weatherOf, type PhoneApp } from "./phoneTypes";

export interface PhonePageProps {
  /** Whose phone it is: their WeChat, album and 小紅書 account. */
  owner: PhoneOwner;
  /** Null: the first page with all the apps. */
  app: PhoneApp | null;
  onApp: (app: PhoneApp) => void;
  /** Pages with the home's shared data: calendar, recipes, notices. */
  slots: Partial<Record<PhoneApp, ReactNode>>;
  chat: OpenChat | null;
  onChat: (chat: OpenChat | null) => void;
  /** Set to a step back inside the open app; it answers false when there is none. */
  back: RefObject<(() => boolean) | null>;
  onPhoneEvent?: PhoneEventHandler;
  /** Messages nobody has answered yet. */
  notices?: number;
  /** 小紅書廣告酬勞進錢包。 */
  onEarn?: (amount: number, label: string) => void;
}

function PhoneHomeGrid({ unread, notices, onApp }: { unread: number; notices?: number; onApp: (app: PhoneApp) => void }) {
  const today = weatherOf(new Date().getDate());
  return (
    <>
      <button
        type="button" aria-label={`天氣：${today.kind}，${today.now}度`} onClick={() => onApp("weather")}
        className="press mb-4 flex h-16 w-full items-center gap-3 rounded-[20px] bg-gradient-to-r from-[#7ea6c4] to-[#a9c6d6] px-4 text-left text-white"
      >
        <Icon name={today.kind === "晴" ? "sun" : "globe"} size={28} />
        <span className="flex-1 text-[15px] font-semibold">阿德萊德 · {today.kind}</span>
        <span className="text-[26px] leading-none font-bold">{today.now}°</span>
      </button>
      <div role="group" aria-label="手機應用" className="grid grid-cols-4 gap-x-1 gap-y-3">
        {HOME_APPS.map(([id, label, icon, colour]) => (
          <Pick
            key={id} icon={icon} label={label} dot={colour}
            badge={id === "wechat" ? unread : id === "notices" ? notices : 0}
            onClick={() => onApp(id)}
          />
        ))}
      </div>
    </>
  );
}

export function PhonePage({ owner, app, onApp, slots, chat, onChat, back, onPhoneEvent, notices, onEarn }: PhonePageProps) {
  const social = useSocial();
  const unread = Object.values(social.accounts[owner].unread).reduce((a, b) => a + b, 0);
  const [albumTick, setAlbumTick] = useState(0);
  const [viewPhoto, setViewPhoto] = useState<Photo | null>(null);
  const [xhsTab, setXhsTab] = useState<XhsTab>("discover");
  const [openFeed, setOpenFeed] = useState<FeedNote | null>(null);
  const [openFanPost, setOpenFanPost] = useState<string | null>(null);
  const [dmBlogger, setDmBlogger] = useState<string | null>(null);
  const [xhsDraft, setXhsDraft] = useState<XhsDraft | null>(null);

  const startXhsPost = (photo: Photo) => {
    setXhsDraft({
      photo,
      title: photo.place ? `${photo.place}打卡成功` : photo.label,
      caption: photo.place
        ? `來${photo.place}打卡啦，${photo.label}。天氣好，心情也好，和 libie 一起慢慢過日子。`
        : `${photo.label}，記錄一下小家的日常。`,
    });
    onApp("xhs");
    setOpenFeed(null);
    setXhsTab("mine");
  };

  back.current = () => {
    if (app === "xhs" && dmBlogger) setDmBlogger(null);
    else if (app === "xhs" && openFanPost) setOpenFanPost(null);
    else if (app === "xhs" && openFeed) setOpenFeed(null);
    else if (app === "album" && viewPhoto) setViewPhoto(null);
    else return false;
    return true;
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {app === null && <PhoneHomeGrid unread={unread} notices={notices} onApp={onApp} />}
      {app !== null && slots[app]}
      {app === "wechat" && <WeChatPage owner={owner} open={chat} onChat={onChat} onPhoneEvent={onPhoneEvent} />}
      {app === "xhs" && (
        <PhoneXhsView
          owner={owner} active={app === "xhs"} onApp={onApp} onEarn={onEarn}
          xhsDraft={xhsDraft} setXhsDraft={setXhsDraft} xhsTab={xhsTab} setXhsTab={setXhsTab}
          openFeed={openFeed} setOpenFeed={setOpenFeed} openFanPost={openFanPost} setOpenFanPost={setOpenFanPost}
          dmBlogger={dmBlogger} setDmBlogger={setDmBlogger}
        />
      )}
      {app === "camera" && (
        <PhoneCameraView owner={owner} onApp={onApp} onPhoneEvent={onPhoneEvent} onShotSaved={() => setAlbumTick((n) => n + 1)} startXhsPost={startXhsPost} />
      )}
      {app === "album" && (
        <PhoneAlbumView owner={owner} albumTick={albumTick} viewPhoto={viewPhoto} setViewPhoto={setViewPhoto} onDeleted={() => setAlbumTick((n) => n + 1)} startXhsPost={startXhsPost} />
      )}
      {app === "music" && <PhoneMusicView />}
      {app === "map" && <PhoneMapView />}
      {app === "weather" && <PhoneWeatherView />}
      {app === "settings" && <PhoneSettingsView owner={owner} />}
    </div>
  );
}
