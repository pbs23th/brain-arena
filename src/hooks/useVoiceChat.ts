import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomPlayer, VoiceSignalPayload } from "../../shared/protocol";
import type { VoiceSignalListener } from "./useRoomSocket";

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.cloudflare.com:3478" },
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

export type PeerConnStatus = "connecting" | "connected" | "failed";

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  pendingIce: RTCIceCandidateInit[];
  analyser?: AnalyserNode;
  source?: MediaStreamAudioSourceNode;
  dataArray?: Uint8Array<ArrayBuffer>;
}

interface UseVoiceChatParams {
  roomCode: string | null;
  playerId: string;
  connected: boolean;
  players: RoomPlayer[];
  voiceJoin: (muted: boolean) => void;
  voiceLeave: () => void;
  voiceSetMuted: (muted: boolean) => void;
  sendVoiceSignal: (targetId: string, payload: VoiceSignalPayload) => void;
  subscribeVoiceSignal: (listener: VoiceSignalListener) => () => void;
}

export interface VoiceChatController {
  joined: boolean;
  joining: boolean;
  listenOnly: boolean;
  muted: boolean;
  deafened: boolean;
  error: string | null;
  speakingIds: ReadonlySet<string>;
  peerStatuses: Record<string, PeerConnStatus>;
  peerVolumes: Record<string, number>;
  peerMuted: Record<string, boolean>;
  joinVoice: (opts?: { listenOnly?: boolean }) => Promise<void>;
  leaveVoice: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  setPeerVolume: (peerId: string, volume: number) => void;
  togglePeerMute: (peerId: string) => void;
  clearError: () => void;
}

function measureRms(analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buf);
  let sumSq = 0;
  for (let i = 0; i < buf.length; i++) {
    const centered = (buf[i] - 128) / 128;
    sumSq += centered * centered;
  }
  return Math.sqrt(sumSq / buf.length);
}

