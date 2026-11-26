# Scan server image for Railway. Built from the repository root:
#   docker build -f worker/Dockerfile .
FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts && npm cache clean --force

COPY tsconfig.json ./
COPY src ./src
COPY worker ./worker

# Run as the unprivileged "node" user, not root.
USER node
CMD ["npx", "tsx", "--conditions=react-server", "worker/index.ts"]
