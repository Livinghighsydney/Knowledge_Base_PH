// Audit-log API (managers only) — filtered list + live WebSocket feed.
import client from "./client";
import { onTokensChanged } from "./tokens";

// Fetch a short-lived ticket to open the audit WebSocket. Uses the normal
// authenticated client (Authorization header) so the long-lived access token
// never appears in the WS URL. Goes through the axios refresh interceptor, so a
// stale access token is transparently refreshed here.
const fetchStreamTicket = () =>
  client.post("/audit/stream-ticket").then((r) => r.data.ticket);

// GET /audit with optional filters. `params` keys: actor_id, action,
// entity_type, search, date_from, date_to, limit, offset.
export const listAudit = (params = {}) => {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== "" && v != null)
  );
  return client.get("/audit", { params: clean }).then((r) => r.data);
};

// Resolve the WebSocket origin from the same config the axios client uses.
function wsBase() {
  const origin = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");
  if (origin) return `${origin.replace(/^http/, "ws")}/api/v1`;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/api/v1`;
}

/**
 * Open the live audit feed. Calls `onEntry(entry)` for each new audit row.
 * Auto-reconnects with backoff. Returns a `close()` to tear it down.
 */
export function openAuditStream(onEntry, { onStatus } = {}) {
  let socket = null;
  let closed = false;
  let connecting = false;
  let retry = 0;
  let timer = null;

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const scheduleReconnect = () => {
    clearTimer();
    retry += 1;
    const delay = Math.min(1000 * 2 ** retry, 15000);
    timer = setTimeout(connect, delay);
  };

  async function connect() {
    if (closed || connecting) return;
    // Skip if a socket is already live or mid-handshake.
    if (socket && socket.readyState <= WebSocket.OPEN) return;
    connecting = true;
    clearTimer();
    try {
      // Get a fresh single-use ticket (POST is authenticated + auto-refreshes
      // the access token if needed). Rejects → caught below → backoff.
      const ticket = await fetchStreamTicket();
      if (closed) return;

      const url = `${wsBase()}/audit/stream?ticket=${encodeURIComponent(ticket)}`;
      socket = new WebSocket(url);

      socket.onopen = () => {
        retry = 0;
        onStatus?.("live");
      };
      socket.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg?.type === "audit.created" && msg.entry) onEntry(msg.entry);
        } catch {
          /* ignore malformed frames */
        }
      };
      socket.onclose = () => {
        socket = null;
        if (closed) return;
        onStatus?.("reconnecting");
        // Every reconnect fetches a brand-new ticket (see connect), and a stale
        // access token is refreshed by the axios interceptor when we POST for
        // it — so there's nothing to refresh here. Just back off and retry.
        scheduleReconnect();
      };
      socket.onerror = () => {
        try {
          socket?.close();
        } catch {
          /* no-op */
        }
      };
    } catch (err) {
      // Couldn't mint a ticket or open the socket — surface it (don't swallow
      // silently), then back off and retry.
      console.warn("Audit stream connect failed:", err);
      scheduleReconnect();
    } finally {
      connecting = false;
    }
  }

  // When tokens rotate (any refresh, anywhere) and we're not currently
  // connected, reconnect immediately with the fresh token rather than waiting
  // out the backoff.
  const offTokens = onTokensChanged(() => {
    if (closed) return;
    if (!socket || socket.readyState > WebSocket.OPEN) {
      connect();
    }
  });

  connect();

  return () => {
    closed = true;
    clearTimer();
    offTokens();
    if (socket) {
      socket.onclose = null; // prevent reconnect on intentional close
      try {
        socket.close();
      } catch {
        /* no-op */
      }
    }
  };
}
