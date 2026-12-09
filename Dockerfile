FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN npm install
COPY . .
RUN npm run lint && npm run build

FROM nginx:1.27-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

FROM node:22-bookworm-slim AS relayer
WORKDIR /app
ENV NODE_ENV=production
COPY package.json bun.lock ./
RUN npm install --omit=dev
COPY server ./server
COPY tsconfig.json ./tsconfig.json
EXPOSE 8787
CMD ["node", "--import", "tsx", "server/relayer.ts"]
