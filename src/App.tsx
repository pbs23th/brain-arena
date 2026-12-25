import { storage } from "./platform/storage";
import { tr, useI18n } from "./i18n";
import React, { useEffect, useRef, useState } from "react";
import { soundEngine } from "./audio/soundEngine";
import { AdminPage } from "./components/AdminPage";
import { AudioControlDock } from "./components/AudioControlDock";
import { HomeTitle } from "./components/HomeTitle";
import { MultiArena } from "./components/MultiArena";
import { MultiplayerMenu } from "./components/MultiplayerMenu";
import { RoomLobby } from "./components/RoomLobby";
import { SingleplayerMenu, type SoloLaunchConfig } from "./components/SingleplayerMenu";
import { SoloArena } from "./components/SoloArena";
import { SoloDuelArena } from "./components/SoloDuelArena";
import { TabletopBackdrop } from "./components/TabletopProps";
import { VoiceControlDock } from "./components/VoiceControlDock";
import { useRoomSocket } from "./hooks/useRoomSocket";
import { useVoiceChat } from "./hooks/useVoiceChat";
import { assetUrl, HAS_PORTAL_SDK, IS_POKI, IS_PORTAL } from "./platform/env";
import {
  invitedRoom, onInvitation, playAdBreak, reportLeftRoom, reportRoom, usePortalUsername, wantsInstantRoom,
} from "./platform/portal";
import { isGeneratedName, randomName } from "../shared/generatedName";
import { AdCurtain } from "./components/AdCurtain";

type PageView = "home" | "multi_menu" | "solo_menu" | "solo_play";

function getOrCreatePlayerId(): string {
  const key = "brain_arena_player_id";
  const fresh = `p_${crypto.randomUUID().slice(0, 12)}`;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) return saved;
    sessionStorage.setItem(key, fresh);
  } catch {
    // Private windows can refuse storage: the player is new after a reload
  }
  return fresh;
}

function getInitialRoomFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return (invitedRoom() || (params.get("room") ?? "")).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export default function App() {
  const isAdminRoute = !IS_PORTAL && window.location.pathname.replace(/\/+$/, "") === "/admin";
  if (isAdminRoute) {
    return <AdminPage />;
  }
  return <GameApp />;
}

/** A new player on a portal starts in this short, easy match instead of the menu */
const QUICK_MATCH: SoloLaunchConfig = {
  mode: "ai_duel", difficulty: "easy", totalRounds: 5, roundTimeSec: 60, selectedType: "all", quickStart: true,
};
const PLAYED_KEY = "brain_arena_played";

/** Saved as is, so that the default name follows the language */
const DEFAULT_NAME = "뇌섹도전자";

