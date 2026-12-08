import React from "react";

export type BackdropVariant = "desk" | "arena";

/** Decorative brass binder clip SVG placed on top of Polaroids & Clipboard */
export const BrassClipSvg: React.FC<{ width?: number }> = ({ width = 34 }) => (
  <svg width={width} height={Math.round(width * 0.92)} viewBox="0 0 40 36" style={{ display: "block" }}>
    <path
      d="M 13 14 C 10 4, 17 2, 20 8 C 23 2, 30 4, 27 14"
      fill="none"
      stroke="#d4a03c"
      strokeWidth={2.8}
      strokeLinecap="round"
    />
    <polygon
      points="6,13 34,13 37,32 3,32"
      fill="url(#clipBrass)"
      stroke="#2b1708"
      strokeWidth={2.2}
      strokeLinejoin="round"
    />
    <line x1={8} y1={27} x2={32} y2={27} stroke="#634014" strokeWidth={1.6} />
    <defs>
      <linearGradient id="clipBrass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f8df9c" />
        <stop offset="55%" stopColor="#c48e31" />
        <stop offset="100%" stopColor="#7a5114" />
      </linearGradient>
    </defs>
  </svg>
);

/** Heavy brass side clamp for the wooden drafting clipboard (like Concept A in-game!) */
export const BrassSideClampSvg: React.FC = () => (
  <svg
    className="desk-prop-desktop"
    width={48}
    height={118}
    viewBox="0 0 48 118"
    style={{
      position: "absolute",
      left: -20,
      top: "50%",
      transform: "translateY(-50%)",
      zIndex: 5,
      pointerEvents: "none",
      filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.5))",
    }}
  >
    <defs>
      <linearGradient id="sideClampGold" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#8a5e19" />
        <stop offset="40%" stopColor="#f5d584" />
        <stop offset="75%" stopColor="#c99233" />
        <stop offset="100%" stopColor="#6b4510" />
      </linearGradient>
    </defs>
    {/* Thumb handle loop */}
    <path
      d="M 22 46 C 4 42, 4 76, 22 72"
      fill="url(#sideClampGold)"
      stroke="#2a1707"
      strokeWidth={2.5}
    />
    <circle cx={14} cy={59} r={4.5} fill="#3d2412" stroke="#2a1707" strokeWidth={1.5} />
    {/* Vertical clamp bar */}
    <rect
      x={20}
      y={8}
      width={22}
      height={102}
      rx={6}
      fill="url(#sideClampGold)"
      stroke="#2a1707"
      strokeWidth={2.6}
    />
    <line x1={26} y1={16} x2={26} y2={102} stroke="#fff3c4" strokeWidth={1.6} opacity={0.55} />
    <circle cx={31} cy={22} r={3.2} fill="#633e10" stroke="#2a1707" strokeWidth={1.2} />
    <circle cx={31} cy={96} r={3.2} fill="#633e10" stroke="#2a1707" strokeWidth={1.2} />
  </svg>
);

/**
 * Full-bleed illustrated Steam game environment backdrop!
 * - variant="desk": Top-down walnut detective study desk with vintage books, brass desk lamp,
 *   coffee cup, sharpened pencil, fountain pens, stitched leather journal (Concept A Lobby).
 * - variant="arena": Two-zone studio perspective with wainscoted dark study wall behind the
 *   table horizon rail, standing brass desk lamp on the left, scattered blueprint papers & matchsticks
 *   (Concept A In-Game).
 */
