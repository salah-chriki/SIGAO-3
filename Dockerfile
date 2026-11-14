# Stage 1: build
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
# npm ci runs the postinstall script (copies the PDF.js worker into public/)
COPY scripts ./scripts
ENV CYPRESS_INSTALL_BINARY=0
# the lockfile's exact versions (npm install ignores --frozen-lockfile and may resolve newer ones)
RUN npm ci
COPY . .
# The API's address is written into the build (the /api/* rewrite in next.config.ts): it must be the address the
# container will be started with. No default: a build for the wrong API fails here, not in production.
ARG API_URL
RUN test -n "$API_URL" || (echo "Build argument API_URL is required, e.g. --build-arg API_URL=http://sigao-api:5010/api" && exit 1)
ENV API_URL=$API_URL
RUN npm run build

# Stage 2: runtime
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder /app/public ./public

# the same address as the build; src/instrumentation.ts refuses to start on a mismatch
ARG API_URL
ENV API_URL=$API_URL

# an unprivileged user: a compromise of the Node process is not root in the container
USER node
EXPOSE 3000

# liveness of the Next.js server itself (the API and the database have their own probes: /api/health?deep=1)
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "run", "start"]
