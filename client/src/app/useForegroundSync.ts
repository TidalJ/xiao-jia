/* ------------------------------------------------------------------ */
/* Foreground-aware sync cadence for the couple's shared home:         */
/* refreshes immediately on tab return, polls faster while active,     */
/* and pauses polling when the page is hidden to save battery.         */
/* ------------------------------------------------------------------ */

import { useEffect, useState } from "react";

export function useForegroundSync(onWake: () => void, inspect: boolean): number | false {
  const [visible, setVisible] = useState(
    () => typeof document === "undefined" || !document.hidden,
  );

  useEffect(() => {
    if (inspect || typeof document === "undefined") return;
    const handleVisibility = () => {
      const nowVisible = !document.hidden;
      setVisible(nowVisible);
      if (nowVisible) onWake();
    };
    const handleFocus = () => onWake();
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [onWake, inspect]);

  if (inspect || !visible) return false;
  return 15_000;
}
