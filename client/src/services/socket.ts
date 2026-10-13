import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io('/', {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
  }
  return socket;
}

export function joinRoom(roomName: string) {
  const s = getSocket();
  s.emit('join:room', roomName);
}

export function leaveRoom(roomName: string) {
  const s = getSocket();
  s.emit('leave:room', roomName);
}
