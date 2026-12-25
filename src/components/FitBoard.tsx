import { useLayoutEffect, useRef, type ReactNode } from "react";

const MIN_ZOOM = 0.4;
/** Text inside the board never renders below this many screen pixels */
const MIN_TEXT = 11;

interface Props {
  children: ReactNode;
  /** A new value (next puzzle, next game) allows the board to grow again */
  resetKey: string;
  maxZoom?: number;
}

/** Scales the board, and puts its parts side by side when that is larger, so all of it shows without scrolling. */
export function FitBoard({ children, resetKey, maxZoom = 1.25 }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const board = ref.current;
    const surface = board?.parentElement;
    const stage = surface?.parentElement;
    if (!board || !surface || !stage) return;

    let shown = { size: "", flow: "column", zoom: maxZoom };

    const apply = (flow: string, zoom: number) => {
      board.dataset.flow = flow;
      board.style.zoom = String(zoom);
      board.style.setProperty("--min-text", `${(MIN_TEXT / zoom).toFixed(2)}px`);
    };
    const fits = (flow: string, zoom: number, height: number) => {
      apply(flow, zoom);
      return board.getBoundingClientRect().height <= height - 1 && board.scrollWidth <= board.clientWidth + 1;
    };
    const largest = (flow: string, height: number, limit: number) => {
      if (fits(flow, limit, height)) return limit;
      if (!fits(flow, MIN_ZOOM, height)) return 0;
      let low = MIN_ZOOM;
      let high = limit;
      while (high - low > 0.01) {
        const mid = (low + high) / 2;
        if (fits(flow, mid, height)) low = mid;
        else high = mid;
      }
      return low;
    };

    const fit = () => {
      const style = getComputedStyle(surface);
      const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      if (height <= 0 || !stage.clientWidth) return;
      // A scrollbar would take width, wrap the board and so keep itself on screen
      stage.style.overflow = "hidden";
      const size = `${stage.clientWidth}x${stage.clientHeight}`;
      // Within one puzzle the board only shrinks, so it does not jump while the player works on it
      const limit = size === shown.size ? shown.zoom : maxZoom;
      if (size === shown.size && fits(shown.flow, limit, height)) return;
      const column = largest("column", height, limit);
      const row = column < limit ? largest("row", height, limit) : 0;
      shown = row > column * 1.1
        ? { size, flow: "row", zoom: row }
        : { size, flow: "column", zoom: Math.max(column, MIN_ZOOM) };
      if (!fits(shown.flow, shown.zoom, height)) stage.style.overflow = "auto";
    };

    fit();
    const resized = new ResizeObserver(fit);
    resized.observe(stage);
    resized.observe(board);
    const changed = new MutationObserver(fit);
    changed.observe(board, { childList: true, subtree: true, characterData: true });
    return () => {
      resized.disconnect();
      changed.disconnect();
    };
  }, [resetKey, maxZoom]);

  return <div ref={ref} className="match-puzzle-content">{children}</div>;
}
