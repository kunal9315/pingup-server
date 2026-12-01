// Shared registry of active Server-Sent Events (SSE) response streams per userId
const clients = new Map();

export const addSseClient = (userId, res) => {
  if (!clients.has(userId)) {
    clients.set(userId, new Set());
  }
  clients.get(userId).add(res);
};

export const removeSseClient = (userId, res) => {
  const userClients = clients.get(userId);
  if (!userClients) return;
  userClients.delete(res);
  if (userClients.size === 0) {
    clients.delete(userId);
  }
};

export const hasSseClient = (userId) => {
  const userClients = clients.get(userId);
  return Boolean(userClients && userClients.size > 0);
};

/**
 * Sends a real-time SSE payload to all active connections for a user.
 */
export const sendSseEvent = (userId, eventName, payload) => {
  const userClients = clients.get(userId);
  if (!userClients || userClients.size === 0) return;

  const dataStr = JSON.stringify(payload);
  const frame = eventName
    ? `event: ${eventName}\ndata: ${dataStr}\n\n`
    : `data: ${dataStr}\n\n`;

  for (const clientRes of userClients) {
    try {
      clientRes.write(frame);
    } catch {
      removeSseClient(userId, clientRes);
    }
  }
};
