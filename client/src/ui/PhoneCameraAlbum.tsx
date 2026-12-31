import { useState } from "react";
import type { PhoneEventHandler } from "../WeChat";
import { PhotoArt, allPhotos, deletePhoto, photoById, photoTime, savePhoto, type Photo } from "../photos";
import { OWNER_NAME, postMoment, type PhoneOwner } from "../social";
import { playShutter, unlockAudio } from "../sound";
import { cx } from "./Controls";
import { CAMERA_SCENES, type PhoneApp } from "./phoneTypes";

function LastShotBanner({
  owner, shot, onClear, onApp, startXhsPost,
}: {
  owner: PhoneOwner;
  shot: Photo;
  onClear: () => void;
  onApp: (app: PhoneApp) => void;
  startXhsPost: (photo: Photo) => void;
}) {
  return (
    <div className="mt-3 rounded-[14px] bg-sage-soft px-3 py-2" role="status">
      <p className="text-[14px] font-semibold text-sage-deep">
        拍好了，已存入{OWNER_NAME[owner]}相冊：{shot.label}
      </p>
      <div className="mt-2 flex gap-2">
        <button
          type="button" className="rounded-[10px] bg-[#07c160] px-3.5 text-[14px] font-semibold text-white"
          onClick={() => { postMoment(owner, `剛拍的：${shot.label}`, shot.id); onClear(); }}
        >
          發朋友圈
        </button>
        <button
          type="button" aria-label={`發小紅書打卡：${shot.label}`}
          className="rounded-[10px] bg-[#ff2442] px-3.5 text-[14px] font-bold text-white"
          onClick={() => { onClear(); startXhsPost(shot); }}
        >
          發小紅書
        </button>
        <button type="button" className="rounded-[10px] bg-white px-3.5 text-[14px] font-semibold" onClick={() => onApp("album")}>
          看相冊
        </button>
      </div>
    </div>
  );
}

