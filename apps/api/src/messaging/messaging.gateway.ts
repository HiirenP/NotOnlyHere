import { Logger } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Request } from 'express';
import type { Server, Socket } from 'socket.io';
import { SessionService } from '../auth/session.service';

function parseCookies(header?: string) {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

export const MESSAGES_NAMESPACE = '/messages';
export const userRoom = (userId: string) => `user:${userId}`;

@WebSocketGateway({
  namespace: MESSAGES_NAMESPACE,
  cors: {
    credentials: true,
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      const allowed = process.env.WEB_URL ?? 'http://localhost:3000';
      callback(null, !origin || origin === allowed);
    },
  },
})
export class MessagingGateway implements OnGatewayConnection {
  private readonly logger = new Logger(MessagingGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(private readonly sessions: SessionService) {}

  async handleConnection(client: Socket) {
    try {
      const cookies = parseCookies(client.handshake.headers.cookie);
      const user = (await this.sessions.resolveUserFromRequest({ cookies } as unknown as Request)) as
        | { id: string }
        | null;
      if (!user) {
        client.emit('auth:error', { code: 'UNAUTHORIZED' });
        client.disconnect(true);
        return;
      }
      client.data.userId = user.id;
      await client.join(userRoom(user.id));
      client.emit('ready', { userId: user.id });
    } catch (error) {
      this.logger.debug(`Socket auth rejected: ${(error as Error).message}`);
      client.emit('auth:error', { code: 'UNAUTHORIZED' });
      client.disconnect(true);
    }
  }

  /** Push a payload to every socket belonging to a user. Safe to call when no server is attached (tests). */
  emitToUser(userId: string, event: string, payload: unknown) {
    this.server?.to(userRoom(userId)).emit(event, payload);
  }
}