export function useVoiceChat({
  roomCode,
  playerId,
  connected,
  players,
  voiceJoin,
  voiceLeave,
  voiceSetMuted,
  sendVoiceSignal,
  subscribeVoiceSignal,
}: UseVoiceChatParams): VoiceChatController {
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [listenOnly, setListenOnly] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakingIds, setSpeakingIds] = useState<Set<string>>(() => new Set());
  const [peerStatuses, setPeerStatuses] = useState<Record<string, PeerConnStatus>>({});
  const [peerVolumes, setPeerVolumes] = useState<Record<string, number>>({});
  const [peerMuted, setPeerMuted] = useState<Record<string, boolean>>({});

  const joinedRef = useRef(false);
  const mutedRef = useRef(false);
  const deafenedRef = useRef(false);
  const listenOnlyRef = useRef(false);
  const peerVolumesRef = useRef<Record<string, number>>({});
  const peerMutedRef = useRef<Record<string, boolean>>({});

  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const localAnalyserRef = useRef<{
    analyser: AnalyserNode;
    source: MediaStreamAudioSourceNode;
    dataArray: Uint8Array<ArrayBuffer>;
  } | null>(null);
  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const lastSpokeAtRef = useRef<Map<string, number>>(new Map());

  joinedRef.current = joined;
  mutedRef.current = muted;
  deafenedRef.current = deafened;
  listenOnlyRef.current = listenOnly;
  peerVolumesRef.current = peerVolumes;
  peerMutedRef.current = peerMuted;

  const ensureAudioContext = useCallback((): AudioContext | null => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new Ctx();
      }
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const applyPeerAudioOutput = useCallback((peerId: string, audioEl: HTMLAudioElement) => {
    const isDeaf = deafenedRef.current;
    const isPeerMuted = Boolean(peerMutedRef.current[peerId]);
    const vol = peerVolumesRef.current[peerId] ?? 1;
    audioEl.muted = isDeaf || isPeerMuted;
    audioEl.volume = Math.max(0, Math.min(1, vol));
  }, []);

  const closePeer = useCallback((peerId: string) => {
    const entry = peersRef.current.get(peerId);
    if (!entry) return;
    peersRef.current.delete(peerId);
    try {
      entry.source?.disconnect();
    } catch {
      // ignore
    }
    try {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.onconnectionstatechange = null;
      entry.pc.close();
    } catch {
      // ignore
    }
    try {
      entry.audioEl.pause();
      entry.audioEl.srcObject = null;
    } catch {
      // ignore
    }
    lastSpokeAtRef.current.delete(peerId);
    setPeerStatuses((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const cleanupAll = useCallback(
    (notifyServer: boolean) => {
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId);
      }
      if (localAnalyserRef.current) {
        try {
          localAnalyserRef.current.source.disconnect();
        } catch {
          // ignore
        }
        localAnalyserRef.current = null;
      }
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          track.stop();
        }
        localStreamRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      lastSpokeAtRef.current.clear();
      setSpeakingIds(new Set());
      setPeerStatuses({});
      setJoined(false);
      setJoining(false);
      setListenOnly(false);
      if (notifyServer && joinedRef.current) {
        voiceLeave();
      }
    },
    [closePeer, voiceLeave]
  );

  const createPeerConnection = useCallback(
    (peerId: string): PeerEntry => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioEl.setAttribute("playsinline", "true");
      applyPeerAudioOutput(peerId, audioEl);

      const entry: PeerEntry = { pc, audioEl, pendingIce: [] };
      peersRef.current.set(peerId, entry);
      setPeerStatuses((prev) => ({ ...prev, [peerId]: "connecting" }));

      const localStream = localStreamRef.current;
      if (localStream) {
        for (const track of localStream.getAudioTracks()) {
          pc.addTrack(track, localStream);
        }
      } else {
        // Listen-only mode: still negotiate receiving remote audio!
        pc.addTransceiver("audio", { direction: "recvonly" });
      }

      pc.onicecandidate = (ev) => {
        if (!ev.candidate || !ev.candidate.candidate) return;
        sendVoiceSignal(peerId, {
          kind: "ice",
          candidate: {
            candidate: ev.candidate.candidate,
            sdpMid: ev.candidate.sdpMid,
            sdpMLineIndex: ev.candidate.sdpMLineIndex,
          },
        });
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] ?? new MediaStream([ev.track]);
        audioEl.srcObject = stream;
        applyPeerAudioOutput(peerId, audioEl);
        void audioEl.play().catch(() => {});

        // Attach non-routed AnalyserNode for remote speaking indicator
        const ctx = ensureAudioContext();
        if (ctx && !entry.analyser) {
          try {
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            entry.source = source;
            entry.analyser = analyser;
            entry.dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          } catch {
            // ignore VAD setup failure
          }
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === "connected") {
          setPeerStatuses((prev) => ({ ...prev, [peerId]: "connected" }));
        } else if (st === "failed" || st === "disconnected" || st === "closed") {
          setPeerStatuses((prev) => ({ ...prev, [peerId]: "failed" }));
        } else {
          setPeerStatuses((prev) => ({ ...prev, [peerId]: "connecting" }));
        }
      };

      return entry;
    },
    [applyPeerAudioOutput, ensureAudioContext, sendVoiceSignal]
  );

  // Sync peer mesh whenever voice-joined players change
  useEffect(() => {
    if (!joined || !connected || !roomCode) return;

    const activeRemotePeers = new Set(
      players
        .filter((p) => p.id !== playerId && p.connected && p.voiceJoined)
        .map((p) => p.id)
    );

    // Tear down peers that left voice or disconnected
    for (const peerId of Array.from(peersRef.current.keys())) {
      if (!activeRemotePeers.has(peerId)) {
        closePeer(peerId);
      }
    }

    // Create connections & initiate offers deterministically (playerId < peerId)
    for (const peerId of activeRemotePeers) {
      if (peersRef.current.has(peerId)) continue;
      const entry = createPeerConnection(peerId);
      if (playerId < peerId) {
        void (async () => {
          try {
            const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
            await entry.pc.setLocalDescription(offer);
            if (entry.pc.localDescription?.sdp) {
              sendVoiceSignal(peerId, { kind: "offer", sdp: entry.pc.localDescription.sdp });
            }
          } catch {
            setPeerStatuses((prev) => ({ ...prev, [peerId]: "failed" }));
          }
        })();
      }
    }
  }, [joined, connected, roomCode, players, playerId, closePeer, createPeerConnection, sendVoiceSignal]);

  // Re-announce voice participation after transient WebSocket reconnect
  const prevConnectedRef = useRef(connected);
  useEffect(() => {
    const wasConnected = prevConnectedRef.current;
    prevConnectedRef.current = connected;
    if (!wasConnected && connected && joinedRef.current) {
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId);
      }
      voiceJoin(mutedRef.current || listenOnlyRef.current);
    }
  }, [connected, closePeer, voiceJoin]);

  // Handle incoming WebRTC signaling messages from Durable Object
  useEffect(() => {
    return subscribeVoiceSignal((fromId, payload) => {
      if (!joinedRef.current || fromId === playerId) return;

      void (async () => {
        try {
          if (payload.kind === "offer") {
            const entry = createPeerConnection(fromId);
            await entry.pc.setRemoteDescription({ type: "offer", sdp: payload.sdp });
            for (const cand of entry.pendingIce.splice(0)) {
              await entry.pc.addIceCandidate(cand).catch(() => {});
            }
            const answer = await entry.pc.createAnswer();
            await entry.pc.setLocalDescription(answer);
            if (entry.pc.localDescription?.sdp) {
              sendVoiceSignal(fromId, { kind: "answer", sdp: entry.pc.localDescription.sdp });
            }
          } else if (payload.kind === "answer") {
            const entry = peersRef.current.get(fromId);
            if (!entry) return;
            if (entry.pc.signalingState === "have-local-offer") {
              await entry.pc.setRemoteDescription({ type: "answer", sdp: payload.sdp });
              for (const cand of entry.pendingIce.splice(0)) {
                await entry.pc.addIceCandidate(cand).catch(() => {});
              }
            }
          } else if (payload.kind === "ice") {
            const entry = peersRef.current.get(fromId) ?? createPeerConnection(fromId);
            if (entry.pc.remoteDescription) {
              await entry.pc.addIceCandidate(payload.candidate).catch(() => {});
            } else {
              entry.pendingIce.push(payload.candidate);
            }
          }
        } catch {
          // ignore transient signaling race errors
        }
      })();
    });
  }, [subscribeVoiceSignal, playerId, createPeerConnection, sendVoiceSignal]);

  // Voice Activity Detection polling (local + remote peers)
  useEffect(() => {
    if (!joined) return;
    const THRESHOLD = 0.024;
    const HOLD_MS = 280;

    const id = window.setInterval(() => {
      const now = Date.now();

      // Local microphone VAD
      if (localAnalyserRef.current && !mutedRef.current && !listenOnlyRef.current) {
        const rms = measureRms(localAnalyserRef.current.analyser, localAnalyserRef.current.dataArray);
        if (rms > THRESHOLD) {
          lastSpokeAtRef.current.set(playerId, now);
        }
      }

      // Remote peer VAD
      for (const [peerId, entry] of peersRef.current.entries()) {
        if (entry.analyser && entry.dataArray) {
          const rms = measureRms(entry.analyser, entry.dataArray);
          if (rms > THRESHOLD) {
            lastSpokeAtRef.current.set(peerId, now);
          }
        }
      }

      const active = new Set<string>();
      for (const [uid, ts] of lastSpokeAtRef.current.entries()) {
        if (now - ts <= HOLD_MS) {
          active.add(uid);
        }
      }

      setSpeakingIds((prev) => {
        if (prev.size === active.size) {
          let same = true;
          for (const k of active) {
            if (!prev.has(k)) {
              same = false;
              break;
            }
          }
          if (same) return prev;
        }
        return active;
      });
    }, 120);

    return () => window.clearInterval(id);
  }, [joined, playerId]);

  // Cleanup when leaving room or unmounting
  useEffect(() => {
    if (!roomCode) {
      cleanupAll(false);
    }
  }, [roomCode, cleanupAll]);

  useEffect(() => {
    return () => {
      cleanupAll(true);
    };
  }, [cleanupAll]);

  // Update all remote audio output elements whenever deafened / volumes / peerMuted change
  useEffect(() => {
    for (const [peerId, entry] of peersRef.current.entries()) {
      applyPeerAudioOutput(peerId, entry.audioEl);
    }
  }, [deafened, peerVolumes, peerMuted, applyPeerAudioOutput]);

  const joinVoice = useCallback(
    async (opts?: { listenOnly?: boolean }) => {
      if (!roomCode || !connected || joining || joinedRef.current) return;
      setJoining(true);
      setError(null);

      const wantListenOnly = Boolean(opts?.listenOnly);
      const ctx = ensureAudioContext();

      try {
        if (!wantListenOnly) {
          if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error("이 브라우저에서는 마이크 음성 채팅을 지원하지 않습니다. (HTTPS 환경 필요)");
          }
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          localStreamRef.current = stream;

          if (ctx) {
            try {
              const source = ctx.createMediaStreamSource(stream);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 256;
              source.connect(analyser);
              localAnalyserRef.current = {
                source,
                analyser,
                dataArray: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
              };
            } catch {
              // ignore local VAD failure
            }
          }
          setListenOnly(false);
          setMuted(false);
          setJoined(true);
          voiceJoin(false);
        } else {
          setListenOnly(true);
          setMuted(true);
          setJoined(true);
          voiceJoin(true);
        }
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError("마이크 권한이 차단되었습니다. 브라우저 주소창에서 마이크를 허용하거나 '듣기만 참여'를 이용하세요.");
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setError("연결된 마이크를 찾을 수 없습니다. '듣기만 참여'로 친구 목소리를 들을 수 있습니다.");
        } else if (name === "NotReadableError") {
          setError("다른 앱이 마이크를 사용 중입니다. 마이크를 해제하거나 '듣기만 참여'를 선택하세요.");
        } else {
          setError(err instanceof Error ? err.message : "음성 채팅 연결에 실패했습니다.");
        }
        cleanupAll(false);
      } finally {
        setJoining(false);
      }
    },
    [roomCode, connected, joining, ensureAudioContext, voiceJoin, cleanupAll]
  );

  const leaveVoice = useCallback(() => {
    setError(null);
    cleanupAll(true);
  }, [cleanupAll]);

  const toggleMute = useCallback(() => {
    if (!joinedRef.current || listenOnlyRef.current) return;
    const nextMuted = !mutedRef.current;
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }
    setMuted(nextMuted);
    voiceSetMuted(nextMuted);
  }, [voiceSetMuted]);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => !prev);
  }, []);

  const setPeerVolume = useCallback((peerId: string, volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    setPeerVolumes((prev) => ({ ...prev, [peerId]: clamped }));
  }, []);

  const togglePeerMute = useCallback((peerId: string) => {
    setPeerMuted((prev) => ({ ...prev, [peerId]: !prev[peerId] }));
  }, []);

  // Keyboard shortcut: Press 'M' to toggle mute while in voice chat (ignored inside text inputs)
  useEffect(() => {
    if (!joined || listenOnly) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() !== "m") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      toggleMute();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [joined, listenOnly, toggleMute]);

  return {
    joined,
    joining,
    listenOnly,
    muted,
    deafened,
    error,
    speakingIds,
    peerStatuses,
    peerVolumes,
    peerMuted,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen,
    setPeerVolume,
    togglePeerMute,
    clearError: () => setError(null),
  };
}
