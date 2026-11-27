# Scan server image for Railway. Built from the repository root:
#   docker build -f worker/Dockerfile .
FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts && npm cache clean --force

# Git, to read commit history for deleted keys (read-only clone).
# Chromium for the live site check, plus the system libraries it needs.
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && npx playwright install --with-deps --only-shell chromium \
 && chmod -R a+rx /ms-playwright \
 && rm -rf /var/lib/apt/lists/*

COPY tsconfig.json ./
COPY src ./src
COPY worker ./worker

# Run as the unprivileged "node" user, not root.
USER node
CMD ["npx", "tsx", "--conditions=react-server", "worker/index.ts"]
