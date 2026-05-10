# Production image: small, non-root, run as a stdio MCP server.
FROM node:20-alpine AS base
WORKDIR /app

# Cache deps separately from source.
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts

# Source
COPY src ./src
COPY blender ./blender
COPY examples ./examples
COPY README.md LICENSE ./

# Run as a non-root user. Blender bridge is reached over the network so we
# don't need any GPU/X11 access here.
RUN addgroup -S mcp && adduser -S mcp -G mcp \
    && chown -R mcp:mcp /app
USER mcp

# Sensible defaults — override in docker-compose / `docker run -e ...`
ENV NODE_ENV=production \
    LOG_FORMAT=json \
    LOG_LEVEL=info \
    BLENDER_BRIDGE_HOST=host.docker.internal \
    BLENDER_BRIDGE_PORT=9876 \
    BLENDER_BRIDGE_PATH=/mcp

# stdio is how MCP clients talk to us; nothing is exposed over TCP.
ENTRYPOINT ["node", "src/server.js"]
