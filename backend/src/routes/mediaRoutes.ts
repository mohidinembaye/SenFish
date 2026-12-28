import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { parseMultipartFormData } from '../adapters/mediaStorage.js';
import { Errors } from '../domain/errors.js';
import type { MediaService } from '../services/mediaService.js';

export function registerMediaRoutes(
  app: FastifyInstance,
  mediaService: MediaService,
  requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>,
): void {
  // Upload sécurisé multipart/form-data (ou JSON base64 en fallback)
  app.post('/api/media/upload', { preHandler: [requireAuth] }, async (request, reply) => {
    const contentType = String(request.headers['content-type'] ?? '');

    if (contentType.toLowerCase().includes('multipart/form-data')) {
      const raw = Buffer.isBuffer(request.body)
        ? request.body
        : (request.rawBody ?? Buffer.alloc(0));
      const parsed = parseMultipartFormData(contentType, raw);
      if (!parsed || !parsed.file) {
        throw Errors.badRequest(
          'INVALID_MULTIPART_PAYLOAD',
          'Requête multipart/form-data invalide ou champ "file" manquant.',
        );
      }
      const bucket = parsed.fields.bucket ?? '';
      const dto = await mediaService.uploadMedia(
        request.authUser!,
        {
          bucket,
          mimeType: parsed.file.contentType,
          data: parsed.file.content,
        },
        request.ip || null,
      );
      return reply.status(201).send(dto);
    }

    // Fallback JSON base64 contrôlé
    const body = (request.body ?? {}) as {
      bucket?: string;
      mime_type?: string;
      content_base64?: string;
    };
    if (
      typeof body.bucket !== 'string' ||
      typeof body.mime_type !== 'string' ||
      typeof body.content_base64 !== 'string'
    ) {
      throw Errors.badRequest(
        'INVALID_MEDIA_UPLOAD_PAYLOAD',
        'Attendu multipart/form-data (bucket, file) ou JSON (bucket, mime_type, content_base64).',
      );
    }
    const dto = await mediaService.uploadMedia(
      request.authUser!,
      {
        bucket: body.bucket,
        mimeType: body.mime_type,
        data: Buffer.from(body.content_base64, 'base64'),
      },
      request.ip || null,
    );
    return reply.status(201).send(dto);
  });

  // Proxy backend RBAC/ABAC avec nosniff & CSP sandbox (RM-06)
  app.get('/api/media/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { asset, data } = await mediaService.getMediaContent(request.authUser!, id);
    reply.header('Content-Type', asset.mimeType);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Content-Security-Policy', "default-src 'none'; sandbox");
    reply.header('Content-Disposition', `inline; filename="${asset.objectKey}"`);
    return reply.status(200).send(data);
  });

  // Proxy public dédié photo de capture uniquement (sans PII ni certificat)
  app.get('/api/public/media/:lotCode/photo', async (request, reply) => {
    const { lotCode } = request.params as { lotCode: string };
    const { asset, data } = await mediaService.getPublicLotPhoto(lotCode);
    reply.header('Content-Type', asset.mimeType);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Content-Security-Policy', "default-src 'none'; sandbox");
    reply.header('Cache-Control', 'public, max-age=300');
    return reply.status(200).send(data);
  });
}
