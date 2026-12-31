/* ------------------------------------------------------------------ */
/* HomeUI barrel re-exporting modular UI primitives from ./ui/*.      */
/* ------------------------------------------------------------------ */

export {
  Badge, Icon, MainButton, Pick, Picks, Segments, SettingRow, Tabs, cx,
  type AnyIcon,
} from "./ui/Controls";

export {
  BottomBar, HOME_UPDATED, HOME_VERSION, MOOD_LABEL, MoodFace, NoticeLine, TopBar, VersionBadge,
  type MoodId, type NowDoing, type WhoId,
} from "./ui/Chrome";

export {
  Beside, ChoiceBubble, Grid, ListRow, Meter, MeterRow, Progress, ScreenCanvas, Section, Sheet, Tile,
  type ScreenPoint,
} from "./ui/Sheet";

export { APP_LABEL, type PhoneApp } from "./ui/phoneTypes";
export { PhonePage } from "./ui/PhonePage";
