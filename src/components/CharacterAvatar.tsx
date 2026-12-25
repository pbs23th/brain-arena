import React from "react";

export type CharacterMood = "idle" | "buzzing" | "solved" | "wrong" | "offline";

interface Props {
  seedKey: string;
  accentColor: string;
  mood?: CharacterMood;
  size?: number;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Expressive 2D SVG studio character with 8 distinct archetypes & live facial expressions.
 */
export const CharacterAvatar: React.FC<Props> = ({
  seedKey,
  accentColor,
  mood = "idle",
  size = 66,
}) => {
  const variant = hashSeed(seedKey) % 8;
  const skinTones = ["#fde6cc", "#f8d4b4", "#f3c6a5", "#fbe2c8"];
  const skin = variant === 3 ? "#d8ccb0" : skinTones[variant % skinTones.length];
  const hairColors = ["#1e293b", "#7c2d12", "#312e81", "#334155", "#4c1d95", "#831843", "#1d1912", "#9a3412"];
  const hair = hairColors[variant];

  const renderEyes = () => {
    if (mood === "offline") {
      return (
        <>
          <path d="M 30 46 Q 34 49 38 46" stroke="#1e293b" strokeWidth={2.5} fill="none" strokeLinecap="round" />
          <path d="M 52 46 Q 56 49 60 46" stroke="#1e293b" strokeWidth={2.5} fill="none" strokeLinecap="round" />
          <text x={68} y={24} fill="#b5a98c" fontSize={12} fontWeight={900}>zZ</text>
        </>
      );
    }
    if (mood === "solved") {
      return (
        <>
          <path d="M 29 46 Q 34 39 39 46" stroke="#1d1912" strokeWidth={2.8} fill="none" strokeLinecap="round" />
          <path d="M 51 46 Q 56 39 61 46" stroke="#1d1912" strokeWidth={2.8} fill="none" strokeLinecap="round" />
          {/* Rosy cheeks */}
          <ellipse cx={27} cy={52} rx={4.5} ry={2.5} fill="#eba390" opacity={0.6} />
          <ellipse cx={63} cy={52} rx={4.5} ry={2.5} fill="#eba390" opacity={0.6} />
        </>
      );
    }
    if (mood === "wrong") {
      return (
        <>
          <path d="M 30 42 L 38 50 M 38 42 L 30 50" stroke="#e11d48" strokeWidth={2.6} strokeLinecap="round" />
          <path d="M 52 42 L 60 50 M 60 42 L 52 50" stroke="#e11d48" strokeWidth={2.6} strokeLinecap="round" />
          {/* Sweat drop */}
          <path d="M 67 34 Q 71 40 67 43 Q 63 40 67 34 Z" fill="#7fb3c8" />
        </>
      );
    }
    if (mood === "buzzing") {
      return (
        <>
          <circle cx={34} cy={45} r={4.5} fill="#1d1912" />
          <circle cx={56} cy={45} r={4.5} fill="#1d1912" />
          <circle cx={35.5} cy={43.5} r={1.8} fill="#ffffff" />
          <circle cx={57.5} cy={43.5} r={1.8} fill="#ffffff" />
          <path d="M 28 38 L 39 41" stroke="#1d1912" strokeWidth={2.3} strokeLinecap="round" />
          <path d="M 62 38 L 51 41" stroke="#1d1912" strokeWidth={2.3} strokeLinecap="round" />
        </>
      );
    }
    // Idle / thinking
    if (variant === 3) {
      // Cyber bot glowing visor eyes
      return (
        <>
          <rect x={25} y={39} width={40} height={13} rx={6} fill="#1d1912" />
          <circle cx={36} cy={45.5} r={3.5} fill={accentColor} />
          <circle cx={54} cy={45.5} r={3.5} fill={accentColor} />
        </>
      );
    }
    return (
      <>
        <circle cx={34} cy={45} r={3.6} fill="#1d1912" />
        <circle cx={56} cy={45} r={3.6} fill="#1d1912" />
        <circle cx={35.2} cy={43.8} r={1.3} fill="#ffffff" />
        <circle cx={57.2} cy={43.8} r={1.3} fill="#ffffff" />
      </>
    );
  };

  const renderMouth = () => {
    if (mood === "solved") {
      return <path d="M 38 55 Q 45 64 52 55 Z" fill="#d8573f" stroke="#1d1912" strokeWidth={1.6} />;
    }
    if (mood === "buzzing") {
      return <ellipse cx={45} cy={57} rx={5.5} ry={6.5} fill="#d8573f" stroke="#1d1912" strokeWidth={1.6} />;
    }
    if (mood === "wrong") {
      return <path d="M 38 59 Q 45 53 52 59" stroke="#1d1912" strokeWidth={2.3} fill="none" strokeLinecap="round" />;
    }
    if (mood === "offline") {
      return <line x1={41} y1={57} x2={49} y2={57} stroke="#475569" strokeWidth={2.2} strokeLinecap="round" />;
    }
    return <path d="M 40 56 Q 45 60 50 56" stroke="#1d1912" strokeWidth={2.2} fill="none" strokeLinecap="round" />;
  };

  const renderHeadgear = () => {
    switch (variant) {
      case 0: // Glasses Genius
        return (
          <>
            <path d="M 20 40 C 20 18, 70 18, 70 40 C 62 28, 30 28, 20 40 Z" fill={hair} />
            <circle cx={34} cy={45} r={8.5} fill="rgba(255,255,255,0.18)" stroke="#1d1912" strokeWidth={2.4} />
            <circle cx={56} cy={45} r={8.5} fill="rgba(255,255,255,0.18)" stroke="#1d1912" strokeWidth={2.4} />
            <line x1={42.5} y1={45} x2={47.5} y2={45} stroke="#1d1912" strokeWidth={2.4} />
          </>
        );
      case 1: // Detective Cap
        return (
          <>
            <path d="M 19 36 C 22 15, 68 15, 71 36 Z" fill="#92400e" stroke="#451a03" strokeWidth={2} />
            <path d="M 14 36 Q 45 30 76 36 Q 45 41 14 36 Z" fill="#b45309" stroke="#451a03" strokeWidth={1.8} />
            <circle cx={45} cy={17} r={3.5} fill="#ecc063" />
          </>
        );
      case 2: // Cat Hoodie
        return (
          <>
            <polygon points="22,34 18,12 36,24" fill={accentColor} stroke="#1d1912" strokeWidth={2} strokeLinejoin="round" />
            <polygon points="68,34 72,12 54,24" fill={accentColor} stroke="#1d1912" strokeWidth={2} strokeLinejoin="round" />
            <polygon points="23,30 21,17 33,25" fill="#f0b8a8" />
            <polygon points="67,30 69,17 57,25" fill="#f0b8a8" />
            <path d="M 20 38 C 20 18, 70 18, 70 38 C 60 28, 30 28, 20 38 Z" fill={accentColor} />
          </>
        );
      case 3: // Cyber Bot Antenna
        return (
          <>
            <line x1={45} y1={22} x2={45} y2={9} stroke="#b5a98c" strokeWidth={3} strokeLinecap="round" />
            <circle cx={45} cy={8} r={4.5} fill={accentColor} />
            <rect x={16} y={40} width={5} height={14} rx={2.5} fill={accentColor} />
            <rect x={69} y={40} width={5} height={14} rx={2.5} fill={accentColor} />
          </>
        );
      case 4: // Puzzle Wizard Hat
        return (
          <>
            <polygon points="45,4 22,33 68,33" fill="#4c1d95" stroke="#b79ac8" strokeWidth={2} strokeLinejoin="round" />
            <ellipse cx={45} cy={33} rx={30} ry={6} fill="#5b21b6" stroke="#b79ac8" strokeWidth={2} />
            <text x={45} y={26} textAnchor="middle" fill="#f3d56b" fontSize={12}>★</text>
          </>
        );
      case 5: // Bunny Gamer Headphones
        return (
          <>
            <ellipse cx={33} cy={14} rx={5.5} ry={13} fill="#fbf4e1" stroke="#b5a98c" strokeWidth={2} />
            <ellipse cx={57} cy={14} rx={5.5} ry={13} fill="#fbf4e1" stroke="#b5a98c" strokeWidth={2} />
            <ellipse cx={33} cy={15} rx={2.5} ry={8} fill="#f0b8a8" />
            <ellipse cx={57} cy={15} rx={2.5} ry={8} fill="#f0b8a8" />
            <path d="M 18 45 C 18 20, 72 20, 72 45" fill="none" stroke={accentColor} strokeWidth={4} />
            <rect x={14} y={39} width={7} height={15} rx={3.5} fill={accentColor} />
            <rect x={69} y={39} width={7} height={15} rx={3.5} fill={accentColor} />
          </>
        );
      case 6: // Royal Crown Brain
        return (
          <>
            <path d="M 21 38 C 21 20, 69 20, 69 38 C 60 29, 30 29, 21 38 Z" fill={hair} />
            <polygon
              points="28,25 32,10 40,20 45,8 50,20 58,10 62,25"
              fill="#ecc063"
              stroke="#b45309"
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
          </>
        );
      default: // Fox Strategist
        return (
          <>
            <polygon points="21,34 14,10 38,24" fill="#ea580c" stroke="#7c2d12" strokeWidth={2} strokeLinejoin="round" />
            <polygon points="69,34 76,10 52,24" fill="#ea580c" stroke="#7c2d12" strokeWidth={2} strokeLinejoin="round" />
            <polygon points="22,29 19,16 33,24" fill="#fef3c7" />
            <polygon points="68,29 71,16 57,24" fill="#fef3c7" />
            <path d="M 21 38 C 23 20, 67 20, 69 38 C 58 29, 32 29, 21 38 Z" fill="#ea580c" />
          </>
        );
    }
  };

  const moodClass =
    mood === "solved"
      ? "char-mood-solved"
      : mood === "buzzing"
        ? "char-mood-buzzing"
        : mood === "wrong"
          ? "char-mood-wrong"
          : mood === "idle"
            ? "char-mood-idle"
            : "";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 90 90"
      className={moodClass}
      style={{
        display: "block",
        overflow: "visible",
        opacity: mood === "offline" ? 0.45 : 1,
        filter:
          mood === "buzzing"
            ? "drop-shadow(0 0 10px rgba(236, 192, 99, 0.75))"
            : mood === "solved"
              ? "drop-shadow(0 0 10px rgba(141, 187, 116, 0.7))"
              : "drop-shadow(0 4px 6px rgba(0,0,0,0.45))",
      }}
    >
      {/* Shoulders / Suit */}
      <path
        d="M 18 88 C 18 68, 72 68, 72 88 Z"
        fill={accentColor}
        stroke="#1d1912"
        strokeWidth={2.2}
      />
      {/* Tie / Collar detail */}
      <polygon points="45,70 40,86 45,88 50,86" fill="#1d1912" opacity={0.35} />

      {/* Raised hands when celebrating or buzzing! */}
      {(mood === "solved" || mood === "buzzing") && (
        <>
          <circle cx={15} cy={63} r={6} fill={skin} stroke="#1d1912" strokeWidth={2} />
          <circle cx={75} cy={63} r={6} fill={skin} stroke="#1d1912" strokeWidth={2} />
        </>
      )}

      {/* Head */}
      <circle cx={45} cy={46} r={24} fill={skin} stroke="#1d1912" strokeWidth={2.2} />

      {/* Eyes & Mouth */}
      {renderEyes()}
      {renderMouth()}

      {/* Headgear & Hair */}
      {renderHeadgear()}
    </svg>
  );
};
