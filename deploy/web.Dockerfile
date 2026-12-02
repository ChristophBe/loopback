FROM node:24 AS dev
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app
CMD ["sh", "-c", "pnpm install --frozen-lockfile && pnpm run dev"]

FROM dev AS build
COPY web .
RUN pnpm install --frozen-lockfile && pnpm exec vite build

FROM nginxinc/nginx-unprivileged:1.28-alpine AS prod
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
