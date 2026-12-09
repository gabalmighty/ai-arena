# Node 22 on Debian bookworm slim. A patch-exact tag is used instead of
# "latest"; pin by digest for reproducible production builds.
FROM node:22.16.0-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

# Dependency manifests first so the install layer caches independently of source.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Application files after dependencies.
COPY . .

# The node image ships an unprivileged "node" user (uid 1000).
USER node

EXPOSE 3000

# Preserved startup command from the starter.
CMD ["node", "server.js"]
