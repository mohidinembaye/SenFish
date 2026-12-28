import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { IotService } from '../services/iotService.js';
import type { SosService } from '../services/sosService.js';
import type { LotService } from '../services/lotService.js';

function singleHeader(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return undefined;
}

export function registerIotRoutes(
  app: FastifyInstance,
  iotService: IotService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
  sosService?: SosService,
  lotService?: LotService,
): void {
  app.post('/api/iot/devices', { preHandler: [requireAuth] }, async (request, reply) => {
    const provisioned = await iotService.provisionDevice(
      request.authUser!,
      request.body,
      request.ip || null,
    );
    return reply.status(201).send(provisioned);
  });

  app.get('/api/iot/devices', { preHandler: [requireAuth] }, async (request, reply) => {
    const query = (request.query ?? {}) as { vessel_id?: string; status?: string };
    const items = await iotService.listDevices(request.authUser!, query);
    return reply.status(200).send({ items, total: items.length });
  });

  app.get('/api/iot/devices/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const device = await iotService.getDevice(request.authUser!, id);
    return reply.status(200).send(device);
  });

  app.post('/api/iot/devices/:id/revoke', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const device = await iotService.revokeDevice(
      request.authUser!,
      id,
      request.body,
      request.ip || null,
    );
    return reply.status(200).send(device);
  });

  // Authentifié exclusivement par HMAC-SHA256 canonique (OPERATEUR_IOT)
  app.post('/api/iot/telemetry', async (request, reply) => {
    const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}), 'utf8');
    const pathOnly = (request.url.split('?')[0] ?? '/api/iot/telemetry').replace(/\/+$/, '');

    const { device, timestamp } = await iotService.verifyHmacRequest({
      deviceId: singleHeader(request.headers['x-device-id']),
      timestampHeader: singleHeader(request.headers['x-device-timestamp']),
      signatureHeader: singleHeader(request.headers['x-device-signature']),
      method: 'POST',
      path: pathOnly,
      rawBody,
    });

    const telemetry = await iotService.ingestTelemetry(device, timestamp, request.body, 'HTTP');
    return reply.status(201).send(telemetry);
  });

  if (sosService) {
    // SOS matériel IoT authentifié exclusivement par HMAC-SHA256 canonique (OPERATEUR_IOT)
    app.post('/api/iot/sos', async (request, reply) => {
      const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}), 'utf8');
      const pathOnly = (request.url.split('?')[0] ?? '/api/iot/sos').replace(/\/+$/, '');

      const { device } = await iotService.verifyHmacRequest({
        deviceId: singleHeader(request.headers['x-device-id']),
        timestampHeader: singleHeader(request.headers['x-device-timestamp']),
        signatureHeader: singleHeader(request.headers['x-device-signature']),
        method: 'POST',
        path: pathOnly,
        rawBody,
      });

      const sos = await sosService.createIotSos(device, request.body, request.ip || null);
      return reply.status(201).send(sos);
    });
  }

  if (lotService) {
    // Sonde chaîne du froid IoT authentifiée par HMAC-SHA256 canonique (OPERATEUR_IOT)
    app.post('/api/iot/cold-chain', async (request, reply) => {
      const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}), 'utf8');
      const pathOnly = (request.url.split('?')[0] ?? '/api/iot/cold-chain').replace(/\/+$/, '');

      const { device } = await iotService.verifyHmacRequest({
        deviceId: singleHeader(request.headers['x-device-id']),
        timestampHeader: singleHeader(request.headers['x-device-timestamp']),
        signatureHeader: singleHeader(request.headers['x-device-signature']),
        method: 'POST',
        path: pathOnly,
        rawBody,
      });

      const reading = await lotService.recordColdChainIot(
        device,
        request.body,
        'HTTP',
        request.ip || null,
      );
      return reply.status(201).send(reading);
    });
  }
}
