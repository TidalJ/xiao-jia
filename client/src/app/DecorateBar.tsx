export interface DecorateBarProps {
  selectedLabel: string | null;
  onRotate: () => void;
  onReset: () => void;
  onDone: () => void;
}

export function DecorateBar({ selectedLabel, onRotate, onReset, onDone }: DecorateBarProps) {
  return (
    <div
      role="region"
      aria-label="3D 自由裝修控制欄"
      className="pointer-events-auto absolute inset-x-3 bottom-24 z-30 mx-auto flex max-w-[440px] flex-wrap items-center justify-between gap-2 rounded-[22px] bg-[#fffdf8]/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md"
    >
      <div className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold text-sage-deep">
          {selectedLabel ? `已選中：${selectedLabel}` : "3D 自由裝修模式"}
        </span>
        <span className="block text-[12px] text-dim">
          {selectedLabel ? "點房間任意地板即可擺放，自動保存" : "點選茶几、圓沙發、落地燈或盆栽開始擺放"}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        {selectedLabel && (
          <button
            type="button"
            aria-label="旋轉 45 度"
            onClick={onRotate}
            className="min-h-11 rounded-full bg-sage-soft px-3 text-[13px] font-semibold text-sage-deep"
          >
            旋轉 45°
          </button>
        )}
        <button
          type="button"
          aria-label="恢復默認擺放"
          onClick={onReset}
          className="min-h-11 rounded-full bg-tile px-3 text-[13px] font-semibold text-ink"
        >
          還原
        </button>
        <button
          type="button"
          aria-label="完成裝修"
          onClick={onDone}
          className="min-h-11 rounded-full bg-sage px-3.5 text-[13px] font-bold text-white"
        >
          完成
        </button>
      </div>
    </div>
  );
}
