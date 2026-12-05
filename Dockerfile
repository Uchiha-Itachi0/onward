# Onward: one container serves the API, the WebSocket and the built web app.
# Build:  docker build -t onward .
# Run:    docker run -p 8080:8080 -e GEMINI_API_KEY=... onward

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production PORT=8080 WEB_DIST=/app/web/dist DB_PATH=/tmp/onward.db
WORKDIR /app
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/web/dist ./web/dist
USER node
EXPOSE 8080
CMD ["node", "--disable-warning=ExperimentalWarning", "server/dist/server.mjs"]