function GameApp() {
  useI18n(); // redraws the whole game when the language changes
  const [playerId] = useState(getOrCreatePlayerId);
  const [savedName, setPlayerName] = useState(() => {
    const saved = storage.getItem("brain_arena_name");
    if (IS_POKI) return saved && isGeneratedName(saved) ? saved : randomName();
    return saved || DEFAULT_NAME;
  });
  const rerollName = IS_POKI ? () => setPlayerName(randomName()) : undefined;
  const portalName = usePortalUsername();
  const playerName = portalName ?? (savedName === DEFAULT_NAME ? tr(DEFAULT_NAME) : savedName);
  const [initialRoomCode, setInitialRoomCode] = useState(getInitialRoomFromUrl);
  /** An invitation, or "play with friends" on CrazyGames, skips the multiplayer menu */
  const [autoEnter, setAutoEnter] = useState<"join" | "create" | null>(() =>
    invitedRoom() ? "join" : wantsInstantRoom() ? "create" : null
  );
  const [firstVisit] = useState(() => HAS_PORTAL_SDK && !initialRoomCode && !autoEnter && !storage.getItem(PLAYED_KEY));
  const [page, setPage] = useState<PageView>(() =>
    initialRoomCode || autoEnter ? "multi_menu" : firstVisit ? "solo_play" : "home"
  );
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [soloConfig, setSoloConfig] = useState<SoloLaunchConfig | null>(() => (firstVisit ? QUICK_MATCH : null));

  useEffect(() => {
    if (HAS_PORTAL_SDK) storage.setItem(PLAYED_KEY, "1");
  }, []);

  useEffect(() => {
    storage.setItem("brain_arena_name", savedName);
  }, [savedName]);

  const [portrait, setPortrait] = useState(() => {
    const saved = Number(storage.getItem("brain_arena_portrait"));
    return Number.isInteger(saved) && saved >= 0 && saved < 4 ? saved : 0;
  });
  useEffect(() => { storage.setItem("brain_arena_portrait", String(portrait)); }, [portrait]);
  const room = useRoomSocket(activeRoomCode, playerId, playerName, portrait);
  const isolateSpectators = Boolean(
    room.snapshot?.phase === "playing" &&
      room.snapshot?.duel &&
      room.snapshot.duel.winnerIndex === null &&
      room.snapshot.settings.broadcastSpectator
  );
  const voice = useVoiceChat({
    roomCode: activeRoomCode,
    playerId,
    connected: room.connected,
    players: room.snapshot?.players ?? [],
    isolateSpectators,
    voiceJoin: room.voiceJoin,
    voiceLeave: room.voiceLeave,
    voiceSetMuted: room.voiceSetMuted,
    sendVoiceSignal: room.sendVoiceSignal,
    subscribeVoiceSignal: room.subscribeVoiceSignal,
  });

  const startSolo = async (config: SoloLaunchConfig) => {
    await playAdBreak("play");
    setSoloConfig(config);
    setPage("solo_play");
  };

  const handleEnterRoom = (code: string) => {
    const clean = code.toUpperCase();
    soundEngine.playSfx("join");
    setSoloConfig(null);
    setActiveRoomCode(clean);
    const url = new URL(window.location.href);
    url.searchParams.set("room", clean);
    window.history.replaceState({}, "", url.toString());
  };

  const handleLeaveRoom = () => {
    soundEngine.playSfx("paper");
    voice.leaveVoice();
    room.leaveRoom();
    setActiveRoomCode(null);
    setPage("multi_menu");
    const url = new URL(window.location.href);
    url.searchParams.delete("room");
    window.history.replaceState({}, "", url.toString());
  };

  // Another invitation accepted while the game is open
  const acceptInvitationRef = useRef<(code: string) => void>(() => {});
  acceptInvitationRef.current = (code) => {
    if (code === activeRoomCode) return;
    if (activeRoomCode) handleLeaveRoom();
    setSoloConfig(null);
    setInitialRoomCode(code);
    setAutoEnter("join");
    setPage("multi_menu");
  };
  useEffect(() => onInvitation((code) => acceptInvitationRef.current(code)), []);

  // Friends on CrazyGames see the room, and can join while it waits in the lobby with a free seat
  const roomPhase = room.snapshot?.phase;
  const seatsTaken = room.snapshot?.players.filter((p) => p.connected).length ?? 0;
  const roomJoinable = roomPhase === "lobby" && seatsTaken < (room.snapshot?.settings.matchFormat === "duel" ? 2 : 8);
  useEffect(() => {
    if (!activeRoomCode || !roomPhase) return;
    // The SDK rejects updates that come faster than every 250 ms
    const id = window.setTimeout(() => reportRoom(activeRoomCode, roomJoinable), 300);
    return () => window.clearTimeout(id);
  }, [activeRoomCode, roomPhase !== undefined, roomJoinable]);
  useEffect(() => {
    if (activeRoomCode) return reportLeftRoom;
  }, [activeRoomCode]);

  // Ad break when a match is over: before the results or on the way back to the lobby, as the portal prefers.
  // After a 1:1 duel the winning board stays in view, so there the ad always waits for the lobby.
  const wasDuel = Boolean(room.snapshot?.duel);
  const lastRoom = useRef({ phase: roomPhase, duel: wasDuel });
  useEffect(() => {
    const before = lastRoom.current;
    lastRoom.current = { phase: roomPhase, duel: wasDuel };
    const matchOver = roomPhase === "finished" && before.phase === "reveal" && !wasDuel;
    if (matchOver) void playAdBreak("online_results");
    if (roomPhase === "lobby" && before.phase === "finished") void playAdBreak(before.duel ? "duel_lobby" : "online_lobby");
  }, [roomPhase, wasDuel]);

  // Sync voice chat BGM ducking
  useEffect(() => {
    soundEngine.setVoiceDucking(voice.joined);
  }, [voice.joined]);

  // Lightweight live presence heartbeat for /admin dashboard
  const presenceScreen = activeRoomCode
    ? room.snapshot?.phase && room.snapshot.phase !== "lobby"
      ? "room_playing"
      : "room_lobby"
    : page;

  useEffect(() => {
    if (IS_PORTAL) return; // Do not send portal players' names to our admin dashboard
    const sendHeartbeat = () => {
      void fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: playerId,
          name: playerName.trim() || tr`방문자`,
          screen: presenceScreen,
          roomCode: activeRoomCode,
          soloMode: page === "solo_play" ? (soloConfig?.mode ?? null) : null,
        }),
        keepalive: true,
      }).catch(() => {});
    };

    sendHeartbeat();
    const id = window.setInterval(sendHeartbeat, 25_000);
    return () => window.clearInterval(id);
  }, [playerId, playerName, presenceScreen, activeRoomCode, page, soloConfig?.mode]);

  useEffect(() => {
    if (IS_PORTAL) return;
    const onLeavePage = () => {
      try {
        navigator.sendBeacon(
          "/api/presence/leave",
          JSON.stringify({ sessionId: playerId })
        );
      } catch {
        // ignore
      }
    };
    window.addEventListener("pagehide", onLeavePage);
    return () => window.removeEventListener("pagehide", onLeavePage);
  }, [playerId]);

  // Global subtle tactile click SFX for buttons & interactive SVG puzzle elements
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (target.closest("[data-no-sfx='true']")) return;
      if (target.closest("button:not(:disabled), select:not(:disabled), [role='button']")) {
        soundEngine.playSfx("click");
      }
    };
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const isArenaScreen =
    Boolean(activeRoomCode && room.snapshot && room.snapshot.phase !== "lobby") ||
    Boolean(!activeRoomCode && page === "solo_play" && soloConfig);

  // Sync baseline BGM mode (MultiArena / SoloArena can escalate to "urgent" during final 10s)
  useEffect(() => {
    if (activeRoomCode && room.snapshot) {
      if (room.snapshot.phase === "playing") {
        soundEngine.setBgmMode("arena");
      } else {
        soundEngine.setBgmMode("lobby");
      }
    } else if (!activeRoomCode && page === "solo_play" && soloConfig) {
      soundEngine.setBgmMode(soloConfig.mode === "ai_duel" ? "arena" : "lobby");
    } else {
      soundEngine.setBgmMode("lobby");
    }
  }, [activeRoomCode, room.snapshot?.phase, page, soloConfig]);

  const localMic = IS_PORTAL ? undefined : {
    on: voice.joined && !voice.listenOnly && !voice.muted,
    disabled: !room.connected || voice.joining || voice.listenOnly,
    label: voice.listenOnly ? tr`듣기 전용` : voice.joining ? tr`마이크 연결 중` : voice.joined && !voice.muted ? tr`내 마이크 끄기` : tr`내 마이크 켜기`,
    toggle: () => { if (voice.joined) voice.toggleMute(); else void voice.joinVoice(); },
  };

  const showSvgBackdrop = Boolean(activeRoomCode && !room.snapshot);

  return (
    <div className="tabletop-scene">
      {showSvgBackdrop && <TabletopBackdrop variant={isArenaScreen ? "arena" : "desk"} />}

      <div className="steam-stage">
        {activeRoomCode ? (
          !room.snapshot ? (
            <div className="register-screen" style={{ display: "grid", placeItems: "center" }}>
              <div
                className="parchment-sheet"
                style={{
                  width: "min(520px, 92%)", backgroundImage: `url("${assetUrl("menu-art/vellum.jpg")}")`,
                  padding: "40px 32px",
                  textAlign: "center",
                }}
              >
                <div className="brass-plaque mono" style={{ marginBottom: 18, fontSize: 18 }}>
                  ROOM: {activeRoomCode}
                </div>
                <div style={{ fontSize: 20, fontWeight: 900, marginBottom: 10 }}>
                  {tr`테이블에 입장하는 중...`}
                </div>
                <div style={{ color: "var(--muted)", fontSize: 14.5, marginBottom: 24 }}>
                  {room.error || tr`실시간 스튜디오 서버에 접속하고 있습니다.`}
                </div>
                <button type="button" className="btn btn-ghost" onClick={handleLeaveRoom}>
                  {tr`취소하고 돌아가기`}
                </button>
              </div>
            </div>
          ) : room.snapshot.phase === "lobby" ? (
            <RoomLobby
              snapshot={room.snapshot}
              playerId={playerId}
              connected={room.connected}
              roomError={room.error}
              speakingIds={voice.speakingIds}
              localMic={localMic}
              onUpdateSettings={(patch) => {
                soundEngine.playSfx("switch");
                room.updateSettings(patch);
              }}
              onSetTeam={(team, targetId) => {
                soundEngine.playSfx("click");
                room.setTeam(team, targetId);
              }}
              onBalanceTeams={() => {
                soundEngine.playSfx("switch");
                room.balanceTeams();
              }}
              onStartGame={() => {
                soundEngine.playSfx("stamp");
                room.startGame();
              }}
              onTransferHost={room.transferHost}
              onKickPlayer={room.kickPlayer}
              onSetDuelists={room.setDuelists}
              onSendChat={room.sendChat}
              onLeave={handleLeaveRoom}
            />
          ) : (
            <MultiArena
              snapshot={room.snapshot}
              playerId={playerId}
              connected={room.connected}
              clockOffsetMs={room.clockOffsetMs}
              feedback={room.feedback}
              clearFeedback={room.clearFeedback}
              speakingIds={voice.speakingIds}
              localMic={localMic}
              onBuzz={room.buzz}
              onSubmitAnswer={room.submitAnswer}
              onDuelAction={room.sendDuelAction}
              onRequestHint={room.requestHint}
              onToggleRevealPause={room.toggleRevealPause}
              onNextChallenger={room.nextChallenger}
              onStartFinaleDuel={room.startFinaleDuel}
              onNextRound={room.nextRound}
              onStartGame={() => {
                soundEngine.playSfx("stamp");
                room.startGame();
              }}
              onReturnLobby={room.returnLobby}
              onSendChat={room.sendChat}
              onLeave={handleLeaveRoom}
            />
          )
        ) : page === "solo_play" && soloConfig ? (
          soloConfig.mode === "solo_duel" ? (
            <SoloDuelArena
              gameType={soloConfig.duelGame ?? "black_white"}
              portrait={portrait}
              playerName={playerName.trim() || tr(DEFAULT_NAME)}
              onExit={() => {
                setSoloConfig(null);
                setPage("solo_menu");
              }}
            />
          ) : (
            <SoloArena
              mode={soloConfig.mode} portrait={portrait}
              playerName={playerName.trim() || tr(DEFAULT_NAME)}
              initialDifficulty={soloConfig.difficulty}
              initialRounds={soloConfig.totalRounds}
              roundTimeSec={soloConfig.roundTimeSec}
              initialType={soloConfig.selectedType}
              quickStart={soloConfig.quickStart}
              onExit={() => {
                setSoloConfig(null);
                setPage(soloConfig.quickStart ? "home" : "solo_menu");
              }}
            />
          )
        ) : page === "multi_menu" ? (
          <MultiplayerMenu
            key={`${initialRoomCode}:${autoEnter}`}
            autoEnter={autoEnter}
            onAutoEntered={() => setAutoEnter(null)}
            nameLocked={portalName !== null || IS_POKI}
            onRerollName={rerollName}
            playerId={playerId}
            playerName={playerName}
            setPlayerName={setPlayerName}
            portrait={portrait} onPortrait={setPortrait}
            initialRoomCode={initialRoomCode}
            onEnterRoom={handleEnterRoom}
            onBack={() => {
              setAutoEnter(null);
              setPage("home");
            }}
          />
        ) : page === "solo_menu" ? (
          <SingleplayerMenu
            playerId={playerId}
            playerName={playerName.trim() || tr(DEFAULT_NAME)}
            onStartSolo={startSolo}
            onBack={() => setPage("home")}
          />
        ) : (
          <HomeTitle
            nameLocked={portalName !== null || IS_POKI}
            onRerollName={rerollName}
            onQuickPlay={IS_PORTAL ? () => startSolo(QUICK_MATCH) : undefined}
            playerId={playerId}
            playerName={playerName}
            setPlayerName={setPlayerName}
            portrait={portrait} onPortrait={setPortrait}
            onSelectMulti={() => setPage("multi_menu")}
            onSelectSolo={() => setPage("solo_menu")}
          />
        )}
      </div>

      {!IS_PORTAL && activeRoomCode && room.snapshot && (
        <VoiceControlDock
          players={room.snapshot.players}
          playerId={playerId}
          connected={room.connected}
          voice={voice}
        />
      )}

      <AudioControlDock voiceActive={voice.joined} />
      <AdCurtain />
    </div>
  );
}
