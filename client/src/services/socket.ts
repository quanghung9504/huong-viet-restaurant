import { io, Socket } from 'socket.io-client';
import { getToken } from './api';

const SOCKET_ORIGIN = (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/api\/v1\/?$/, '')
  .replace(/\/+$/, '');

let socket: Socket | null = null;

export function getSocket(): Socket {
  const currentToken = getToken();

  if (!socket) {
    socket = io(SOCKET_ORIGIN || '/', {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      auth: (cb) => {
        cb({ token: getToken() });
      },
    });

    socket.on('connect_error', (err) => {
      console.warn('Realtime socket connect warning:', err.message);
    });

    socket.on('error:unauthorized_room', (data) => {
      console.warn('Realtime room access unauthorized:', data);
    });
  } else if (currentToken && socket.auth && typeof socket.auth === 'object' && (socket.auth as any).token !== currentToken) {
    socket.auth = { token: currentToken };
    if (socket.connected) {
      socket.disconnect().connect();
    }
  }

  return socket;
}

export function reconnectSocket(token?: string): Socket {
  const currentToken = token || getToken();
  if (socket) {
    socket.auth = { token: currentToken };
    if (socket.connected) {
      socket.disconnect();
    }
    socket.connect();
    return socket;
  }
  return getSocket();
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function joinRoom(roomName: string): void {
  const s = getSocket();
  s.emit('join:room', roomName);
}

export function leaveRoom(roomName: string): void {
  const s = getSocket();
  s.emit('leave:room', roomName);
}
