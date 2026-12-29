/* 地產商房源: houses around Adelaide the couple can view and buy.
   Prices are in the game's wallet scale (wages are a few hundred a day),
   so a house is weeks of saving, not a lifetime. */
export type ListingType = "公寓單位" | "別墅" | "平層";
export const LISTING_TYPES: readonly ListingType[] = ["公寓單位", "別墅", "平層"];
export interface Listing {
  id: string;
  name: string;
  /** Which development （樓盤） it belongs to. */
  development: string;
  /** 公寓單位 / 別墅 / 平層. */
  type: ListingType;
  /** Suburb / where it is. */
  place: string;
  /** 戶型, e.g. "3房2廳2衛". */
  layout: string;
  /** Floor area, m². */
  area: number;
  price: number;
  /** Decoration style of the show home for this listing, e.g. "海濱度假風". */
  style: string;
  /** House colour for the card preview and the model on the table. */
  color: string;
  roof: string;
  features: string;
}

export const LISTINGS: Listing[] = [
  {
    id: "glenelg-cottage", name: "海邊小屋", development: "海風苑", type: "平層", place: "Glenelg 海邊", layout: "2房1廳1衛", area: 86,
    style: "海濱度假風", price: 5900, color: "#f2e3c8", roof: "#b34f38", features: "走路到海灘，陽台看日落，libie 有小院子曬太陽",
  },
  {
    id: "norwood-terrace", name: "諾伍德排屋", development: "諾伍德花園", type: "平層", place: "Norwood", layout: "3房2廳2衛", area: 128,
    style: "法式浪漫風", price: 8900, color: "#e8c39a", roof: "#5a4632", features: "近咖啡街和超市，廚房大，適合週末做大餐",
  },
  {
    id: "mawson-lakes-house", name: "湖畔家庭屋", development: "湖畔莊園", type: "別墅", place: "Mawson Lakes", layout: "4房2廳2衛·2層", area: 176,
    style: "輕奢風", price: 12900, color: "#dfe9f2", roof: "#2c4a6e", features: "湖邊散步道，雙車庫，客房給爸媽來住",
  },
  {
    id: "stirling-hills", name: "山區木屋", development: "山林小築", type: "別墅", place: "Stirling 山區", layout: "3房1廳1衛·2層", area: 112,
    style: "溫暖原木風", price: 9900, color: "#c9a06a", roof: "#41603b", features: "花園和大樹，冬天壁爐，空氣清新安靜",
  },
  {
    id: "cbd-apartment", name: "市中心公寓", development: "中央公寓大廈", type: "公寓單位", place: "Adelaide CBD", layout: "2房1廳1衛", area: 74,
    style: "現代簡約風", price: 6900, color: "#e5ede0", roof: "#61805a", features: "樓下電車站，上班近，頂樓花園看夜景",
  },
  {
    id: "henley-villa", name: "亨利海濱別墅", development: "海濱名邸", type: "別墅", place: "Henley Beach", layout: "4房3廳3衛·2層", area: 230,
    style: "海景輕奢風", price: 19800, color: "#fdf3e6", roof: "#8a2432", features: "落地窗看海，大露台，泳池，夢想之家",
  },
];

LISTINGS.push(
  {
    id: "torrens-apartment", name: "河岸公寓", development: "河岸名居", type: "公寓單位",
    place: "Torrens 河邊", layout: "3房2廳2衛", area: 104,
    style: "北歐風", price: 7900, color: "#dfe9f2", roof: "#5b7fa6", features: "河景陽台，樓下步道騎車，健身房泳池",
  },
  {
    id: "unley-flat", name: "花園平層", development: "安利花園", type: "平層",
    place: "Unley", layout: "3房2廳1衛", area: 118,
    style: "美式田園風", price: 9400, color: "#e5ede0", roof: "#61805a", features: "一層過不用爬樓梯，前後花園，libie 曬太陽",
  },
  {
    id: "mawson-studio", name: "青年公寓", development: "湖畔公寓大廈", type: "公寓單位",
    place: "Mawson Lakes", layout: "1房1廳1衛", area: 52,
    style: "日式原木風", price: 4900, color: "#f2c9d4", roof: "#c9859b", features: "小而溫馨，近火車站，適合先上車",
  },
);

export const listingById = (id: string): Listing | undefined => LISTINGS.find((x) => x.id === id);

/** Bedrooms in the layout, e.g. "2房1廳1衛" -> 2. The show home is
    arranged to match: that many real bedrooms, the rest study/dressing/gym. */
export const bedroomsOf = (l: Listing): number => {
  const m = l.layout.match(/(\d+)房/);
  return Math.min(4, Math.max(1, m ? Number(m[1]) : 2));
};
export const bathsOf = (l: Listing): number => {
  const m = l.layout.match(/(\d+)衛/);
  return Math.min(3, Math.max(1, m ? Number(m[1]) : 1));
};

/* The listing being viewed right now; the 3D show home reads this and
   rearranges its rooms to the real layout (bedroom count, type). */
let selected: Listing = LISTINGS[0]!;
export const getSelectedListing = (): Listing => selected;
export const setSelectedListing = (id: string): void => {
  const l = listingById(id);
  if (l) selected = l;
};

/** Storeys: villas are real two-storey houses with stairs; flats and
    apartments are single level. */
export const floorsOf = (l: Listing): number => (l.type === "別墅" ? 2 : 1);
