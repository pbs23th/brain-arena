import { tr } from "../i18n";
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
  /** Isolate WebRTC audio mesh between spectators and active duelists during Broadcast Spectator 1v1 */
  isolateSpectators?: boolean;
  voiceJoin: (muted: boolean) => void;
  voiceLeave: () => void;
  voiceSetMuted: (muted: boolean) => void;
  sendVoiceSignal: (targetId: string, payload: VoiceSignalPayload) => void;
  subscribeVoiceSignal: (listener: VoiceSignalListener) => () => void;
}

export interface AudioInputOption {
  deviceId: string;
  label: string;
}

export interface VoiceChatController {
  joined: boolean;
  joining: boolean;
  listenOnly: boolean;
  muted: boolean;
  deafened: boolean;
  pttMode: boolean;
  audioInputs: AudioInputOption[];
  selectedDeviceId: string;
  failedPeerCount: number;
  error: string | null;
  speakingIds: ReadonlySet<string>;
  peerStatuses: Record<string, PeerConnStatus>;
  peerVolumes: Record<string, number>;
  peerMuted: Record<string, boolean>;
  joinVoice: (opts?: { listenOnly?: boolean }) => Promise<void>;
  leaveVoice: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  setPttMode: (enabled: boolean) => void;
  selectInputDevice: (deviceId: string) => Promise<void>;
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
  isolateSpectators = false,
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
  const [pttMode, setPttModeState] = useState(() => {
    try {
      return localStorage.getItem("brain_arena_voice_ptt") === "1";
    } catch {
      return false;
    }
  });
  const [audioInputs, setAudioInputs] = useState<AudioInputOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(() => {
    try {
      return localStorage.getItem("brain_arena_voice_device") ?? "";
    } catch {
      return "";
    }
  });
  const [error, setError] = useState<string | null>(null);
  const [speakingIds, setSpeakingIds] = useState<Set<string>>(() => new Set());
  const [peerStatuses, setPeerStatuses] = useState<Record<string, PeerConnStatus>>({});
  const [peerVolumes, setPeerVolumes] = useState<Record<string, number>>({});
  const [peerMuted, setPeerMuted] = useState<Record<string, boolean>>({});

  const joinedRef = useRef(false);
  const mutedRef = useRef(false);
  const deafenedRef = useRef(false);
  const listenOnlyRef = useRef(false);
  const pttModeRef = useRef(pttMode);
  const selectedDeviceIdRef = useRef(selectedDeviceId);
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
  pttModeRef.current = pttMode;
  selectedDeviceIdRef.current = selectedDeviceId;
  peerVolumesRef.current = peerVolumes;
  peerMutedRef.current = peerMuted;

