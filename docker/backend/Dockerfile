FROM eclipse-temurin:21-jdk-jammy AS base

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    g++ \
    gdb \
    curl \
    ca-certificates \
    gnupg \
  && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
  && apt-get install -y --no-install-recommends nodejs \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json* ./
COPY shared/package.json ./shared/
COPY database/package.json ./database/
COPY code-engine/package.json ./code-engine/
COPY ai-engine/package.json ./ai-engine/
COPY execution-service/package.json ./execution-service/
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm install --no-audit --no-fund

COPY tsconfig.base.json ./
COPY shared ./shared
COPY database ./database
COPY code-engine ./code-engine
COPY ai-engine ./ai-engine
COPY execution-service ./execution-service
COPY backend ./backend

RUN npm run generate --workspace=@codedrishti/database \
  && npm run build --workspace=@codedrishti/shared \
  && npm run build --workspace=@codedrishti/database \
  && npm run build --workspace=@codedrishti/code-engine \
  && npm run build --workspace=@codedrishti/ai-engine \
  && npm run build --workspace=@codedrishti/execution-service \
  && npm run build --workspace=@codedrishti/backend

EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD node -e "fetch('http://localhost:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "npx prisma migrate deploy --schema=database/prisma/schema.prisma && node backend/dist/server.js"]
