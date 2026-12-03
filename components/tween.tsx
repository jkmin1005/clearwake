"use client";

import { useEffect, useRef, useState } from "react";

export function useTweenedNumber(value: number, ms = 860) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const startValue = from.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduce ? 0 : ms;
    const started = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - started) / duration);
      const eased = 1 - (1 - t) ** 3;
      setShown(startValue + (value - startValue) * eased);
      if (t < 1) frame = window.requestAnimationFrame(step);
      else from.current = value;
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [value, ms]);

  return shown;
}
