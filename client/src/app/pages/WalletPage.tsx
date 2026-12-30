/* ------------------------------------------------------------------ */
/* Wallet sheet page component extracted from App.tsx.                 */
/* Displays balance, total income/expense summary, and full ledger.    */
/* ------------------------------------------------------------------ */

import { moneyText, signedMoneyText, type LedgerEntry } from "../../wallet";

interface Props {
  money: number;
  residenceName: string;
  entries: readonly LedgerEntry[];
}

export function WalletPage({ money, residenceName, entries }: Props) {
  const income = entries.filter((e) => e.amount > 0).reduce((a, e) => a + e.amount, 0);
  const expense = entries.filter((e) => e.amount < 0).reduce((a, e) => a - e.amount, 0);

  return (
    <>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-tile px-2 py-2.5">
          <span className="block text-[12px] text-dim">餘額</span>
          <span className="block text-base font-bold">{moneyText(money)}</span>
        </div>
        <div className="rounded-2xl bg-tile px-2 py-2.5">
          <span className="block text-[12px] text-dim">總收入</span>
          <span className="block text-base font-bold text-sage-deep">{signedMoneyText(income)}</span>
        </div>
        <div className="rounded-2xl bg-tile px-2 py-2.5">
          <span className="block text-[12px] text-dim">總支出</span>
          <span className="block text-base font-bold text-coral">{signedMoneyText(-expense)}</span>
        </div>
      </div>
      <p className="mb-2 text-sm text-dim">
        {`現在住所：${residenceName}。工資、中醫院收入、小紅書廣告、買衣服首飾、超市、旅遊、買房，每筆都在這裡。`}
      </p>
      {entries.length === 0 ? (
        <p className="rounded-2xl bg-tile px-3 py-3 text-sm text-dim">
          還沒有明細：領工資、買東西、去旅遊之後，每筆收入支出都會記在這裡。
        </p>
      ) : (
        <div className="grid gap-1.5">
          {entries.map((e) => (
            <div key={e.id} className="flex items-baseline gap-2 rounded-[14px] bg-tile px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{e.label}</span>
                <span className="block text-[12px] text-dim">{`${e.when} · ${e.place} · ${e.who}`}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className={`block text-[14px] font-bold tabular-nums ${e.amount >= 0 ? "text-sage-deep" : "text-coral"}`}>
                  {signedMoneyText(e.amount)}
                </span>
                <span className="block text-[12px] text-dim tabular-nums">{`餘額 ${moneyText(e.balance)}`}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
