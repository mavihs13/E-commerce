# The API as a container, for hosts other than Render (Railway, Fly.io, a VPS...).
# Build: docker build -t z-collections-api Backend
# Run:   docker run --env-file Backend/.env -e NODE_ENV=production -p 4004:4004 z-collections-api
FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /app

# Dependencies first, so they are only reinstalled when the lockfile changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

# Run as the image's unprivileged user, not root
USER node
EXPOSE 4004

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:' + (process.env.PORT || 4004) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node", "Server.js"]
