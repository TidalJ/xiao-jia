/* ------------------------------------------------------------------ */
/* Couple life milestones & achievements progress section rendered     */
/* inside the status sheet to reward long-term home progression.       */
/* ------------------------------------------------------------------ */

import { Section } from "../HomeUI";
import { readJournal } from "./lifeJournal";

interface Props {
  money: number;
  ownedHouses: number;
  hasCar: boolean;
  planted: number;
  souvenirs: number;
}

interface Badge {
  title: string;
  detail: string;
  done: boolean;
}

export function MilestonesSection({ money, ownedHouses, hasCar, planted, souvenirs }: Props) {
  const photos = readJournal().length;
  const badges: Badge[] = [
    { title: "小金庫起步", detail: `存款 $${Math.round(money)} / $1,000`, done: money >= 1000 },
    { title: "置業夢想家", detail: `名下房產 ${ownedHouses}/1`, done: ownedHouses >= 1 },
    { title: "有車一族", detail: hasCar ? "已擁有專屬座駕" : "去車行挑一輛車", done: hasCar },
    { title: "田園農場主", detail: `後花園種植 ${planted}/3 畦`, done: planted >= 3 },
    { title: "旅行收藏家", detail: `紀念品 ${souvenirs}/3 件`, done: souvenirs >= 3 },
    { title: "生活記錄家", detail: `拍立得手賬 ${photos}/3 張`, done: photos >= 3 },
  ];
  const unlocked = badges.filter((b) => b.done).length;

  return (
    <Section title={`小家成就 · ${unlocked}/${badges.length}`}>
      <div className="grid grid-cols-2 gap-1.5">
        {badges.map((b) => (
          <div
            key={b.title}
            className={`rounded-2xl px-3 py-2 text-[12px] ${
              b.done ? "bg-[#eef5ec] text-ink" : "bg-[#f7f4ec] text-dim"
            }`}
          >
            <div className="font-bold">{`${b.done ? "★ " : "○ "}${b.title}`}</div>
            <div className="mt-0.5 text-[11px]">{b.detail}</div>
          </div>
        ))}
      </div>
    </Section>
  );
}
