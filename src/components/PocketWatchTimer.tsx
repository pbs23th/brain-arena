import React from "react";

interface Props {
  remainingSec: number;
  totalSec: number;
  urgent?: boolean;
  label?: string;
  countUp?: boolean;
  size?: number;
}

export const PocketWatchTimer: React.FC<Props> = ({
  remainingSec,
  totalSec,
  urgent = false,
  label,
  countUp = false,
  size = 104,
}) => {
  const clampedSec = Math.max(0, Math.ceil(remainingSec));
  const mins = Math.floor(clampedSec / 60);
  const secs = clampedSec % 60;
  const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const ratio = countUp
    ? 1
    : totalSec > 0
      ? Math.max(0, Math.min(1, remainingSec / totalSec))
      : 0;

  const isLow = !countUp && (urgent || clampedSec <= 10);
  const r = 38;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div
      className="pocket-watch"
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      <b className="watch-digits" data-low={isLow}>{formatted}</b>
      <div
        className={`watch-face${isLow ? " watch-urgent" : ""}`}
        style={{
          position: "relative",
          width: size,
          height: Math.round(size * 1.15),
          filter: "drop-shadow(0 8px 14px rgba(0, 0, 0, 0.58))",
        }}
      >
        <svg
          width={size}
          height={Math.round(size * 1.15)}
          viewBox="0 0 110 126"
          style={{ display: "block" }}
        >
          <defs>
            <linearGradient id="pwBrassOuter" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fbe39f" />
              <stop offset="45%" stopColor="#ce9736" />
              <stop offset="100%" stopColor="#6e4811" />
            </linearGradient>
            <linearGradient id="pwBrassInner" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#8d5e19" />
              <stop offset="55%" stopColor="#e8bf66" />
              <stop offset="100%" stopColor="#fff2c2" />
            </linearGradient>
            <radialGradient id="pwDial" cx="42%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#fffdf6" />
              <stop offset="72%" stopColor="#efe2c4" />
              <stop offset="100%" stopColor="#d4be93" />
            </radialGradient>
          </defs>

          {/* Top Pocket Watch Bow Ring */}
          <circle
            cx={55}
            cy={13}
            r={9}
            fill="none"
            stroke="url(#pwBrassOuter)"
            strokeWidth={4}
          />
          {/* Winding Crown & Stem */}
          <rect
            x={49}
            y={18}
            width={12}
            height={11}
            rx={2.5}
            fill="url(#pwBrassOuter)"
            stroke="#422809"
            strokeWidth={1.6}
          />
          <rect
            x={46}
            y={15}
            width={18}
            height={6}
            rx={2.5}
            fill="url(#pwBrassInner)"
            stroke="#422809"
            strokeWidth={1.4}
          />

          {/* Outer Brass Bezel */}
          <circle
            cx={55}
            cy={72}
            r={49}
            fill="url(#pwBrassOuter)"
            stroke="#3a2208"
            strokeWidth={2.4}
          />
          <circle
            cx={55}
            cy={72}
            r={43.5}
            fill="url(#pwBrassInner)"
            stroke="#59360c"
            strokeWidth={1.2}
          />

          {/* Cream Enamel Watch Dial */}
          <circle
            cx={55}
            cy={72}
            r={40.5}
            fill="url(#pwDial)"
            stroke="#73532a"
            strokeWidth={1.2}
          />

          {/* 12 Subtle Clock Tick Marks */}
          {Array.from({ length: 12 }).map((_, i) => {
            const angle = (i * 30 - 90) * (Math.PI / 180);
            const major = i % 3 === 0;
            const r1 = major ? 31.5 : 34;
            const r2 = 38;
            return (
              <line
                key={i}
                x1={55 + Math.cos(angle) * r1}
                y1={72 + Math.sin(angle) * r1}
                x2={55 + Math.cos(angle) * r2}
                y2={72 + Math.sin(angle) * r2}
                stroke={major ? "#4b3016" : "#8b6d48"}
                strokeWidth={major ? 2.2 : 1.2}
                strokeLinecap="round"
              />
            );
          })}

          {/* Track Ring */}
          <circle
            cx={55}
            cy={72}
            r={r}
            fill="none"
            stroke="rgba(120, 88, 48, 0.22)"
            strokeWidth={4.5}
          />

          {/* Animated Countdown Progress Arc */}
          <circle
            cx={55}
            cy={72}
            r={r}
            fill="none"
            stroke={isLow ? "#dc2626" : "#c58720"}
            strokeWidth={4.8}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 55 72)"
            style={{ transition: "stroke-dashoffset 0.18s linear, stroke 0.2s ease" }}
          />

          {/* Digital Mechanical Aperture Window */}
          <rect
            x={25}
            y={59}
            width={60}
            height={26}
            rx={5}
            fill={isLow ? "#3a0d11" : "#22160e"}
            stroke={isLow ? "#cf4a35" : "#8d6232"}
            strokeWidth={1.8}
          />
          <text
            x={55}
            y={77.5}
            textAnchor="middle"
            fill={isLow ? "#fca5a5" : "#fde8b3"}
            fontFamily="var(--font-mono)"
            fontSize={16.5}
            fontWeight={900}
            letterSpacing={0.5}
          >
            {formatted}
          </text>
        </svg>
      </div>

      {label && (
        <span
          style={{
            padding: "2px 9px",
            borderRadius: 4,
            fontSize: 11,
            fontWeight: 900,
            letterSpacing: 0.4,
            background: isLow ? "#8f161b" : "rgba(35, 22, 14, 0.85)",
            color: isLow ? "#ffe4e6" : "#f6d584",
            border: `1.5px solid ${isLow ? "#e07a63" : "#8c6234"}`,
            boxShadow: "0 3px 8px rgba(0, 0, 0, 0.4)",
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
};
