import { tr } from "../i18n";
import React from "react";

interface Props {
  seconds: number;
  onChange: (seconds: number) => void;
  unlimited?: boolean;
  disabled?: boolean;
}

export function SolveTimeSelect({ seconds, onChange, unlimited, disabled }: Props) {
  const choices = [...new Set([30, 45, 60, 90, 120, seconds])].filter(n => n > 0).sort((a,b) => a-b);
  return (
    <label className="solve-time-select">
      {tr`문제당 풀이 시간`}
      <select value={seconds} disabled={disabled} onChange={e => onChange(Number(e.target.value))}>
        {unlimited && <option value={0}>{tr`무제한`}</option>}
        {choices.map(n => <option key={n} value={n}>{tr`${n}초`}</option>)}
      </select>
    </label>
  );
}
