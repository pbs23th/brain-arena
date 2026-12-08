import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ChatMessage,
  ClientMessage,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
  VoiceSignalPayload,
} from "../../shared/protocol";
import type { PuzzleSubmission } from "../../shared/puzzles/types";

export interface AnswerFeedback {
  correct: boolean;
  reason?: string;
  points?: number;
  cooldownUntil?: number;
  ts: number;
}

export type VoiceSignalListener = (fromId: string, payload: VoiceSignalPayload) => void;

export function useRoomSocket(roomCode: string | null, playerId: string, playerName: string) {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const voiceListenersRef = useRef<Set<VoiceSignalListener>>(new Set());

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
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
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}/api/rooms/${encodeURIComponent(roomCode)}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setError(null);
        ws.send(JSON.stringify({ type: "join", playerId, name: playerName } satisfies ClientMessage));
        ws.send(JSON.stringify({ type: "ping", t: Date.now() } satisfies ClientMessage));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerMessage;
          if (msg.type === "state") {
            setClockOffsetMs(msg.state.serverTime - Date.now());
            setSnapshot(msg.state);
          } else if (msg.type === "chat") {
            setSnapshot((prev) => {
              if (!prev) return prev;
              if (prev.chat.some((c: ChatMessage) => c.id === msg.message.id)) return prev;
              return { ...prev, chat: [...prev.chat.slice(-59), msg.message] };
            });
          } else if (msg.type === "answer_result") {
            setFeedback({
              correct: msg.correct,
              reason: msg.reason,
              points: msg.points,
              cooldownUntil: msg.cooldownUntil,
              ts: Date.now(),
            });
          } else if (msg.type === "voice_signal") {
            voiceListenersRef.current.forEach((fn) => fn(msg.fromId, msg.payload));
          } else if (msg.type === "error") {
            setError(msg.message);
          } else if (msg.type === "pong") {
            const rtt = Date.now() - msg.t;
            setClockOffsetMs(msg.serverTime + rtt / 2 - Date.now());
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedIntentionally) {
          reconnectTimerRef.current = window.setTimeout(connect, 1800);
        }
      };

      ws.onerror = () => {
        setError("서버 연결이 불안정합니다. 재연결 중...");
      };
    };

    connect();

    const pingInterval = window.setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping", t: Date.now() } satisfies ClientMessage));
      }
    }, 20_000);

    return () => {
      closedIntentionally = true;
      window.clearInterval(pingInterval);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close(1000, "Leaving room");
        wsRef.current = null;
      }
    };
  }, [roomCode, playerId, playerName]);

  const sendChat = useCallback((text: string) => send({ type: "chat", text }), [send]);
  const updateSettings = useCallback(
    (settings: Partial<RoomSettings>) => send({ type: "update_settings", settings }),
    [send]
  );
  const startGame = useCallback(() => send({ type: "start_game" }), [send]);
  const buzz = useCallback(() => send({ type: "buzz" }), [send]);
  const submitAnswer = useCallback(
    (submission: PuzzleSubmission) => send({ type: "submit_answer", submission }),
    [send]
  );
  const requestHint = useCallback(() => send({ type: "request_hint" }), [send]);
  const nextRound = useCallback(() => send({ type: "next_round" }), [send]);
  const returnLobby = useCallback(() => send({ type: "return_lobby" }), [send]);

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
    startGame,
    buzz,
    submitAnswer,
    requestHint,
    nextRound,
    returnLobby,
    voiceJoin,
    voiceLeave,
    voiceSetMuted,
    sendVoiceSignal,
    subscribeVoiceSignal,
  };
}
