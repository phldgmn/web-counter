FROM oven/bun:1-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1-slim AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:1-slim
WORKDIR /app
ENV NODE_ENV=production DB_PATH=/data/wildlife.db STATIC_DIR=/app/dist/web PORT=3000
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist/web ./dist/web
COPY server ./server
COPY shared ./shared
COPY package.json ./
RUN mkdir /data && chown bun:bun /data
USER bun
EXPOSE 3000
CMD ["bun","server/index.ts"]
