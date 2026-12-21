import type { ClientMessage, ServerMessage } from "../../shared/protocol";

export interface RoomTransportHandlers {
  onOpen: () => void;
  onMessage: (msg: ServerMessage) => void;
  onClose: (code: number, reason: string) => void;
  onError: () => void;
}

export interface RoomTransport {
  readonly kind: "cloudflare_ws" | "steam_p2p";
  send(msg: ClientMessage): void;
  close(code?: number, reason?: string): void;
}

/**
 * Steam Host-Only Purchase + Free Friend's Pass Entitlement Policy:
 * - Only paid owners (`isOwner = true`) may create or host a room.
 * - Free Friend's Pass clients (`isOwner = false`) may join any host's room.
 * - If the current host leaves, host migrates to another paid owner if present;
 *   otherwise the room closes cleanly to prevent free-tier infinite hosting.
 */
export interface SteamEntitlementState {
  isSteamDesktop: boolean;
  isOwner: boolean;
  steamName?: string;
}

export function resolveHostMigration(
  remainingPlayers: Array<{ id: string; connected: boolean; isOwner?: boolean }>
): { action: "transfer"; nextHostId: string } | { action: "close_room" } {
  const nextOwner = remainingPlayers.find((p) => p.connected && p.isOwner !== false);
  if (nextOwner) {
    return { action: "transfer", nextHostId: nextOwner.id };
  }
  return { action: "close_room" };
}

class WebSocketRoomTransport implements RoomTransport {
  public readonly kind = "cloudflare_ws" as const;
  private ws: WebSocket;

  constructor(roomCode: string, handlers: RoomTransportHandlers) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${proto}//${window.location.host}/api/rooms/${encodeURIComponent(roomCode)}/ws`;
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => handlers.onOpen();
    this.ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as ServerMessage;
        handlers.onMessage(parsed);
      } catch {
        // ignore malformed frames
      }
    };
    this.ws.onclose = (ev) => handlers.onClose(ev.code, ev.reason);
    this.ws.onerror = () => handlers.onError();
  }

  send(msg: ClientMessage): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  close(code = 1000, reason = "Leaving room"): void {
    try {
      this.ws.close(code, reason);
    } catch {
      // ignore
    }
  }
}

interface DesktopSteamBridge {
  connectRoom?: (
    roomCode: string,
    onMessage: (raw: string) => void,
    onClose: (code: number, reason: string) => void
  ) => Promise<{
    send: (raw: string) => void;
    close: (code?: number, reason?: string) => void;
  }>;
  getEntitlement?: () => Promise<SteamEntitlementState>;
}

class SteamP2PRoomTransport implements RoomTransport {
  public readonly kind = "steam_p2p" as const;
  private channel: {
    send: (raw: string) => void;
    close: (code?: number, reason?: string) => void;
  } | null = null;
  private queue: ClientMessage[] = [];

  constructor(bridge: DesktopSteamBridge, roomCode: string, handlers: RoomTransportHandlers) {
    if (!bridge.connectRoom) {
      handlers.onError();
      return;
    }
    void bridge
      .connectRoom(
        roomCode,
        (raw) => {
          try {
            handlers.onMessage(JSON.parse(raw) as ServerMessage);
          } catch {
            // ignore
          }
        },
        (code, reason) => handlers.onClose(code, reason)
      )
      .then((ch) => {
        this.channel = ch;
        handlers.onOpen();
        for (const msg of this.queue.splice(0)) {
          ch.send(JSON.stringify(msg));
        }
      })
      .catch(() => handlers.onError());
  }

  send(msg: ClientMessage): void {
    if (this.channel) {
      this.channel.send(JSON.stringify(msg));
    } else {
      this.queue.push(msg);
    }
  }

  close(code = 1000, reason = "Leaving room"): void {
    this.channel?.close(code, reason);
    this.channel = null;
  }
}

export function createRoomTransport(
  roomCode: string,
  handlers: RoomTransportHandlers
): RoomTransport {
  const desktop = (window as unknown as { brainArenaDesktop?: { steamP2P?: DesktopSteamBridge } })
    .brainArenaDesktop;
  if (desktop?.steamP2P?.connectRoom) {
    return new SteamP2PRoomTransport(desktop.steamP2P, roomCode, handlers);
  }
  return new WebSocketRoomTransport(roomCode, handlers);
}
