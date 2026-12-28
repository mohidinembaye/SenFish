import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import { z } from 'zod';
import { Errors } from '../domain/errors.js';
import { USER_ROLES } from '../domain/types.js';
import { requireRoles } from '../plugins/authGuard.js';
import type { AdminService } from '../services/adminService.js';

const updateRoleSchema = z.object({
  role: z.enum(USER_ROLES),
});

const updateStatusSchema = z.object({
  is_active: z.boolean(),
});

const updateThresholdSchema = z.object({
  value: z.number().finite(),
});

export function registerAdminRoutes(
  app: FastifyInstance,
  adminService: AdminService,
  requireAuth: preHandlerAsyncHookHandler,
): void {
  app.get(
    '/api/admin/users',
    { preHandler: [requireAuth, requireRoles(['ADMIN'])] },
    async (_request, reply) => {
      const users = await adminService.listUsers();
      return reply.status(200).send({ users });
    },
  );

  app.patch(
    '/api/admin/users/:id/role',
    { preHandler: [requireAuth, requireRoles(['ADMIN'])] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = updateRoleSchema.safeParse(request.body);
      if (!parsed.success) {
        throw Errors.badRequest(
          'VALIDATION_ERROR',
          'Rôle utilisateur invalide.',
          parsed.error.flatten().fieldErrors,
        );
      }

      const updated = await adminService.updateUserRole(request.authUser!, id, parsed.data.role, {
        method: request.method,
        path: `/api/admin/users/${id}/role`,
        ip: request.ip ?? null,
      });

      return reply.status(200).send({ user: updated });
    },
  );

  app.patch(
    '/api/admin/users/:id/status',
    { preHandler: [requireAuth, requireRoles(['ADMIN'])] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = updateStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        throw Errors.badRequest(
          'VALIDATION_ERROR',
          'Statut is_active invalide.',
          parsed.error.flatten().fieldErrors,
        );
      }

      const updated = await adminService.updateUserStatus(
        request.authUser!,
        id,
        parsed.data.is_active,
        {
          method: request.method,
          path: `/api/admin/users/${id}/status`,
          ip: request.ip ?? null,
        },
      );

      return reply.status(200).send({ user: updated });
    },
  );

  app.get(
    '/api/admin/thresholds',
    { preHandler: [requireAuth, requireRoles(['ADMIN'])] },
    async (_request, reply) => {
      const thresholds = await adminService.listThresholds();
      return reply.status(200).send({ thresholds });
    },
  );

  app.put(
    '/api/admin/thresholds/:key',
    { preHandler: [requireAuth, requireRoles(['ADMIN'])] },
    async (request, reply) => {
      const { key } = request.params as { key: string };
      const parsed = updateThresholdSchema.safeParse(request.body);
      if (!parsed.success) {
        throw Errors.badRequest(
          'VALIDATION_ERROR',
          'La valeur numérique "value" du seuil est obligatoire.',
          parsed.error.flatten().fieldErrors,
        );
      }

      const updated = await adminService.updateThreshold(request.authUser!, key, parsed.data.value, {
        method: request.method,
        path: `/api/admin/thresholds/${key}`,
        ip: request.ip ?? null,
      });

      return reply.status(200).send({ threshold: updated });
    },
  );
}
