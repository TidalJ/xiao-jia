/* The phone albums: drawn photos of libie, the couple and their days
   out, plus photos taken with each phone's camera or on a trip
   check-in, saved into that person's own album (kept on this device). */

export type PhotoKind = "libie" | "couple" | "beach" | "home" | "food" | "garden" | "sunset" | "catnap";

export interface Photo {
  id: string;
  kind: PhotoKind;
  label: string;
  /** Where it was taken, for travel check-ins. */
  place?: string;
  at: number;
}

export const PHOTO_LIBRARY: readonly Photo[] = [
  { id: "libie-1", kind: "libie", label: "libie 金漸層特寫", at: 0 },
  { id: "couple-1", kind: "couple", label: "小團小鼠沙發合照", at: 0 },
  { id: "beach-1", kind: "beach", label: "海邊假期", at: 0 },
  { id: "home-1", kind: "home", label: "我們的小家", at: 0 },
  { id: "food-1", kind: "food", label: "今晚火鍋", at: 0 },
  { id: "garden-1", kind: "garden", label: "陽台小花園", at: 0 },
  { id: "sunset-1", kind: "sunset", label: "阿德萊德日落", at: 0 },
  { id: "catnap-1", kind: "catnap", label: "libie 睡午覺", at: 0 },
];

/* Each phone has its own album: photos 小團 takes are on 小團's phone,
   photos 小鼠 takes are on 小鼠's. The starter library is on both. */
export type AlbumOwner = "tuan" | "shu";
const KEY = "home-album-photos-v2";
const OLD_KEY = "home-album-photos";

type Albums = Record<AlbumOwner, Photo[]>;
function loadAlbums(): Albums {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Albums> | null;
    if (raw && (Array.isArray(raw.tuan) || Array.isArray(raw.shu))) {
      const clean = (list: Photo[] | undefined) => (Array.isArray(list) ? list.filter((p) => p && p.id && p.kind) : []);
      return { tuan: clean(raw.tuan), shu: clean(raw.shu) };
    }
    /* The old shared album was on the phone being looked at: 小鼠's. */
    const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? "[]") as Photo[];
    return { tuan: [], shu: Array.isArray(old) ? old.filter((p) => p && p.id && p.kind) : [] };
  } catch {
    return { tuan: [], shu: [] };
  }
}

export function takenPhotos(owner: AlbumOwner): Photo[] {
  return loadAlbums()[owner];
}

/** Save a photo into this owner's album, newest first, right away. */
export function savePhoto(owner: AlbumOwner, kind: PhotoKind, label: string, place?: string): Photo {
  const photo: Photo = { id: `shot-${owner}-${Date.now()}`, kind, label, place, at: Date.now() };
  try {
    const albums = loadAlbums();
    albums[owner] = [photo, ...albums[owner]].slice(0, 60);
    localStorage.setItem(KEY, JSON.stringify(albums));
  } catch { /* album just will not keep it */ }
  return photo;
}

const DELETED_KEY = "home-album-deleted-v1";
function deletedIds(owner: AlbumOwner): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(DELETED_KEY) ?? "{}") as Partial<Record<AlbumOwner, string[]>>;
    return Array.isArray(raw[owner]) ? raw[owner]! : [];
  } catch { return []; }
}

/** Delete one photo from this owner's own album (the other phone keeps theirs). */
export function deletePhoto(owner: AlbumOwner, id: string): void {
  try {
    const albums = loadAlbums();
    albums[owner] = albums[owner].filter((p) => p.id !== id);
    localStorage.setItem(KEY, JSON.stringify(albums));
    const raw = JSON.parse(localStorage.getItem(DELETED_KEY) ?? "{}") as Partial<Record<AlbumOwner, string[]>>;
    raw[owner] = [...new Set([...(raw[owner] ?? []), id])].slice(-200);
    localStorage.setItem(DELETED_KEY, JSON.stringify(raw));
  } catch { /* ignore */ }
}

/** This owner's album: their own photos first, then the starter library. */
export function allPhotos(owner: AlbumOwner): Photo[] {
  const gone = new Set(deletedIds(owner));
  return [...takenPhotos(owner), ...PHOTO_LIBRARY].filter((p) => !gone.has(p.id));
}

export function photoById(id: string | undefined): Photo {
  const albums = loadAlbums();
  return [...albums.tuan, ...albums.shu, ...PHOTO_LIBRARY].find((p) => p.id === id) ?? PHOTO_LIBRARY[0]!;
}

