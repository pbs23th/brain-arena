import React from "react";
import { tr } from "../i18n";
import {
  AlarmClock, Ban, BookOpen, Bot, Calendar, Check, Clapperboard, Crown, Dices, Eye, Flag, Flame, Globe,
  Handshake, Headphones, Keyboard, Lightbulb, Link, Lock, MessageCircle, Music, PartyPopper, Pause, Puzzle,
  Scale, Settings, Shield, Siren, Swords, Target, Timer, TriangleAlert, Trophy, Tv, User, X, Zap, Bell,
  type LucideIcon,
} from "lucide-react";

/** Game messages carry emoji markers; the UI draws them as line icons so they match the other icons. */
const ICONS: Record<string, LucideIcon> = {
  "⏰": AlarmClock, "🚫": Ban, "🔔": Bell, "📖": BookOpen, "🤖": Bot, "📅": Calendar, "✅": Check, "🎬": Clapperboard,
  "👑": Crown, "🎲": Dices, "👀": Eye, "🏁": Flag, "🏳": Flag, "🚀": Flag, "🔥": Flame, "🌐": Globe, "🤝": Handshake,
  "🎧": Headphones, "⌨": Keyboard, "💡": Lightbulb, "🔗": Link, "🔒": Lock, "💬": MessageCircle, "🎵": Music,
  "🎉": PartyPopper, "⏸": Pause, "🧩": Puzzle, "⚖": Scale, "⚙": Settings, "🔴": Shield, "🔵": Shield, "🚨": Siren,
  "⚔": Swords, "🎯": Target, "⏱": Timer, "💦": Timer, "⚠": TriangleAlert, "💥": TriangleAlert, "🏆": Trophy,
  "📺": Tv, "👤": User, "❌": X, "⚡": Zap,
};
const MARKER = new RegExp(`(${Object.keys(ICONS).join("|")})\\uFE0F?\\s*`, "u");

export const GameIcon: React.FC<{ e: string }> = ({ e }) => {
  const Icon = ICONS[e.replace("\uFE0F", "")];
  return Icon ? <Icon className="game-icon" aria-hidden="true" /> : null;
};

/** Text from the game, translated, with its emoji markers drawn as icons */
export function withIcons(text: string | null | undefined): React.ReactNode {
  if (!text) return text;
  // split() with one capture group alternates text and marker
  return tr(text).split(MARKER).map((part, i) => (i % 2 ? <GameIcon key={i} e={part} /> : part));
}

/** Text without markers, for tooltips and other plain-text places */
export function withoutIcons(text: string): string {
  return tr(text).split(MARKER).filter((_, i) => i % 2 === 0).join("");
}
