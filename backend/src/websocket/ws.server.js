const WebSocket = require('ws');
const jwt = require('jsonwebtoken');

// matchId → Set<WebSocket>
const matchRooms = new Map();
// userId → WebSocket
const userConnections = new Map();

let wss;

function initWebSocket(server) {
  wss = new WebSocket.Server({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    // Аутентификация по JWT из query
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');

    let userId = null;
    if (token) {
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        userId = payload.userId;
        userConnections.set(userId, ws);
      } catch {
        // Невалидный токен — соединение без userId
      }
    }

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === 'JOIN_MATCH' && message.matchId) {
          if (!matchRooms.has(message.matchId)) {
            matchRooms.set(message.matchId, new Set());
          }
          matchRooms.get(message.matchId).add(ws);
        }

        if (message.type === 'LEAVE_MATCH' && message.matchId) {
          const room = matchRooms.get(message.matchId);
          if (room) room.delete(ws);
        }
      } catch {
        // Игнорируем невалидные сообщения
      }
    });

    ws.on('close', () => {
      // Удаляем из всех комнат
      for (const [, room] of matchRooms) {
        room.delete(ws);
      }
      // Удаляем из userConnections
      if (userId) {
        userConnections.delete(userId);
      }
    });
  });

  return wss;
}

function broadcastToMatch(matchId, payload) {
  const room = matchRooms.get(matchId);
  if (!room) return;

  const message = JSON.stringify(payload);
  for (const client of room) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

function sendToUser(userId, payload) {
  const ws = userConnections.get(userId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

module.exports = { initWebSocket, broadcastToMatch, sendToUser };