export const photoTime = (at: number): string => at
  ? new Date(at).toLocaleString("zh-TW", { timeZone: "Australia/Adelaide", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
  : "";

/** The couple posing for a check-in photo: 小團 waving, 小鼠 with a V sign. */
function CouplePose({ x = 100, y = 118, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* 小團 */}
      <g transform="translate(-26 0)">
        <path d="M-6-34 L-20-52" stroke="#f2c9a4" strokeWidth="7" strokeLinecap="round" />
        <path d="M8-34 L18-18" stroke="#f2c9a4" strokeWidth="7" strokeLinecap="round" />
        <rect x="-13" y="-40" width="26" height="30" rx="9" fill="#5b7fa6" />
        <rect x="-12" y="-12" width="10" height="20" rx="4" fill="#3a4a6b" />
        <rect x="2" y="-12" width="10" height="20" rx="4" fill="#3a4a6b" />
        <ellipse cx="-7" cy="10" rx="7" ry="4" fill="#4a4a55" />
        <ellipse cx="7" cy="10" rx="7" ry="4" fill="#4a4a55" />
        <circle cx="0" cy="-54" r="15" fill="#f2c9a4" />
        <path d="M-15-56 a15 15 0 0 1 30 0 l0-4 a15 12 0 0 0-30 0z" fill="#3a2a1c" />
        <circle cx="-5" cy="-53" r="2" fill="#3a2a1c" /><circle cx="5" cy="-53" r="2" fill="#3a2a1c" />
        <path d="M-4-46 q4 4 8 0" stroke="#b5574d" strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="-9" cy="-48" r="3" fill="#f2a8a0" opacity="0.7" /><circle cx="9" cy="-48" r="3" fill="#f2a8a0" opacity="0.7" />
      </g>
      {/* 小鼠 */}
      <g transform="translate(26 0)">
        <path d="M-8-34 L-18-18" stroke="#f7d3ae" strokeWidth="7" strokeLinecap="round" />
        <path d="M8-36 L20-54" stroke="#f7d3ae" strokeWidth="7" strokeLinecap="round" />
        <path d="M20-54 l-3-8 M20-54 l4-7" stroke="#f7d3ae" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M-11-40 h22 l7 30 h-36z" fill="#e58aa5" />
        <rect x="-10" y="-12" width="8" height="18" rx="4" fill="#f7d3ae" />
        <rect x="3" y="-12" width="8" height="18" rx="4" fill="#f7d3ae" />
        <ellipse cx="-6" cy="9" rx="6.5" ry="3.6" fill="#b34f38" />
        <ellipse cx="7" cy="9" rx="6.5" ry="3.6" fill="#b34f38" />
        <circle cx="-11" cy="-68" r="6" fill="#e8a8bc" /><circle cx="11" cy="-68" r="6" fill="#e8a8bc" />
        <circle cx="-11" cy="-68" r="3" fill="#f7d3e0" /><circle cx="11" cy="-68" r="3" fill="#f7d3e0" />
        <circle cx="0" cy="-54" r="15" fill="#f7d3ae" />
        <path d="M-15-54 a15 15 0 0 1 30 0 l3 20 h-7 l-2-13 h-18 l-2 13 h-7z" fill="#6e3a22" />
        <circle cx="-5" cy="-53" r="2" fill="#3a2a1c" /><circle cx="5" cy="-53" r="2" fill="#3a2a1c" />
        <path d="M-4-46 q4 4 8 0" stroke="#b5574d" strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="-9" cy="-48" r="3" fill="#f2a8a0" opacity="0.8" /><circle cx="9" cy="-48" r="3" fill="#f2a8a0" opacity="0.8" />
      </g>
    </g>
  );
}

/** Correct scenery for the place the photo was taken at. */
function Scenery({ place, kind }: { place?: string; kind: PhotoKind }) {
  const p = place ?? "";
  if (p.includes("燈塔")) return (<>
    <rect width="200" height="150" fill="#f7b267" /><circle cx="168" cy="30" r="15" fill="#ffe9a8" />
    <rect y="104" width="200" height="46" fill="#c95f4a" />
    <path d="M0 112 Q25 105 50 112 T100 112 T150 112 T200 112 V150 H0Z" fill="#e07a5f" />
    <g><path d="M28 108 L38 34 h16 L64 108Z" fill="#fdf6ec" />
    <path d="M33 82 L59 82 L62 96 L30 96Z M37 52 L55 52 L57 66 L35 66Z" fill="#c94f4f" />
    <rect x="36" y="24" width="20" height="12" rx="2" fill="#4a4a55" /><circle cx="46" cy="30" r="5" fill="#ffe9a8" />
    <path d="M56 28 L120 14 L120 44Z" fill="#ffe9a8" opacity="0.35" /></g>
  </>);
  if (p.includes("營地") || p.includes("營火")) return (<>
    <rect width="200" height="150" fill="#2e3a5c" />
    {[[24,20],[60,12],[104,18],[150,10],[182,26],[84,30]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="2" fill="#ffe9a8" />)}
    <circle cx="172" cy="28" r="11" fill="#f6ead6" />
    <rect y="106" width="200" height="44" fill="#3f5a44" />
    <path d="M18 108 L48 62 L78 108Z" fill="#e08a4c" /><path d="M38 108 L48 84 L58 108Z" fill="#8a4a3a" />
    <g><path d="M150 112 q6-18 0-28 q12 10 8 28Z" fill="#f2c14e" /><path d="M152 112 q4-12 0-19 q8 7 5 19Z" fill="#e07a3f" />
    <rect x="138" y="110" width="30" height="6" rx="3" fill="#6e4a2b" transform="rotate(-8 153 113)" /></g>
  </>);
  if (p.includes("游泳池")) return (<>
    <rect width="200" height="150" fill="#bfe8f5" /><circle cx="170" cy="26" r="14" fill="#ffe9a8" />
    <rect y="78" width="200" height="72" fill="#3fa7c9" />
    {[92,110,128].map((y) => <path key={y} d={`M0 ${y} Q25 ${y-7} 50 ${y} T100 ${y} T150 ${y} T200 ${y}`} stroke="#bfe8f5" strokeWidth="3.4" fill="none" />)}
    <circle cx="36" cy="96" r="13" fill="none" stroke="#e58aa5" strokeWidth="7" />
    <path d="M160 78 v-26 h18" stroke="#8a8f96" strokeWidth="5" fill="none" strokeLinecap="round" />
  </>);
  if (p.includes("公園")) return (<>
    <rect width="200" height="150" fill="#dff0d8" /><circle cx="30" cy="24" r="13" fill="#ffe9a8" />
    <rect y="112" width="200" height="38" fill="#8fbf7f" />
    <rect x="122" y="34" width="62" height="42" rx="4" fill="#4a4a55" /><rect x="127" y="39" width="52" height="32" fill="#aee3f5" />
    <path d="M153 76 v22 M138 98 h30" stroke="#6e4a2b" strokeWidth="5" strokeLinecap="round" />
    {[26,58].map((x) => (<g key={x}><rect x={x-3} y="76" width="6" height="38" fill="#6e4a2b" /><circle cx={x} cy="62" r="20" fill="#5c9463" /><circle cx={x-13} cy="74" r="13" fill="#7ab87f" /></g>))}
  </>);
  if (p.includes("海邊") || kind === "beach" || kind === "sunset") return (<>
    <rect width="200" height="150" fill={kind === "sunset" ? "#f7b267" : "#aee3f5"} />
    <circle cx="164" cy="30" r="15" fill="#ffe9a8" />
    <rect y="84" width="200" height="34" fill={kind === "sunset" ? "#e07a5f" : "#3fa7c9"} />
    <path d="M0 94 Q25 87 50 94 T100 94 T150 94 T200 94" stroke="#eaf7fc" strokeWidth="3.4" fill="none" />
    <rect y="116" width="200" height="34" fill="#f2ddae" />
    <g><path d="M150 118 L162 84" stroke="#8a5a3a" strokeWidth="4" strokeLinecap="round" />
    <path d="M128 88 a36 20 0 0 1 68 0 l-12 3 a24 12 0 0 0-44 0Z" fill="#e58aa5" /></g>
    <path d="M24 116 Q30 88 18 72 M24 116 Q36 90 50 80" stroke="#5c9463" strokeWidth="5" fill="none" strokeLinecap="round" />
  </>);
  if (p.includes("衣服店")) return (<>
    <rect width="200" height="150" fill="#fdf3e6" />
    <rect y="118" width="200" height="32" fill="#e8d5b8" />
    <rect x="58" y="10" width="84" height="22" rx="6" fill="#8a5a3c" />
    <text x="100" y="26" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff8ec">衣服店</text>
    {/* rails of clothes either side */}
    {[14, 158].map((x) => (<g key={x}>
      <path d={`M${x} 118 V44 M${x + 28} 118 V44 M${x - 2} 46 H${x + 30}`} stroke="#8a8f96" strokeWidth="3.4" strokeLinecap="round" />
      {["#e58aa5", "#5b7fa6", "#f5d67b"].map((c, i) => (
        <path key={c} d={`M${x + 3 + i * 9} 50 l4-4 4 4 v26 h-8z`} fill={c} />
      ))}
    </g>))}
    {/* the 一字肩 gown on its mannequin */}
    <g transform="translate(178 118)"><path d="M-9-58 h18 l-4 16 12 42 h-34 l12-42z" fill="#c94f72" />
    <rect x="-10" y="-62" width="20" height="6" rx="3" fill="#c94f72" /><rect x="-7" y="-44" width="14" height="4" fill="#f3d48a" /></g>
  </>);
  if (p.includes("首飾店")) return (<>
    <rect width="200" height="150" fill="#2e2c34" />
    <rect y="118" width="200" height="32" fill="#453f52" />
    <rect x="58" y="10" width="84" height="22" rx="6" fill="#1e1c24" stroke="#d6a757" strokeWidth="1.6" />
    <text x="100" y="26" textAnchor="middle" fontSize="13" fontWeight="700" fill="#f3d48a">首飾店</text>
    {[12, 140].map((x) => (<g key={x}>
      <rect x={x} y="76" width="48" height="42" rx="4" fill="#5a4632" />
      <rect x={x + 3} y="58" width="42" height="20" rx="3" fill="#cfe6ec" opacity="0.55" />
      <circle cx={x + 14} cy="70" r="5" fill="#f2c14e" /><circle cx={x + 26} cy="66" r="4" fill="#d8ecf5" />
      <circle cx={x + 36} cy="71" r="4.5" fill="#e58aa5" />
    </g>))}
    {[[36,44],[164,40],[100,44],[60,34],[142,54]].map(([x = 0, y = 0]) => (
      <path key={x} d={`M${x} ${y - 7} l2 5 5 2 -5 2 -2 5 -2-5 -5-2 5-2z`} fill="#ffe9a8" />
    ))}
  </>);
  if (p.includes("健身房")) return (<>
    <rect width="200" height="150" fill="#e3ecf2" />
    <rect y="118" width="200" height="32" fill="#9db5c4" />
    <rect x="62" y="10" width="76" height="22" rx="6" fill="#41603b" />
    <text x="100" y="26" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff8ec">健身房</text>
    {/* treadmill */}
    <g><rect x="8" y="104" width="52" height="9" rx="4" fill="#4a4a55" />
    <path d="M52 104 L58 72 h14" stroke="#4a4a55" strokeWidth="5" fill="none" strokeLinecap="round" />
    <rect x="56" y="62" width="20" height="12" rx="2" fill="#7ab8d9" /></g>
    {/* dumbbell rack */}
    <g><rect x="142" y="98" width="50" height="6" fill="#6e4a2b" />
    {[150, 166, 182].map((x) => (<g key={x}><rect x={x - 7} y="84" width="5" height="15" rx="2" fill="#3a3a44" />
    <rect x={x + 3} y="84" width="5" height="15" rx="2" fill="#3a3a44" /><rect x={x - 3} y="89" width="7" height="4" fill="#8a8f96" /></g>))}</g>
  </>);
  if (p.includes("超市")) return (<>
    <rect width="200" height="150" fill="#eef6e8" />
    <rect y="118" width="200" height="32" fill="#cfd8c2" />
    <rect x="70" y="10" width="60" height="22" rx="6" fill="#61805a" />
    <text x="100" y="26" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff8ec">超市</text>
    {[10, 146].map((x) => (<g key={x}>
      <rect x={x} y="44" width="44" height="74" rx="3" fill="#d9b07c" />
      {[56, 76, 96].map((y) => (<g key={y}><rect x={x + 2} y={y} width="40" height="4" fill="#8a5a3c" />
      {["#e58a5f", "#7ab87f", "#f2c14e", "#e58aa5"].map((c, i) => (
        <rect key={c} x={x + 5 + i * 10} y={y - 11} width="8" height="11" rx="2" fill={c} />))}</g>))}
    </g>))}
    {/* shopping cart */}
    <g transform="translate(158 96)"><path d="M0 0 h34 l-5 20 H6z" fill="none" stroke="#8a8f96" strokeWidth="3" />
    <circle cx="10" cy="27" r="4" fill="#4a4a55" /><circle cx="27" cy="27" r="4" fill="#4a4a55" />
    <circle cx="13" cy="-3" r="6" fill="#7ab87f" /><circle cx="24" cy="-4" r="5" fill="#e58a5f" /></g>
  </>);
  if (p.includes("中醫院")) return (<>
    <rect width="200" height="150" fill="#eef3e6" />
    <rect y="118" width="200" height="32" fill="#c9d4ba" />
    <rect x="58" y="10" width="84" height="22" rx="6" fill="#41603b" />
    <text x="100" y="26" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff8ec">中醫院</text>
    {/* herb cabinet */}
    <g><rect x="8" y="44" width="52" height="74" rx="3" fill="#8a5a3c" />
    {[0,1,2,3].map((r) => [0,1,2].map((c) => (
      <g key={`${r}-${c}`}><rect x={12 + c * 16} y={49 + r * 17} width="14" height="14" rx="2" fill="#c08a55" />
      <rect x={16 + c * 16} y={53 + r * 17} width="6" height="5" fill="#fdf6ec" /></g>)))}</g>
    {/* desk with pulse pillow */}
    <g><rect x="138" y="92" width="54" height="8" rx="3" fill="#8a5a3c" />
    <rect x="144" y="100" width="42" height="18" fill="#c08a55" />
    <rect x="152" y="84" width="24" height="9" rx="4" fill="#d27f86" /></g>
  </>);
  if (p.includes("診所")) return (<>
    <rect width="200" height="150" fill="#e8f2f5" />
    <rect y="118" width="200" height="32" fill="#bcd2d9" />
    <rect x="70" y="10" width="60" height="22" rx="6" fill="#ffffff" stroke="#c94f4f" strokeWidth="1.6" />
    <text x="100" y="26" textAnchor="middle" fontSize="13" fontWeight="700" fill="#c94f4f">診所</text>
    <path d="M28 52 h10 v10 h10 v10 H38 v10 H28 V72 H18 V62 h10z" fill="#c94f4f" />
    <g><rect x="140" y="88" width="52" height="14" rx="5" fill="#a9cbd9" />
    <rect x="144" y="78" width="20" height="12" rx="4" fill="#fdf6ec" />
    <path d="M146 102 v14 M186 102 v14" stroke="#8a8f96" strokeWidth="4" strokeLinecap="round" /></g>
  </>);
  if (p.includes("公司")) return (<>
    <rect width="200" height="150" fill="#e6ecf5" />
    <rect y="118" width="200" height="32" fill="#b8c4d4" />
    <rect x="54" y="10" width="92" height="22" rx="6" fill="#2c3e5a" />
    <text x="100" y="26" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#fff8ec">IT 公司</text>
    {[12, 146].map((x) => (<g key={x}>
      <rect x={x} y="92" width="42" height="6" rx="2" fill="#8a5a3c" />
      <rect x={x + 6} y="64" width="30" height="22" rx="3" fill="#4a4a55" />
      <rect x={x + 9} y="67" width="24" height="16" fill="#aee3f5" />
      <path d={`M${x + 13} 72 l6 3 -6 3 M${x + 22} 78 h7`} stroke="#41603b" strokeWidth="2" fill="none" strokeLinecap="round" />
    </g>))}
  </>);
  if (p) return (<>
    <rect width="200" height="150" fill="#cfe4f2" /><circle cx="172" cy="26" r="13" fill="#ffe9a8" />
    <rect x="8" y="44" width="34" height="72" fill="#e8b4a0" /><rect x="150" y="36" width="40" height="80" fill="#a8c3d9" />
    {[56,72,88].map((y) => <g key={y}><rect x="15" y={y} width="8" height="9" fill="#fdf6ec" /><rect x="27" y={y} width="8" height="9" fill="#fdf6ec" /><rect x="159" y={y-6} width="9" height="10" fill="#fdf6ec" /><rect x="173" y={y-6} width="9" height="10" fill="#fdf6ec" /></g>)}
    <rect y="116" width="200" height="34" fill="#b8c4ae" />
  </>);
  return null;
}

/** One drawn photo. Pure SVG so it works everywhere the album is shown.
    Check-in photos show the couple posing in front of that place's scenery. */
export function PhotoArt({ photo, className }: { photo: Photo; className?: string }) {
  const k = photo.kind;
  const checkin = !!photo.place;
  return (
    <svg viewBox="0 0 200 150" role="img" aria-label={photo.label} className={className} preserveAspectRatio="xMidYMid slice">
      {checkin || k === "beach" || k === "sunset" ? (
        <>
          <Scenery place={photo.place} kind={k} />
          <CouplePose x={photo.place?.includes("燈塔") ? 122 : 96} y={126} scale={0.92} />
          {photo.place && (
            <g>
              <rect x="6" y="6" width={Math.min(96, 26 + photo.place.length * 13)} height="22" rx="11" fill="#fff8ec" opacity="0.94" />
              <text x="14" y="21" fontSize="11.5" fontWeight="700" fill="#8a4a3a">📍{photo.place}</text>
            </g>
          )}
        </>
      ) : k === "garden" ? (
        <>
          <rect width="200" height="150" fill="#dff0d8" />
          <circle cx="34" cy="28" r="15" fill="#ffe9a8" />
          <rect y="112" width="200" height="38" fill="#8fbf7f" />
          {[24, 176].map((x, i) => (
            <g key={x}>
              <path d={`M${x} 118 V84`} stroke="#4f7d4f" strokeWidth="4" strokeLinecap="round" />
              <circle cx={x} cy="76" r="11" fill={["#e58aa5", "#f2c14e"][i]} />
              <circle cx={x} cy="76" r="4" fill="#fff3d6" />
            </g>
          ))}
          <CouplePose x={100} y={128} scale={0.9} />
        </>
      ) : k === "food" ? (
        <>
          <rect width="200" height="150" fill="#f7e3c8" />
          <ellipse cx="100" cy="104" rx="58" ry="32" fill="#8a4a3a" />
          <ellipse cx="100" cy="98" rx="52" ry="27" fill="#c94f4f" />
          <ellipse cx="82" cy="94" rx="20" ry="11" fill="#e58a5f" />
          <ellipse cx="118" cy="101" rx="18" ry="10" fill="#f2c14e" />
          <path d="M78 70 q6-12 0-22 M104 70 q6-12 0-22 M128 70 q6-12 0-22" stroke="#c9b8a8" strokeWidth="4" fill="none" strokeLinecap="round" />
          <CouplePose x={100} y={62} scale={0.62} />
        </>
      ) : (
        <>
          <rect width="200" height="150" fill={k === "catnap" ? "#e8ddf2" : "#f6ead6"} />
          <rect y="104" width="200" height="46" fill="#d9b98f" />
          {(k === "couple" || k === "home") && (
            <>
              <rect x="34" y="84" width="132" height="38" rx="12" fill="#9db98f" />
              <rect x="26" y="68" width="148" height="32" rx="12" fill="#b3c9a4" />
              <CouplePose x={94} y={104} scale={0.78} />
            </>
          )}
          {(k === "libie" || k === "catnap" || k === "couple" || k === "home") && (
            <g transform={k === "libie" ? "translate(100 84) scale(1.5)" : k === "catnap" ? "translate(100 102) scale(1.25)" : "translate(160 112) scale(0.62)"}>
              <ellipse cx="0" cy="14" rx="30" ry="17" fill="#e8c39a" />
              <circle cx="-24" cy="0" r="17" fill="#f0d0a8" />
              <path d="M-38-12 l-3-13 12 7z M-12-14 l3-13 9 10z" fill="#e8c39a" />
              <path d="M26 10 q24-4 20-26" stroke="#d9a86f" strokeWidth="8" fill="none" strokeLinecap="round" />
              {k === "catnap" ? (
                <path d="M-34 0 q5 4 10 0 M-18 0 q5 4 10 0" stroke="#6e4a2b" strokeWidth="2.4" fill="none" strokeLinecap="round" />
              ) : (
                <>
                  <circle cx="-30" cy="-2" r="3" fill="#4a7d4f" />
                  <circle cx="-15" cy="-2" r="3" fill="#4a7d4f" />
                </>
              )}
              <path d="M-25 5 l3 3 3-3" stroke="#c97b8a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              <path d="M-44 4 h-12 M-44 9 l-11 4 M-4 4 h12 M-4 9 l11 4" stroke="#cbb59a" strokeWidth="1.8" strokeLinecap="round" />
            </g>
          )}
          {k === "home" && (
            <>
              <rect x="18" y="20" width="52" height="42" rx="4" fill="#bfe0ea" />
              <circle cx="56" cy="32" r="8" fill="#ffe9a8" />
              <rect x="140" y="24" width="36" height="28" rx="3" fill="#e58aa5" />
            </>
          )}
        </>
      )}
    </svg>
  );
}
