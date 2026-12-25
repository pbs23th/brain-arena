import { useLayoutEffect, useRef } from "react";
import { PlayerName } from "./PlayerName";

/** Narrower letters than this are hard to read; such a name ends in "…" instead */
const MIN_SCALE = 0.75;

/** A player name that narrows its letters when its parent shows it on one line and it does not fit */
export function FitName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const text = ref.current;
    const box = text?.parentElement;
    if (!text || !box) return;
    let active = true;
    const fit = () => {
      if (!active) return;
      text.style.cssText = "";
      box.style.textOverflow = "";
      if (getComputedStyle(box).whiteSpace !== "nowrap" || !text.offsetWidth) return;
      const scale = box.clientWidth / text.offsetWidth;
      if (scale >= 1 || scale < MIN_SCALE) return;
      text.style.cssText = `display:inline-block; transform-origin:0 50%; transform:scaleX(${scale.toFixed(3)})`;
      box.style.textOverflow = "clip";
    };
    const resized = new ResizeObserver(fit);
    resized.observe(box);
    void document.fonts.ready.then(fit);
    return () => {
      active = false;
      resized.disconnect();
    };
  }, [name]);

  return <span ref={ref}><PlayerName name={name} /></span>;
}
