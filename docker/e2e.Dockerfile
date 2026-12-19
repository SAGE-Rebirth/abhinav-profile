# Same dependencies on the Playwright image, which carries matching browsers.
FROM mcr.microsoft.com/playwright:v1.66.1-noble
ENV ASTRO_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
# Used only by scripts/lighthouse.ts, so it stays out of package.json.
RUN npm install -g --no-audit --no-fund lighthouse@13.9.1
