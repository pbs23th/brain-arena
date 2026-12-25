import { tr } from "../i18n";
import React from "react";
import { AudioLines, Mic, MicOff } from "lucide-react";
import "./PortraitMic.css";

export interface LocalMic {
  on: boolean;
  disabled: boolean;
  label: string;
  toggle: () => void;
}

export function PortraitMic({ local, speaking }: { local?: LocalMic; speaking: boolean }) {
  if (local) {
    const Icon = local.on ? (speaking ? AudioLines : Mic) : MicOff;
    return (
      <button type="button" className="portrait-mic" data-speaking={local.on && speaking}
        aria-label={local.label} title={local.label} aria-pressed={local.on}
        disabled={local.disabled} onClick={local.toggle}>
        <Icon size={17} aria-hidden="true" />
      </button>
    );
  }
  return speaking ? (
    <span className="portrait-mic" data-speaking="true" role="img" aria-label={tr`말하는 중`} title={tr`말하는 중`}>
      <AudioLines size={17} aria-hidden="true" />
    </span>
  ) : null;
}
