FROM node:24-alpine AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile
COPY apps apps
RUN pnpm build && pnpm --filter @home/api deploy --prod --legacy /out

FROM node:24-alpine
WORKDIR /app
COPY --from=build /out ./
COPY --from=build /app/apps/web/dist ./web
ENV NODE_ENV=production WEB_DIST=/app/web
CMD ["node", "dist/main.js"]
