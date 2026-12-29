/* The couple's shared wallet ledger: every income and expense, kept so
   they can open the wallet and see each entry — date, item, place,
   amount, who earned/spent it, and the balance after it. */
export interface LedgerEntry {
  id: string;
  /** Epoch ms when it happened. */
  at: number;
  /** Adelaide date + time label, e.g. "12/29 01:45". */
  when: string;
  /** What it was, e.g. "小團工資", "酒紅色晚裝", "買房：海邊小屋". */
  label: string;
  /** Where, e.g. "IT公司", "衣服店", "地產商". */
  place: string;
  /** Who earned/spent it: "小團" / "小鼠" / "小團小鼠". */
  who: string;
  /** Signed amount: + income, − expense. */
  amount: number;
  /** Wallet balance right after this entry. */
  balance: number;
}

export const moneyText = (n: number): string =>
  `$${Math.abs(n).toLocaleString("en-AU", { maximumFractionDigits: 1 })}`;
export const signedMoneyText = (n: number): string =>
  `${n >= 0 ? "+" : "−"}${moneyText(n)}`;
