import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../domain/errors.js';

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | AppError, request: FastifyRequest, reply: FastifyReply) => {
    if (error instanceof AppError) {
      if (error.allowHeader) {
        reply.header('Allow', error.allowHeader);
      }
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
          request_id: request.id,
        },
      });
    }

    const statusCode =
      typeof (error as FastifyError).statusCode === 'number' &&
      (error as FastifyError).statusCode! >= 400 &&
      (error as FastifyError).statusCode! < 600
        ? (error as FastifyError).statusCode!
        : 500;

    if (statusCode === 400) {
      return reply.status(400).send({
        error: {
          code: 'BAD_REQUEST',
          message: 'Corps de requête JSON invalide.',
          details: {},
          request_id: request.id,
        },
      });
    }

    request.log.error({ err: error.message, requestId: request.id }, 'Unhandled server error');
    return reply.status(statusCode).send({
      error: {
        code: statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR',
        message: statusCode === 500 ? 'Erreur interne du serveur.' : error.message,
        details: {},
        request_id: request.id,
      },
    });
  });

  app.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply) => {
    return reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: 'Route introuvable.',
        details: {},
        request_id: request.id,
      },
    });
  });
}
