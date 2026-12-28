import type { ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import type { UserRole } from '../domain/types.js';

export type SseEventType =
  | 'telemetry.update'
  | 'sos.created'
  | 'sos.updated'
  | 'safety.anomaly'
  | 'iuu.detected'
  | 'coldchain.breach'
  | 'traceability.updated'
  | 'heartbeat';

export interface SseClient {
  id: string;
  userId: string;
  role: UserRole;
  res: ServerResponse;
}

export interface SseEventMessage {
  event: SseEventType;
  data: unknown;
  ownerId?: string | null;
}

const MARITIME_EVENTS: ReadonlySet<SseEventType> = new Set([
  'telemetry.update',
  'sos.created',
  'sos.updated',
  'safety.anomaly',
  'iuu.detected',
]);

const INSPECTOR_EVENTS: ReadonlySet<SseEventType> = new Set([
  'coldchain.breach',
  'traceability.updated',
]);

const PECHEUR_EVENTS: ReadonlySet<SseEventType> = new Set([
  'telemetry.update',
  'sos.created',
  'sos.updated',
  'safety.anomaly',
  'coldchain.breach',
  'traceability.updated',
]);

/**
 * Hub SSE temps réel avec filtrage RBAC/ABAC strict côté serveur (RM-03 / F2.3).
 */
export class SseHub {
  private readonly clients = new Map<string, SseClient>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor(heartbeatIntervalMs = 25_000) {
    if (heartbeatIntervalMs > 0) {
      this.heartbeatTimer = setInterval(() => {
        this.broadcastHeartbeat();
      }, heartbeatIntervalMs);
      this.heartbeatTimer.unref();
    }
  }

  public addClient(userId: string, role: UserRole, res: ServerResponse): string {
    const id = crypto.randomUUID();
    const client: SseClient = { id, userId, role, res };
    this.clients.set(id, client);

    res.on('close', () => {
      this.removeClient(id);
    });
    res.on('error', () => {
      this.removeClient(id);
    });

    this.writeRaw(res, 'connected', { client_id: id, role, timestamp: new Date().toISOString() });
    return id;
  }

  public removeClient(id: string): void {
    this.clients.delete(id);
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  public publish(message: SseEventMessage): void {
    for (const client of this.clients.values()) {
      if (!this.canReceive(client, message)) continue;
      this.writeRaw(client.res, message.event, message.data);
    }
  }

  public closeAll(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.clients.values()) {
      try {
        client.res.end();
      } catch {
        // ignore closed sockets
      }
    }
    this.clients.clear();
  }

  private canReceive(client: SseClient, message: SseEventMessage): boolean {
    if (message.event === 'heartbeat') return true;
    if (client.role === 'ADMIN') return true;
    if (client.role === 'AUTORITE_MARITIME') {
      return MARITIME_EVENTS.has(message.event);
    }
    if (client.role === 'INSPECTEUR_HALIEUTIQUE') {
      return INSPECTOR_EVENTS.has(message.event);
    }
    if (client.role === 'PECHEUR') {
      // Jamais d'événements INN ni d'événements d'un autre propriétaire (ABAC strict)
      if (!PECHEUR_EVENTS.has(message.event)) return false;
      return Boolean(message.ownerId && message.ownerId === client.userId);
    }
    return false;
  }

  private broadcastHeartbeat(): void {
    const payload = { timestamp: new Date().toISOString() };
    for (const client of this.clients.values()) {
      this.writeRaw(client.res, 'heartbeat', payload);
    }
  }

  private writeRaw(res: ServerResponse, event: string, data: unknown): void {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      // client disconnected
    }
  }
}