  const refreshAudioInputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices
        .filter((d) => d.kind === "audioinput")
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || tr`마이크 ${idx + 1}`,
        }));
      setAudioInputs(mics);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  useEffect(() => {
    void refreshAudioInputs();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const onChange = () => void refreshAudioInputs();
    md.addEventListener("devicechange", onChange);
    return () => md.removeEventListener("devicechange", onChange);
  }, [refreshAudioInputs]);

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

  // Sync peer mesh whenever voice-joined players or spectator isolation change
  useEffect(() => {
    if (!joined || !connected || !roomCode) return;

    const mySpec = Boolean(players.find((p) => p.id === playerId)?.spectator);
    const activeRemotePeers = new Set(
      players
        .filter(
          (p) =>
            p.id !== playerId &&
            p.connected &&
            p.voiceJoined &&
            (!isolateSpectators || Boolean(p.spectator) === mySpec)
        )
        .map((p) => p.id)
    );

    // Tear down peers that left voice, disconnected, or crossed spectator isolation boundary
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
  }, [
    joined,
    connected,
    roomCode,
    players,
    playerId,
    isolateSpectators,
    closePeer,
    createPeerConnection,
    sendVoiceSignal,
  ]);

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
            throw new Error(tr`이 브라우저에서는 마이크 음성 채팅을 지원하지 않습니다. (HTTPS 환경 필요)`);
          }
          const preferredId = selectedDeviceIdRef.current;
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              ...(preferredId ? { deviceId: { ideal: preferredId } } : {}),
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          localStreamRef.current = stream;
          const startMuted = pttModeRef.current;
          for (const track of stream.getAudioTracks()) {
            track.enabled = !startMuted;
          }
          void refreshAudioInputs();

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
          setMuted(startMuted);
          setJoined(true);
          voiceJoin(startMuted);
        } else {
          setListenOnly(true);
          setMuted(true);
          setJoined(true);
          voiceJoin(true);
        }
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError(tr`마이크 권한이 차단되었습니다. 브라우저 주소창에서 마이크를 허용하거나 '듣기만 참여'를 이용하세요.`);
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setError(tr`연결된 마이크를 찾을 수 없습니다. '듣기만 참여'로 친구 목소리를 들을 수 있습니다.`);
        } else if (name === "NotReadableError") {
          setError(tr`다른 앱이 마이크를 사용 중입니다. 마이크를 해제하거나 '듣기만 참여'를 선택하세요.`);
        } else {
          setError(err instanceof Error ? err.message : tr`음성 채팅 연결에 실패했습니다.`);
        }
        cleanupAll(false);
      } finally {
        setJoining(false);
      }
    },
    [roomCode, connected, joining, ensureAudioContext, voiceJoin, cleanupAll, refreshAudioInputs]
  );

  const leaveVoice = useCallback(() => {
    setError(null);
    cleanupAll(true);
  }, [cleanupAll]);

  const applyMutedState = useCallback(
    (nextMuted: boolean) => {
      if (!joinedRef.current || listenOnlyRef.current) return;
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getAudioTracks()) {
          track.enabled = !nextMuted;
        }
      }
      if (mutedRef.current !== nextMuted) {
        mutedRef.current = nextMuted;
        setMuted(nextMuted);
        voiceSetMuted(nextMuted);
      }
    },
    [voiceSetMuted]
  );

  const toggleMute = useCallback(() => {
    if (!joinedRef.current || listenOnlyRef.current) return;
    applyMutedState(!mutedRef.current);
  }, [applyMutedState]);

  const setPttMode = useCallback(
    (enabled: boolean) => {
      setPttModeState(enabled);
      pttModeRef.current = enabled;
      try {
        localStorage.setItem("brain_arena_voice_ptt", enabled ? "1" : "0");
      } catch {
        // ignore
      }
      if (joinedRef.current && !listenOnlyRef.current) {
        applyMutedState(enabled);
      }
    },
    [applyMutedState]
  );

  const selectInputDevice = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      selectedDeviceIdRef.current = deviceId;
      try {
        localStorage.setItem("brain_arena_voice_device", deviceId);
      } catch {
        // ignore
      }
      if (!joinedRef.current || listenOnlyRef.current || !navigator.mediaDevices?.getUserMedia) {
        return;
      }
      try {
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        const newTrack = newStream.getAudioTracks()[0];
        if (!newTrack) return;
        newTrack.enabled = !mutedRef.current;

        for (const entry of peersRef.current.values()) {
          const sender = entry.pc.getSenders().find((s) => s.track?.kind === "audio");
          if (sender) {
            await sender.replaceTrack(newTrack).catch(() => {});
          }
        }

        const oldStream = localStreamRef.current;
        localStreamRef.current = newStream;
        if (oldStream) {
          for (const t of oldStream.getTracks()) t.stop();
        }

        if (localAnalyserRef.current) {
          try {
            localAnalyserRef.current.source.disconnect();
          } catch {
            // ignore
          }
          localAnalyserRef.current = null;
        }
        const ctx = ensureAudioContext();
        if (ctx) {
          try {
            const source = ctx.createMediaStreamSource(newStream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            localAnalyserRef.current = {
              source,
              analyser,
              dataArray: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
            };
          } catch {
            // ignore
          }
        }
      } catch {
        setError(tr`선택한 마이크로 전환하지 못했습니다. 다른 입력 장치를 선택해 주세요.`);
      }
    },
    [ensureAudioContext]
  );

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

  // Keyboard shortcuts: 'M' toggle mute (open-mic mode), or 'V' hold (Push-to-Talk mode)
  useEffect(() => {
    if (!joined || listenOnly) return;
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el &&
          (el.tagName === "INPUT" ||
            el.tagName === "TEXTAREA" ||
            el.tagName === "SELECT" ||
            el.isContentEditable)
      );
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (pttMode) {
        if (key === "v") {
          e.preventDefault();
          applyMutedState(false);
        }
      } else if (key === "m") {
        e.preventDefault();
        toggleMute();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!pttMode) return;
      if (e.key.toLowerCase() === "v") {
        applyMutedState(true);
      }
    };
    const onBlur = () => {
      if (pttMode) applyMutedState(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [joined, listenOnly, pttMode, toggleMute, applyMutedState]);

  const failedPeerCount = Object.values(peerStatuses).filter((s) => s === "failed").length;

  return {
    joined,
    joining,
    listenOnly,
    muted,
    deafened,
    pttMode,
    audioInputs,
    selectedDeviceId,
    failedPeerCount,
    error,
    speakingIds,
    peerStatuses,
    peerVolumes,
    peerMuted,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen,
    setPttMode,
    selectInputDevice,
    setPeerVolume,
    togglePeerMute,
    clearError: () => setError(null),
  };
}
