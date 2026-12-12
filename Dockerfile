# Stage 1: Build existing React frontend (client/)
FROM node:22-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# Stage 2: Build & run existing Express + Prisma 7 backend (server/)
FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app/server

COPY server/package*.json ./
RUN npm install

COPY server/ ./
COPY --from=client-builder /app/client/dist /app/client/dist

# Generate Prisma 7 client inside server/src/generated/prisma
RUN npx prisma generate

# Fix Windows CRLF line endings & make entrypoint executable
RUN sed -i 's/\r$//' ./docker-entrypoint.sh && chmod +x ./docker-entrypoint.sh

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

ENTRYPOINT ["./docker-entrypoint.sh"]