FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY shared/package.json ./shared/
COPY frontend/package.json ./frontend/
COPY database/package.json ./database/
COPY code-engine/package.json ./code-engine/
COPY ai-engine/package.json ./ai-engine/
COPY execution-service/package.json ./execution-service/
COPY backend/package.json ./backend/

RUN npm install --no-audit --no-fund

COPY tsconfig.base.json ./
COPY shared ./shared
COPY frontend ./frontend

RUN npm run build --workspace=@codedrishti/shared && npm run build --workspace=@codedrishti/frontend

FROM nginx:1.27-alpine
COPY docker/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