export const TabletopBackdrop: React.FC<{ variant: BackdropVariant }> = ({ variant }) => {
  if (variant === "arena") {
    return (
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 0,
          overflow: "hidden",
        }}
      >
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 1920 1080"
          preserveAspectRatio="xMidYMid slice"
          style={{ display: "block" }}
        >
          <defs>
            {/* Dark Study Wall behind contestants */}
            <linearGradient id="arenaWall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1b1009" />
              <stop offset="65%" stopColor="#2c1a0f" />
              <stop offset="100%" stopColor="#3a2315" />
            </linearGradient>
            {/* Rich Walnut Tabletop */}
            <linearGradient id="arenaDesk" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4f311e" />
              <stop offset="35%" stopColor="#422717" />
              <stop offset="100%" stopColor="#29170d" />
            </linearGradient>
            {/* Left Desk Lamp Warm Light Pool */}
            <radialGradient id="arenaLampBeam" cx="15%" cy="32%" r="55%">
              <stop offset="0%" stopColor="#ffe79e" stopOpacity="0.48" />
              <stop offset="38%" stopColor="#f5be5b" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#f5be5b" stopOpacity="0" />
            </radialGradient>
            {/* Subtle overhead center warm studio fill */}
            <radialGradient id="arenaTopGlow" cx="52%" cy="14%" r="52%">
              <stop offset="0%" stopColor="#ffd78c" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
            {/* Brass metallic gradient */}
            <linearGradient id="arenaBrass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fae09e" />
              <stop offset="48%" stopColor="#c89131" />
              <stop offset="100%" stopColor="#63400f" />
            </linearGradient>
            {/* Horizontal Wood Grain Pattern */}
            <pattern id="woodGrainArena" width="480" height="80" patternUnits="userSpaceOnUse">
              <path d="M 0 12 Q 120 8 240 14 T 480 12" fill="none" stroke="#1e1008" strokeWidth="2.2" opacity="0.34" />
              <path d="M 0 28 Q 160 33 320 26 T 480 28" fill="none" stroke="#855734" strokeWidth="1.4" opacity="0.22" />
              <path d="M 0 46 Q 110 42 260 49 T 480 46" fill="none" stroke="#1b0e07" strokeWidth="2" opacity="0.28" />
              <path d="M 0 66 Q 180 61 360 68 T 480 66" fill="none" stroke="#7c4f2e" strokeWidth="1.2" opacity="0.2" />
            </pattern>
          </defs>

          {/* 1. Dark Wainscoted Study Wall (Top 176px) */}
          <rect x={0} y={0} width={1920} height={178} fill="url(#arenaWall)" />
          {/* Subtle architectural wall panels */}
          {[120, 440, 760, 1080, 1400, 1720].map((x) => (
            <rect
              key={x}
              x={x}
              y={14}
              width={270}
              height={146}
              rx={4}
              fill="rgba(14, 7, 3, 0.24)"
              stroke="rgba(128, 86, 48, 0.16)"
              strokeWidth={2}
            />
          ))}

          {/* 2. Walnut Table Surface (Below Horizon) */}
          <rect x={0} y={178} width={1920} height={902} fill="url(#arenaDesk)" />
          <rect x={0} y={178} width={1920} height={902} fill="url(#woodGrainArena)" />

          {/* Table Plank Seam Lines */}
          <line x1={0} y1={355} x2={1920} y2={355} stroke="#1d0f07" strokeWidth={2.5} opacity={0.42} />
          <line x1={0} y1={560} x2={1920} y2={560} stroke="#1d0f07" strokeWidth={2.5} opacity={0.38} />
          <line x1={0} y1={785} x2={1920} y2={785} stroke="#1d0f07" strokeWidth={2.5} opacity={0.42} />

          {/* Table Edge Horizon Molding Rail */}
          <rect x={0} y={170} width={1920} height={14} fill="#5c3a23" stroke="#1e1008" strokeWidth={3} />
          <line x1={0} y1={174} x2={1920} y2={174} stroke="#9e6d42" strokeWidth={2} opacity={0.45} />

          {/* 3. Scattered Blueprint / Drafting Papers peeking on edges (just like Concept A In-Game) */}
          {/* Bottom-left blueprint sheets */}
          <g transform="translate(-30, 650) rotate(9)">
            <rect x={0} y={0} width={220} height={310} rx={3} fill="#e7d6b5" stroke="#2c190d" strokeWidth={3} />
            <rect x={16} y={24} width={175} height={130} fill="none" stroke="#9b815b" strokeWidth={1.6} />
            <line x1={16} y1={24} x2={191} y2={154} stroke="#9b815b" strokeWidth={1.2} strokeDasharray="6 5" />
            <line x1={26} y1={180} x2={175} y2={180} stroke="#8f7550" strokeWidth={2} />
            <line x1={26} y1={202} x2={150} y2={202} stroke="#8f7550" strokeWidth={2} />
            <line x1={26} y1={224} x2={165} y2={224} stroke="#8f7550" strokeWidth={2} />
          </g>
          <g transform="translate(36, 760) rotate(-6)">
            <rect x={0} y={0} width={210} height={260} rx={3} fill="#f2e4c7" stroke="#2c190d" strokeWidth={3} />
            <circle cx={90} cy={95} r={42} fill="none" stroke="#9e8259" strokeWidth={1.6} />
            <line x1={30} y1={95} x2={150} y2={95} stroke="#9e8259" strokeWidth={1.2} />
            <line x1={90} y1={35} x2={90} y2={155} stroke="#9e8259" strokeWidth={1.2} />
          </g>

          {/* Right-side crooked reference sheet tucked under the notepad */}
          <g transform="translate(1320, 415) rotate(-5)">
            <rect x={0} y={0} width={260} height={380} rx={3} fill="#ebd9b7" stroke="#2b180c" strokeWidth={3} />
            {[45, 72, 99, 126, 153, 180, 207, 234, 261].map((y) => (
              <line key={y} x1={24} y1={y} x2={225} y2={y} stroke="#b69d76" strokeWidth={1.6} />
            ))}
          </g>

          {/* 4. Left Standing Brass Desk Lamp (Concept A In-Game signature prop!) */}
          <g transform="translate(-14, 150)">
            {/* Lamp heavy round base */}
            <ellipse cx={86} cy={272} rx={72} ry={28} fill="#26150a" opacity={0.55} />
            <ellipse cx={84} cy={262} rx={68} ry={26} fill="url(#arenaBrass)" stroke="#291607" strokeWidth={3.2} />
            <ellipse cx={84} cy={252} rx={48} ry={16} fill="#e8bf66" stroke="#422609" strokeWidth={2} />
            {/* Angled brass stem */}
            <path d="M 78 248 L 28 118 L 48 110 L 96 244 Z" fill="url(#arenaBrass)" stroke="#291607" strokeWidth={3} />
            {/* Lamp shade cone */}
            <path
              d="M 48 72 L 154 20 L 245 128 L 105 178 Z"
              fill="url(#arenaBrass)"
              stroke="#291607"
              strokeWidth={3.4}
              strokeLinejoin="round"
            />
            <ellipse
              cx={176}
              cy={152}
              rx={74}
              ry={26}
              transform="rotate(-22 176 152)"
              fill="#fff3bd"
              stroke="#5a380d"
              strokeWidth={3}
            />
          </g>

          {/* Warm Volumetric Lamp Light Pool & Studio Lighting */}
          <rect x={0} y={0} width={1920} height={1080} fill="url(#arenaLampBeam)" />
          <rect x={0} y={0} width={1920} height={1080} fill="url(#arenaTopGlow)" />

          {/* Edge Cinema Vignette */}
          <rect
            x={0}
            y={0}
            width={1920}
            height={1080}
            fill="none"
            stroke="rgba(10, 4, 1, 0.55)"
            strokeWidth={70}
          />
        </svg>
      </div>
    );
  }

  /* variant === "desk" (Title, Menus, Lobby — faithfully inspired by Concept A Lobby!) */
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: 0,
        overflow: "hidden",
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
        style={{ display: "block" }}
      >
        <defs>
          <linearGradient id="deskBase" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f311e" />
            <stop offset="50%" stopColor="#3c2315" />
            <stop offset="100%" stopColor="#26150c" />
          </linearGradient>
          <radialGradient id="deskLampGlow" cx="86%" cy="10%" r="58%">
            <stop offset="0%" stopColor="#ffea9f" stopOpacity="0.62" />
            <stop offset="35%" stopColor="#f2b852" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#f2b852" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="deskSoftLeft" cx="18%" cy="45%" r="48%">
            <stop offset="0%" stopColor="#ffcf80" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="deskBrass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fce4a6" />
            <stop offset="50%" stopColor="#c79030" />
            <stop offset="100%" stopColor="#65410e" />
          </linearGradient>
          <pattern id="woodGrainDesk" width="520" height="84" patternUnits="userSpaceOnUse">
            <path d="M 0 14 Q 140 9 280 16 T 520 14" fill="none" stroke="#1b0d06" strokeWidth="2.4" opacity="0.36" />
            <path d="M 0 34 Q 170 40 340 31 T 520 34" fill="none" stroke="#855633" strokeWidth="1.5" opacity="0.24" />
            <path d="M 0 56 Q 120 51 270 59 T 520 56" fill="none" stroke="#1a0d06" strokeWidth="2.2" opacity="0.32" />
            <path d="M 0 74 Q 200 70 390 77 T 520 74" fill="none" stroke="#7d502e" strokeWidth="1.3" opacity="0.2" />
          </pattern>
        </defs>

        {/* Full-Bleed Walnut Oak Desk Planks */}
        <rect x={0} y={0} width={1920} height={1080} fill="url(#deskBase)" />
        <rect x={0} y={0} width={1920} height={1080} fill="url(#woodGrainDesk)" />
        <line x1={0} y1={270} x2={1920} y2={270} stroke="#1a0c05" strokeWidth={2.5} opacity={0.42} />
        <line x1={0} y1={540} x2={1920} y2={540} stroke="#1a0c05" strokeWidth={2.5} opacity={0.38} />
        <line x1={0} y1={810} x2={1920} y2={810} stroke="#1a0c05" strokeWidth={2.5} opacity={0.42} />

        {/* TOP-LEFT: Vintage Dark Green Cloth Hardcover Book */}
        <g transform="translate(36, -65) rotate(-11)">
          <rect x={0} y={0} width={410} height={240} rx={8} fill="#2d3b2e" stroke="#18100a" strokeWidth={4} />
          <rect x={14} y={214} width={388} height={22} fill="#e6d6b5" stroke="#18100a" strokeWidth={2.5} />
        </g>

        {/* TOP-CENTER: Standing Study Books & Leather-Strapped Journal */}
        <g transform="translate(650, -35)">
          <rect x={0} y={0} width={96} height={140} rx={8} fill="#8a6c44" stroke="#1b0f08" strokeWidth={3.5} transform="rotate(-14 48 70)" />
          <rect x={108} y={-10} width={78} height={135} rx={6} fill="#504944" stroke="#1b0f08" strokeWidth={3.5} transform="rotate(-2 147 60)" />
          <rect x={200} y={-18} width={52} height={126} rx={5} fill="#8f4a32" stroke="#1b0f08" strokeWidth={3.5} transform="rotate(-16 226 45)" />
        </g>
        <g transform="translate(990, -50) rotate(9)">
          <rect x={0} y={0} width={390} height={185} rx={10} fill="#4f543e" stroke="#1b0f08" strokeWidth={4} />
          <rect x={44} y={-14} width={360} height={175} rx={10} fill="#936039" stroke="#1b0f08" strokeWidth={4} />
          <rect x={180} y={-18} width={44} height={182} rx={6} fill="#6f4123" stroke="#1b0f08" strokeWidth={3} />
          <circle cx={202} cy={135} r={7} fill="#e6bd62" stroke="#291607" strokeWidth={2} />
        </g>

        {/* LEFT-MIDDLE: Ceramic Coffee Cup on Saucer */}
        <g transform="translate(-52, 265)">
          <ellipse cx={125} cy={132} rx={124} ry={124} fill="#140904" opacity={0.48} />
          <circle cx={116} cy={118} r={116} fill="#e9dcc2" stroke="#24140a" strokeWidth={4} />
          <circle cx={116} cy={118} r={88} fill="#d7c4a1" stroke="#9e8765" strokeWidth={2.2} />
          {/* Handle */}
          <path d="M 192 98 C 232 98, 232 138, 192 138" fill="none" stroke="#efe4cc" strokeWidth={16} strokeLinecap="round" />
          <path d="M 192 98 C 232 98, 232 138, 192 138" fill="none" stroke="#24140a" strokeWidth={3.5} strokeLinecap="round" />
          {/* Cup */}
          <circle cx={116} cy={118} r={74} fill="#f4ead5" stroke="#24140a" strokeWidth={3.5} />
          <circle cx={116} cy={118} r={59} fill="#5e3418" stroke="#361c0b" strokeWidth={2.5} />
          <path d="M 80 94 Q 116 74 152 96" fill="none" stroke="#8a522a" strokeWidth={7} strokeLinecap="round" opacity={0.65} />
        </g>

        {/* LEFT-BOTTOM: Stitched Leather Detective Casebook */}
        <g transform="translate(-95, 620) rotate(-14)">
          <rect x={0} y={0} width={290} height={420} rx={14} fill="#4f2c1b" stroke="#1b0d06" strokeWidth={4.5} />
          <rect x={16} y={18} width={258} height={384} rx={8} fill="none" stroke="#8a593b" strokeWidth={2} strokeDasharray="8 6" />
          <rect x={190} y={175} width={115} height={54} rx={8} fill="#6b3d26" stroke="#1b0d06" strokeWidth={3.5} />
          <circle cx={274} cy={202} r={8} fill="#e8bf66" stroke="#2b1707" strokeWidth={2} />
        </g>

        {/* LEFT-CENTER: Yellow Sharpened Pencil + Black & Gold Fountain Pen */}
        <g transform="translate(245, 445) rotate(2)">
          <rect x={4} y={40} width={16} height={320} rx={2} fill="#d99d3b" stroke="#211208" strokeWidth={3} />
          <polygon points="4,40 20,40 12,0" fill="#e7c697" stroke="#211208" strokeWidth={3} strokeLinejoin="round" />
          <polygon points="9,16 15,16 12,0" fill="#231812" />
          <rect x={4} y={358} width={16} height={18} fill="#c0b7a8" stroke="#211208" strokeWidth={2.5} />
          <rect x={4} y={376} width={16} height={24} rx={4} fill="#c97a72" stroke="#211208" strokeWidth={2.5} />
        </g>
        <g transform="translate(345, 570) rotate(-9)">
          <polygon points="10,42 26,42 18,0" fill="#e8bf66" stroke="#211208" strokeWidth={2.5} />
          <rect x={8} y={42} width={20} height={330} rx={9} fill="#25201d" stroke="#120c08" strokeWidth={3} />
          <rect x={8} y={135} width={20} height={12} fill="#e8bf66" stroke="#211208" strokeWidth={2} />
        </g>

        {/* BOTTOM-RIGHT: Diagonal Fountain Pen next to Notepad */}
        <g transform="translate(1865, 735) rotate(26)">
          <polygon points="10,38 24,38 17,0" fill="#e8bf66" stroke="#211208" strokeWidth={2.5} />
          <rect x={8} y={38} width={18} height={300} rx={8} fill="#26201c" stroke="#120c08" strokeWidth={3} />
          <rect x={8} y={120} width={18} height={11} fill="#e8bf66" stroke="#211208" strokeWidth={2} />
        </g>

        {/* TOP-RIGHT: Dramatic Glowing Brass Desk Lamp */}
        <g transform="translate(1490, -40)">
          <circle cx={195} cy={235} r={115} fill="url(#deskBrass)" stroke="#241307" strokeWidth={4} />
          <circle cx={195} cy={235} r={80} fill="#b88127" stroke="#422608" strokeWidth={2.5} />
          <path
            d="M 10 25 L 180 185 L 285 95 L 145 -35 Z"
            fill="url(#deskBrass)"
            stroke="#241307"
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <ellipse cx={135} cy={135} rx={72} ry={22} transform="rotate(42 135 135)" fill="#fff5c4" stroke="#5a380c" strokeWidth={3} />
        </g>

        {/* Warm Volumetric Golden Desk Lamp Light */}
        <rect x={0} y={0} width={1920} height={1080} fill="url(#deskLampGlow)" />
        <rect x={0} y={0} width={1920} height={1080} fill="url(#deskSoftLeft)" />

        {/* Subtle Edge Cinema Vignette */}
        <rect
          x={0}
          y={0}
          width={1920}
          height={1080}
          fill="none"
          stroke="rgba(10, 4, 1, 0.55)"
          strokeWidth={64}
        />
      </svg>
    </div>
  );
};
