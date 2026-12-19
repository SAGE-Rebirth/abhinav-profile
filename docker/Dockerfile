# One image for every Node task: dev server, build, lint, unit tests, GitHub sync.
FROM node:26-trixie-slim
ENV ASTRO_TELEMETRY_DISABLED=1 npm_config_update_notifier=false
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
