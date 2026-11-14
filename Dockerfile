# Stage 1: build
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
# npm ci runs the postinstall script (copies the PDF.js worker into public/)
COPY scripts ./scripts
ENV CYPRESS_INSTALL_BINARY=0
# the lockfile's exact versions (npm install ignores --frozen-lockfile and may resolve newer ones)
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: runtime
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder /app/public ./public

# an unprivileged user: a compromise of the Node process is not root in the container
USER node

CMD ["npm", "run", "start"]