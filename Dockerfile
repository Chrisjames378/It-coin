FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run lint && npm run build

FROM nginx:1.27-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

FROM node:22-bookworm-slim AS relayer
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci
COPY server ./server
COPY tsconfig.json ./tsconfig.json
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=8s --start-period=45s --retries=3 CMD node -e "const p=process.env.PORT||process.env.RELAYER_PORT||8787; fetch('http://127.0.0.1:'+p+'/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--import", "tsx", "server/relayer.ts"]
