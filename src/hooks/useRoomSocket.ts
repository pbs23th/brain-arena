import { tr } from "../i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DuelAction } from "../../shared/duel/types";
import type {
  ChatMessage,
  ClientMessage,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
  TeamId,
  VoiceSignalPayload,
} from "../../shared/protocol";
import type { PuzzleSubmission } from "../../shared/puzzles/types";
import { keepPuzzle } from "./keepPuzzle";
import { createRoomTransport, type RoomTransport } from "../transport/RoomTransport";

export interface AnswerFeedback {
  correct: boolean;
  reason?: string;
  points?: number;
  cooldownUntil?: number;
  ts: number;
}

export type VoiceSignalListener = (fromId: string, payload: VoiceSignalPayload) => void;

export function useRoomSocket(roomCode: string | null, playerId: string, playerName: string, portrait?: number) {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  const transportRef = useRef<RoomTransport | null>(null);
  const connectedRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const voiceListenersRef = useRef<Set<VoiceSignalListener>>(new Set());

  const send = useCallback((msg: ClientMessage) => {
    if (connectedRef.current && transportRef.current) {
      transportRef.current.send(msg);
    }
  }, []);

  const subscribeVoiceSignal = useCallback((listener: VoiceSignalListener) => {
    voiceListenersRef.current.add(listener);
    return () => {
      voiceListenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!roomCode) {
      setSnapshot(null);
      setConnected(false);
      return;
    }

    let closedIntentionally = false;

    const connect = () => {
      const transport = createRoomTransport(roomCode, {
        onOpen: () => {
          connectedRef.current = true;
          setConnected(true);
          setError(null);
          transport.send({ type: "join", playerId, name: playerName, portrait });
          transport.send({ type: "ping", t: Date.now() });
        },
        onMessage: (msg: ServerMessage) => {
          if (msg.type === "state") {
            setClockOffsetMs(msg.state.serverTime - Date.now());
            setSnapshot((prev) => keepPuzzle(prev, msg.state));
          } else if (msg.type === "chat") {
            setSnapshot((prev) => {
              if (!prev) return prev;
              if (prev.chat.some((c: ChatMessage) => c.id === msg.message.id)) return prev;
              return { ...prev, chat: [...prev.chat.slice(-59), msg.message] };
            });
          } else if (msg.type === "answer_result") {
            setFeedback({
              correct: msg.correct,
              reason: tr(msg.reason),
              points: msg.points,
              cooldownUntil: msg.cooldownUntil,
              ts: Date.now(),
            });
          } else if (msg.type === "voice_signal") {
            voiceListenersRef.current.forEach((fn) => fn(msg.fromId, msg.payload));
          } else if (msg.type === "error") {
            setError(tr(msg.message));
          } else if (msg.type === "pong") {
            const rtt = Date.now() - msg.t;
            setClockOffsetMs(msg.serverTime + rtt / 2 - Date.now());
          }
        },
        onClose: (code) => {
          connectedRef.current = false;
          setConnected(false);
          if (!closedIntentionally && code !== 4008 && code !== 4009 && code !== 4010) {
            reconnectTimerRef.current = window.setTimeout(connect, 1800);
          }
        },
        onError: () => {
          setError(tr`서버 연결이 불안정합니다. 재연결 중...`);
        },
      });
      transportRef.current = transport;
    };

    connect();

    const pingInterval = window.setInterval(() => {
      if (connectedRef.current && transportRef.current) {
        transportRef.current.send({ type: "ping", t: Date.now() });
      }
    }, 20_000);

    return () => {
      closedIntentionally = true;
      connectedRef.current = false;
      window.clearInterval(pingInterval);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (transportRef.current) {
        transportRef.current.close(1000, "Leaving room");
        transportRef.current = null;
      }
    };
  }, [roomCode, playerId, playerName, portrait]);

  const sendChat = useCallback(
    (text: string, channel?: "all" | "team") => send({ type: "chat", text, channel }),
    [send]
  );
  const updateSettings = useCallback(
    (settings: Partial<RoomSettings>) => send({ type: "update_settings", settings }),
    [send]
  );
  const setTeam = useCallback(
    (team: TeamId, targetPlayerId?: string) => send({ type: "set_team", team, targetPlayerId }),
    [send]
  );
  const balanceTeams = useCallback(() => send({ type: "balance_teams" }), [send]);
  const startGame = useCallback(() => send({ type: "start_game" }), [send]);
  const buzz = useCallback(() => send({ type: "buzz" }), [send]);
  const submitAnswer = useCallback(
    (submission: PuzzleSubmission) => send({ type: "submit_answer", submission }),
    [send]
  );
  const sendDuelAction = useCallback(
    (action: DuelAction) => send({ type: "duel_action", action }),
    [send]
  );
  const requestHint = useCallback(() => send({ type: "request_hint" }), [send]);
  const toggleRevealPause = useCallback(() => send({ type: "toggle_reveal_pause" }), [send]);
  const setDuelists = useCallback(
    (p1Id: string, p2Id: string) => send({ type: "set_duelists", p1Id, p2Id }),
    [send]
  );
  const nextChallenger = useCallback(() => send({ type: "next_challenger" }), [send]);
  const startFinaleDuel = useCallback(
    () => send({ type: "start_finale_duel" }),
    [send]
  );
  const nextRound = useCallback(() => send({ type: "next_round" }), [send]);
  const returnLobby = useCallback(() => send({ type: "return_lobby" }), [send]);
  const leaveRoom = useCallback(() => {
    if (connectedRef.current && transportRef.current) {
      transportRef.current.send({ type: "leave" });
    }
  }, []);
  const transferHost = useCallback(
    (targetPlayerId: string) => send({ type: "transfer_host", targetPlayerId }),
    [send]
  );
  const kickPlayer = useCallback(
    (targetPlayerId: string) => send({ type: "kick_player", targetPlayerId }),
    [send]
  );

  const voiceJoin = useCallback((muted: boolean) => send({ type: "voice_join", muted }), [send]);
  const voiceLeave = useCallback(() => send({ type: "voice_leave" }), [send]);
  const voiceSetMuted = useCallback((muted: boolean) => send({ type: "voice_state", muted }), [send]);
  const sendVoiceSignal = useCallback(
    (targetId: string, payload: VoiceSignalPayload) =>
      send({ type: "voice_signal", targetId, payload }),
    [send]
  );

  return {
    snapshot,
    connected,
    error,
    feedback,
    clearFeedback: () => setFeedback(null),
    clockOffsetMs,
    sendChat,
    updateSettings,
    setTeam,
    balanceTeams,
    startGame,
    buzz,
    submitAnswer,
    sendDuelAction,
    requestHint,
    toggleRevealPause,
    setDuelists,
    nextChallenger,
    startFinaleDuel,
    nextRound,
    returnLobby,
    leaveRoom,
    transferHost,
    kickPlayer,
    voiceJoin,
    voiceLeave,
    voiceSetMuted,
    sendVoiceSignal,
    subscribeVoiceSignal,
  };
}
