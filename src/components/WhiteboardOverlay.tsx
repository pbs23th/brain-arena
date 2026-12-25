import { IS_PORTAL } from "../platform/env";
import { tr } from "../i18n";
import React, { useEffect, useRef, useState } from "react";
import { Eraser, PenTool, Trash2 } from "lucide-react";

interface Props {
  active: boolean;
  resetKey: string;
}

const PEN_COLORS = ["#ecc34f", "#7fb3c8", "#eba390", "#8dbb74", "#ffffff"];

export const WhiteboardOverlay: React.FC<Props> = ({ active, resetKey }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [color, setColor] = useState(PEN_COLORS[0]);
  const [eraser, setEraser] = useState(false);

  // Resize canvas cleanly & clear on new puzzle
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    let previousScale = 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scale = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(rect.width * scale));
      const height = Math.max(1, Math.round(rect.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      if (canvas.width !== width || canvas.height !== height || scale !== previousScale) {
        const copy = document.createElement("canvas");
        copy.width = canvas.width;
        copy.height = canvas.height;
        copy.getContext("2d")?.drawImage(canvas, 0, 0);
        canvas.width = width;
        canvas.height = height;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.drawImage(copy, 0, 0, copy.width / previousScale, copy.height / previousScale);
        previousScale = scale;
      }
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    };

    resize();
    const obs = new ResizeObserver(resize);
    obs.observe(canvas);
    return () => obs.disconnect();
  }, []);

  // Clear when puzzle changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, [resetKey]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active || !drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.globalCompositeOperation = eraser ? "destination-out" : "source-over";
    ctx.strokeStyle = color;
    ctx.lineWidth = eraser ? 20 : 3.2;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearBoard = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: active ? "auto" : "none",
          cursor: active ? (eraser ? "cell" : "crosshair") : "default",
          touchAction: active ? "none" : "auto",
          zIndex: 15,
          display: "block",
        }}
      />
      {active && (
        <>
        <div
          role="status"
          style={{
            position: "absolute",
            top: 10,
            left: 12,
            zIndex: 20,
            padding: "5px 11px",
            borderRadius: 999,
            background: "rgba(120, 53, 15, 0.92)",
            border: "1px solid #ecc34f",
            color: "#fef3c7",
            fontSize: 12,
            fontWeight: 800,
            pointerEvents: "none",
            boxShadow: "0 6px 16px rgba(0,0,0,0.45)",
          }}
        >
          {IS_PORTAL ? tr`✏️ 메모 모드 활성 (문제 클릭 차단) — [W]로 해제` : tr`✏️ 메모 모드 활성 (문제 클릭 차단) — [W] 또는 [Esc]로 해제`}
        </div>
        <div
          style={{
            position: "absolute",
            top: 10,
            right: 12,
            zIndex: 20,
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 10px",
            borderRadius: 999,
            background: "rgba(35, 36, 30, 0.92)",
            border: "1px solid rgba(236, 195, 79, 0.45)",
            boxShadow: "0 8px 20px rgba(0,0,0,0.45)",
          }}
        >
          <PenTool size={14} color="#ecc34f" />
          {PEN_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setEraser(false);
                setColor(c);
              }}
              aria-label={tr`펜 색상 ${c}`}
              style={{
                width: 18,
                height: 18,
                borderRadius: "50%",
                background: c,
                border: !eraser && color === c ? "2px solid #fff" : "1px solid rgba(255,255,255,0.25)",
                cursor: "pointer",
                transform: !eraser && color === c ? "scale(1.18)" : "scale(1)",
              }}
            />
          ))}
          <button
            type="button"
            onClick={() => setEraser((v) => !v)}
            className="btn btn-ghost"
            style={{
              padding: "4px 8px",
              fontSize: 12,
              borderColor: eraser ? "#7fb3c8" : undefined,
              color: eraser ? "#7fb3c8" : undefined,
            }}
            title={tr`지우개`}
          >
            <Eraser size={14} />
          </button>
          <button
            type="button"
            onClick={clearBoard}
            className="btn btn-ghost"
            style={{ padding: "4px 8px", fontSize: 12 }}
            title={tr`칠판 전체 지우기`}
            aria-label={tr`칠판 전체 지우기`}
          >
            <Trash2 size={14} />
          </button>
        </div>
        </>
      )}
    </>
  );
};
