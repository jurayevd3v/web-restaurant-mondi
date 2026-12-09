# 1. Build
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# 2. Production image (root bo'lmagan foydalanuvchi bilan)
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY package*.json ./
RUN mkdir -p /app/uploads && chown -R node:node /app
USER node
EXPOSE 9999
CMD ["node", "dist/main.js"]
