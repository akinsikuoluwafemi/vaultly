# 1. Install everything and compile
FROM node:24-alpine AS build
WORKDIR /repo
RUN npm install -g pnpm@10.28.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY auth-server/package.json auth-server/
COPY my-app/package.json my-app/
RUN pnpm install --frozen-lockfile --filter auth-server
COPY auth-server auth-server
RUN pnpm --filter auth-server build
RUN pnpm --filter auth-server deploy --legacy --prod /out

# 2. Ship only what runs
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./
COPY --from=build /repo/auth-server/dist ./dist
USER node
EXPOSE 4000
CMD ["node", "dist/index.js"]