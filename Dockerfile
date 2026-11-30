FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY server.js index.html ./
COPY css ./css
COPY js ./js
COPY lib ./lib

EXPOSE 3000
USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:3000/api/status || exit 1

CMD ["node", "server.js"]
