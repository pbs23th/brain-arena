import React from "react";
import "./HomeTitle.css";

interface Props {
  playerId: string;
  playerName: string;
  setPlayerName: (name: string) => void;
  onSelectMulti: () => void;
  onSelectSolo: () => void;
}

export const HomeTitle: React.FC<Props> = ({
  playerName,
  setPlayerName,
  onSelectMulti,
  onSelectSolo,
}) => (
  <main className="title-screen" aria-label="Brain Arena">
    <div className="title-folio">
      <button className="title-key title-key-multi" type="button" onClick={onSelectMulti} aria-label="멀티플레이" />
      <button className="title-key title-key-solo" type="button" onClick={onSelectSolo} aria-label="싱글플레이" />
      <label className="title-signature">
        <input
          aria-label="닉네임"
          value={playerName}
          onChange={event => setPlayerName(event.target.value)}
          maxLength={16}
          placeholder="닉네임 입력"
          autoComplete="nickname"
          spellCheck={false}
        />
      </label>
    </div>
  </main>
);
