# ==============================================================================
# SenFish Backend — Multi-stage Dockerfile (Node.js 22 Alpine, non-root)
# ==============================================================================

FROM node:22-alpine AS builder
WORKDIR /app

# Dépendances reproductibles
COPY package.json package-lock.json ./
RUN npm ci

# Sources et compilation TypeScript
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && cp -r src/db/migrations dist/db/migrations

# ==============================================================================
# Image d'exécution minimale et durcie
# ==============================================================================
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder --chown=node:node /app/dist ./dist

# Utilisateur non-root intégré à l'image Node Alpine
USER node

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || '3000') + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/server.js"]
