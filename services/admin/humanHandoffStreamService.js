import { getHumanHandoffList } from './humanHandoffService.js';

const clients = new Map();
let pollTimer = null;
let baselineMap = new Map();
let isPolling = false;

const POLL_MS = Number(process.env.HUMAN_HANDOFF_POLL_MS || 3000);
const STREAM_LIMIT = Number(process.env.HUMAN_HANDOFF_STREAM_LIMIT || 500);

function rowId(value) {
  return String(value);
}

function eventPayload(type, data) {
  return JSON.stringify({ type, data });
}

function writeEvent(res, payload) {
  res.write(`data: ${payload}\n\n`);
}

function broadcast(type, data) {
  const payload = eventPayload(type, data);
  for (const res of clients.values()) {
    writeEvent(res, payload);
  }
}

function toRowMap(rows) {
  const map = new Map();
  for (const row of rows) {
    if (row?.id === undefined || row?.id === null) {
      continue;
    }

    map.set(rowId(row.id), row);
  }

  return map;
}

function rowsAreEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function pollChanges() {
  if (isPolling) {
    return;
  }

  isPolling = true;
  try {
    const rows = await getHumanHandoffList(STREAM_LIMIT);
    const nextMap = toRowMap(rows);

    if (baselineMap.size === 0) {
      baselineMap = nextMap;
      return;
    }

    for (const [id, row] of nextMap) {
      const oldRow = baselineMap.get(id);

      if (!oldRow) {
        broadcast('UPSERT', row);
      } else if (!rowsAreEqual(oldRow, row)) {
        broadcast('UPSERT', row);
      }
    }

    for (const id of baselineMap.keys()) {
      if (!nextMap.has(id)) {
        broadcast('DELETE', { id });
      }
    }

    baselineMap = nextMap;
  } catch (error) {
    console.error('❌ Human handoff stream poll failed:', error.message);
  } finally {
    isPolling = false;
  }
}

function ensurePolling() {
  if (pollTimer) {
    return;
  }

  pollTimer = setInterval(() => {
    void pollChanges();
  }, POLL_MS);
}

function stopPollingIfIdle() {
  if (clients.size > 0 || !pollTimer) {
    return;
  }

  clearInterval(pollTimer);
  pollTimer = null;
  baselineMap = new Map();
}

export async function openHumanHandoffStream(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const clientId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  clients.set(clientId, res);

  try {
    const snapshot = await getHumanHandoffList(100);
    writeEvent(res, eventPayload('SNAPSHOT', snapshot));

    if (baselineMap.size === 0) {
      baselineMap = toRowMap(snapshot);
    }
  } catch (error) {
    writeEvent(res, eventPayload('SNAPSHOT', []));
    console.error('❌ Human handoff stream snapshot failed:', error.message);
  }

  ensurePolling();

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(clientId);
    stopPollingIfIdle();
  });
}
