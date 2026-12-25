import { tr } from "../i18n";
import { assetUrl } from "../platform/env";
import React, { useRef } from "react";
import "./PortraitPicker.css";

export interface PortraitProps {
  portrait: number;
  onPortrait: (index: number) => void;
}

const names = ["금발 청년", "단발 여성", "안경 신사", "모자 쓴 신사"];

export function PortraitPicker({ portrait, onPortrait }: PortraitProps) {
  const panel = useRef<HTMLDialogElement>(null);
  return <>
    <button className="portrait-choice" type="button" aria-haspopup="dialog"
      onClick={() => panel.current?.showModal()} aria-label={tr`초상화 변경, 현재 ${names[portrait]}`}>
      <img src={assetUrl(`lobby-art/portrait-${portrait}.png`)} alt="" />
      <span>{tr`초상화 변경`}</span>
    </button>
    <dialog className="portrait-album" ref={panel} aria-label={tr`초상화 선택`}>
      <h2>{tr`초상화 선택`}</h2>
      <div>{names.map(tr<string>).map((name, index) =>
        <button key={name} type="button" aria-pressed={index === portrait}
          onClick={() => { onPortrait(index); panel.current?.close(); }}>
          <img src={assetUrl(`lobby-art/portrait-${index}.png`)} alt={name} />
          <span>{index === portrait ? tr`✓ 선택 중` : tr`선택`}</span>
        </button>
      )}</div>
      <button type="button" onClick={() => panel.current?.close()}>{tr`닫기`}</button>
    </dialog>
  </>;
}
