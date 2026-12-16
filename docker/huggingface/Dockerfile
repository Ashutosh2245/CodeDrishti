FROM eclipse-temurin:21-jdk-jammy AS base

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    nginx \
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
COPY package.json ./
COPY shared/package.json ./shared/
COPY database/package.json ./database/
COPY code-engine/package.json ./code-engine/
COPY ai-engine/package.json ./ai-engine/
COPY execution-service/package.json ./execution-service/
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

# Install with devDependencies included so TypeScript, Vite, and Prisma CLI are available
RUN npm install --include=dev --no-audit --no-fund

COPY tsconfig.base.json ./
COPY shared ./shared
COPY database ./database
COPY code-engine ./code-engine
COPY ai-engine ./ai-engine
COPY execution-service ./execution-service
COPY backend ./backend
COPY frontend ./frontend

RUN npm run generate --workspace=@codedrishti/database \
  && npm run build --workspace=@codedrishti/shared \
  && npm run build --workspace=@codedrishti/database \
  && npm run build --workspace=@codedrishti/code-engine \
  && npm run build --workspace=@codedrishti/ai-engine \
  && npm run build --workspace=@codedrishti/execution-service \
  && npm run build --workspace=@codedrishti/backend \
  && VITE_API_URL=/api npm run build --workspace=@codedrishti/frontend

COPY docker/huggingface/nginx.conf /etc/nginx/sites-available/default
COPY docker/huggingface/start.sh /app/start.sh
RUN sed -i 's/\r$//' /app/start.sh && chmod +x /app/start.sh

ENV NODE_ENV=production
ENV PORT=4000
ENV EXECUTION_MODE=local-restricted
ENV COOKIE_SECURE=true
ENV COOKIE_SAME_SITE=lax

# Hugging Face Spaces listens on port 7860
EXPOSE 7860

CMD ["/app/start.sh"]
