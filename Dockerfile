FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN npm ci

FROM dependencies AS build
ARG VITE_API_URL=https://api-rifqie.kece.in
ARG VITE_ADMIN_MODE=false
ARG VITE_PUBLIC_SITE_URL=https://web-rifqie.kece.in
COPY client ./client
RUN VITE_API_URL="$VITE_API_URL" VITE_ADMIN_MODE="$VITE_ADMIN_MODE" VITE_PUBLIC_SITE_URL="$VITE_PUBLIC_SITE_URL" npm run build -w client

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY --from=build /app/client/dist /usr/share/nginx/html
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
