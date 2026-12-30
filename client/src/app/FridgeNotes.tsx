/* ------------------------------------------------------------------ */
/* Couple's fridge sticky notes: leave warm pastel notes on the fridge */
/* door with quick presets or custom text, plus one-tap heart likes.   */
/* ------------------------------------------------------------------ */

import { useState } from "react";
import { Section } from "../HomeUI";

export interface FridgeNote {
  id: string;
  author: string;
  text: string;
  color: string;
  likes: number;
  at: number;
}

const KEY = "xiao-jia-fridge-notes-v1";
const COLORS = ["#fff5cc", "#fde2e4", "#e2f0d9", "#dff0fa"];
const PRESETS = ["今晚想吃番茄炒蛋～", "記得早點睡覺哦", "今天也超想你", "回家一起擼 libie"];

function loadNotes(): FridgeNote[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as FridgeNote[]) : [];
  } catch {
    return [];
  }
}

function saveNotes(list: FridgeNote[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // Ignore storage quota errors.
  }
}

interface Props {
  author: string;
  onPost?: (text: string) => void;
}

export function FridgeNotes({ author, onPost }: Props) {
  const [notes, setNotes] = useState<FridgeNote[]>(loadNotes);
  const [draft, setDraft] = useState("");

  const add = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const next: FridgeNote = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      author,
      text: clean,
      color: COLORS[notes.length % COLORS.length]!,
      likes: 0,
      at: Date.now(),
    };
    const updated = [next, ...notes].slice(0, 20);
    setNotes(updated);
    saveNotes(updated);
    setDraft("");
    onPost?.(clean);
  };

  const like = (id: string) => {
    const updated = notes.map((n) => (n.id === id ? { ...n, likes: n.likes + 1 } : n));
    setNotes(updated);
    saveNotes(updated);
  };

  return (
    <Section title="冰箱便利貼">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button key={p} type="button" onClick={() => add(p)} className="min-h-9 rounded-full bg-tile px-3 text-[12px] font-semibold">
            {`+ ${p}`}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`以${author}的名義貼一張便利貼…`}
          className="min-h-11 flex-1 rounded-full bg-[#f7f4ec] px-3.5 text-[13px] outline-none"
        />
        <button type="button" onClick={() => add(draft)} className="min-h-11 rounded-full bg-[#5e8f68] px-4 text-[13px] font-bold text-white">
          貼上
        </button>
      </div>
      {notes.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {notes.slice(0, 6).map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => like(n.id)}
              style={{ backgroundColor: n.color }}
              className="rounded-2xl p-2.5 text-left shadow-xs transition active:scale-95"
            >
              <p className="text-[13px] font-semibold text-ink">{n.text}</p>
              <div className="mt-1 flex items-center justify-between text-[11px] text-dim">
                <span>{n.author}</span>
                <span>{n.likes > 0 ? `♥ ${n.likes}` : "點讚"}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </Section>
  );
}