export function PhoneCameraView({
  owner, onApp, onPhoneEvent, onShotSaved, startXhsPost,
}: {
  owner: PhoneOwner;
  onApp: (app: PhoneApp) => void;
  onPhoneEvent?: PhoneEventHandler;
  onShotSaved: () => void;
  startXhsPost: (photo: Photo) => void;
}) {
  const [scene, setScene] = useState(0);
  const [flash, setFlash] = useState(false);
  const [lastShot, setLastShot] = useState<Photo | null>(null);
  const takePhoto = () => {
    unlockAudio();
    onPhoneEvent?.({ kind: "photo", name: "相機" });
    playShutter();
    setFlash(true);
    window.setTimeout(() => setFlash(false), 260);
    setLastShot(savePhoto(owner, CAMERA_SCENES[scene]!.kind, CAMERA_SCENES[scene]!.label));
    onShotSaved();
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="relative overflow-hidden rounded-[18px] bg-black">
        <PhotoArt
          photo={{ id: "viewfinder", kind: CAMERA_SCENES[scene]!.kind, label: CAMERA_SCENES[scene]!.label, at: 0 }}
          className="block h-64 w-full"
        />
        <span aria-hidden="true" className="absolute inset-4 rounded-[10px] border-2 border-white/50" />
        <span className="absolute top-3 left-3 rounded-full bg-black/45 px-2.5 py-1 text-[13px] font-semibold text-white">
          取景中 · {CAMERA_SCENES[scene]!.label}
        </span>
        {flash && <span aria-hidden="true" className="absolute inset-0 bg-white" />}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="選拍照場景">
        {CAMERA_SCENES.map((item, i) => (
          <button
            key={item.kind} type="button" aria-pressed={scene === i} onClick={() => setScene(i)}
            className={cx("rounded-full px-3 text-[14px] font-semibold", scene === i ? "bg-sage text-white" : "bg-tile text-dim")}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-center gap-5">
        <button type="button" aria-label="打開相冊" onClick={() => onApp("album")} className="h-14 w-14 overflow-hidden rounded-[14px] border-2 border-line">
          <PhotoArt photo={lastShot ?? photoById("libie-1")} className="block h-full w-full" />
        </button>
        <button type="button" aria-label="拍照" onClick={takePhoto} className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-ink/70 bg-white">
          <span aria-hidden="true" className="h-14 w-14 rounded-full bg-ink/80" />
        </button>
        <span className="w-14 text-center text-[13px] text-dim">舉起手機<br />茄子！</span>
      </div>
      {lastShot && <LastShotBanner owner={owner} shot={lastShot} onClear={() => setLastShot(null)} onApp={onApp} startXhsPost={startXhsPost} />}
    </div>
  );
}

function AlbumPhotoDetail({
  owner, viewPhoto, setViewPhoto, onDeleted, startXhsPost,
}: {
  owner: PhoneOwner;
  viewPhoto: Photo;
  setViewPhoto: (p: Photo | null) => void;
  onDeleted: () => void;
  startXhsPost: (photo: Photo) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  return (
    <div>
      <PhotoArt photo={viewPhoto} className="block h-64 w-full rounded-[18px]" />
      <p className="mt-2 text-[16px] font-bold">{viewPhoto.label}</p>
      {(viewPhoto.place || viewPhoto.at > 0) && (
        <p className="text-[13px] text-dim">{viewPhoto.place ? `${viewPhoto.place}打卡 · ` : ""}{photoTime(viewPhoto.at)}</p>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button" className="rounded-[10px] bg-[#07c160] px-3.5 text-[14px] font-semibold text-white"
          onClick={() => { postMoment(owner, viewPhoto.label, viewPhoto.id); setViewPhoto(null); }}
        >
          發朋友圈
        </button>
        <button
          type="button" aria-label={`發小紅書打卡：${viewPhoto.label}`}
          className="rounded-[10px] bg-[#ff2442] px-3.5 text-[14px] font-bold text-white"
          onClick={() => { setViewPhoto(null); startXhsPost(viewPhoto); }}
        >
          發小紅書
        </button>
        <button type="button" className="rounded-[10px] bg-tile px-3.5 text-[14px] font-semibold" onClick={() => setViewPhoto(null)}>返回相冊</button>
        <button
          type="button" aria-label={`刪除照片：${viewPhoto.label}`}
          className="rounded-[10px] bg-[#fdeef0] px-3.5 text-[14px] font-semibold text-[#a03a4a]"
          onClick={() => setConfirmDelete(viewPhoto.id)}
        >
          刪除照片
        </button>
      </div>
      {confirmDelete === viewPhoto.id && (
        <div role="alertdialog" aria-label="確認刪除照片" className="mt-2 flex items-center gap-2 rounded-[12px] bg-[#fdeef0] px-3 py-2">
          <p className="flex-1 text-[14px] font-semibold text-[#a03a4a]">
            確定刪除這張照片嗎？只刪{OWNER_NAME[owner]}相冊裡的，刪了就沒有了。
          </p>
          <button
            type="button" aria-label="確認刪除這張照片"
            className="min-h-11 shrink-0 rounded-[10px] bg-[#a03a4a] px-3.5 text-[14px] font-bold text-white"
            onClick={() => { deletePhoto(owner, viewPhoto.id); setConfirmDelete(null); setViewPhoto(null); onDeleted(); }}
          >
            確認刪除
          </button>
          <button type="button" aria-label="取消刪除照片" className="min-h-11 shrink-0 rounded-[10px] bg-white px-3.5 text-[14px] font-semibold" onClick={() => setConfirmDelete(null)}>
            取消
          </button>
        </div>
      )}
    </div>
  );
}

export function PhoneAlbumView({
  owner, albumTick, viewPhoto, setViewPhoto, onDeleted, startXhsPost,
}: {
  owner: PhoneOwner;
  albumTick: number;
  viewPhoto: Photo | null;
  setViewPhoto: (p: Photo | null) => void;
  onDeleted: () => void;
  startXhsPost: (photo: Photo) => void;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" key={albumTick}>
      {viewPhoto ? (
        <AlbumPhotoDetail owner={owner} viewPhoto={viewPhoto} setViewPhoto={setViewPhoto} onDeleted={onDeleted} startXhsPost={startXhsPost} />
      ) : (
        <>
          <p className="mb-2 text-[14px] text-dim">{OWNER_NAME[owner]}的相冊 · {allPhotos(owner).length} 張照片，最新在最前面</p>
          <div className="grid grid-cols-3 gap-1.5">
            {allPhotos(owner).map((photo) => (
              <button
                key={photo.id} type="button"
                aria-label={`查看照片：${photo.label}${photo.place ? `，${photo.place}` : ""}${photo.at ? `，${photoTime(photo.at)}` : ""}`}
                onClick={() => setViewPhoto(photo)} className="overflow-hidden rounded-[10px] text-left"
              >
                <PhotoArt photo={photo} className="block h-24 w-full" />
                {(photo.place || photo.at > 0) && (
                  <span className="block bg-white px-1.5 py-1 text-[11px] leading-tight text-dim">
                    {photo.place ? `${photo.place} · ` : ""}{photoTime(photo.at)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
