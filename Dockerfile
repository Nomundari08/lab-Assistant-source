# Лаб Ассистент вэб сервер
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV DATA_DIR=/app/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY public ./public
RUN test -s /app/public/index.html || (echo "Required frontend file is missing: /app/public/index.html" >&2; exit 1)
RUN mkdir -p /app/data && chown node:node /app/data
EXPOSE 3000
USER node
CMD ["node", "--no-warnings=ExperimentalWarning", "server/index.js"]
