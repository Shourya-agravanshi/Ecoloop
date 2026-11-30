import crypto from 'node:crypto';
import type { Response } from 'express';
import type { SyncEventPayload, SyncEventType, UserRole } from '../src/types.js';

export interface SseClient {
  clientId: string;
  userId: string;
  role: UserRole;
  res: Response;
  connectedAt: string;
}

class RealtimeEventHub {
  private clients = new Map<string, SseClient>();

  public registerClient(userId: string, role: UserRole, res: Response): string {
    const clientId = `sse_${crypto.randomUUID()}`;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    const client: SseClient = {
      clientId,
      userId,
      role,
      res,
      connectedAt: new Date().toISOString(),
    };

    this.clients.set(clientId, client);

    // Send initial connection confirmation
    this.sendToClient(client, 'connected', {
      clientId,
      userId,
      role,
      timestamp: new Date().toISOString(),
    });

    return clientId;
  }

  public removeClient(clientId: string): void {
    this.clients.delete(clientId);
  }

  public getActiveClientCount(userId?: string): number {
    if (!userId) return this.clients.size;
    let count = 0;
    for (const c of this.clients.values()) {
      if (c.userId === userId) count++;
    }
    return count;
  }

  public sendPingToAll(): void {
    for (const [id, client] of this.clients.entries()) {
      try {
        client.res.write(`: heartbeat ${Date.now()}\n\n`);
      } catch {
        this.clients.delete(id);
      }
    }
  }

  private sendToClient(client: SseClient, eventName: string, data: unknown): void {
    try {
      client.res.write(`event: ${eventName}\n`);
      client.res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch {
      this.clients.delete(client.clientId);
    }
  }

  /**
   * Broadcast an authenticated, scoped domain event to authorized connected devices ONLY.
   * Never leaks private wallet/transaction/profile payloads to other residents or unauthorized roles.
   */
  public emitScopedEvent(params: {
    eventType: SyncEventType;
    revision: number;
    ownerUserId?: string;
    workerUserId?: string;
    publicLeaderboardRefresh?: boolean;
    notifyWorkers?: boolean;
    recordId?: string;
    summary?: string;
    privateData?: Record<string, any>;
  }): SyncEventPayload {
    const eventId = `evt_${crypto.randomUUID()}`;
    const timestamp = new Date().toISOString();

    const basePayload: SyncEventPayload = {
      eventId,
      eventType: params.eventType,
      revision: params.revision,
      userId: params.ownerUserId,
      recordId: params.recordId,
      timestamp,
      summary: params.summary,
      data: params.privateData,
    };

    for (const client of this.clients.values()) {
      // 1. Admins receive full operational events (audit / dispatch / payout management)
      if (client.role === 'admin') {
        this.sendToClient(client, 'sync', basePayload);
        continue;
      }

      // 2. Owner device(s) receive full private events for their own account
      if (params.ownerUserId && client.userId === params.ownerUserId) {
        this.sendToClient(client, 'sync', basePayload);
        continue;
      }

      // 3. Assigned worker receives relevant task/complaint assignment events
      if (
        client.role === 'worker' &&
        ((params.workerUserId && client.userId === params.workerUserId) || params.notifyWorkers)
      ) {
        this.sendToClient(client, 'sync', {
          eventId,
          eventType: params.eventType,
          revision: params.revision,
          recordId: params.recordId,
          timestamp,
          summary: params.summary,
        });
        continue;
      }

      // 4. Optional sanitized notification for non-sensitive public leaderboard changes (NO private wallet/PII data!)
      if (params.publicLeaderboardRefresh && client.role === 'resident') {
        this.sendToClient(client, 'sync', {
          eventId,
          eventType: params.eventType,
          revision: params.revision,
          timestamp,
          summary: 'Leaderboard standings updated',
        });
      }
    }

    return basePayload;
  }
}

export const eventHub = new RealtimeEventHub();

// Keep SSE connections alive every 20s
const heartbeatInterval = setInterval(() => {
  eventHub.sendPingToAll();
}, 20_000);
if (typeof heartbeatInterval.unref === 'function') {
  heartbeatInterval.unref();
}
