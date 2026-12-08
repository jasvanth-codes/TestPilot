FROM mcr.microsoft.com/playwright/python:v1.51.0-noble

# Install Node.js 20 LTS
RUN apt-get update && apt-get install -y curl ca-certificates gnupg \
  && mkdir -p /etc/apt/keyrings \
  && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
  && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_20.x nodistro main" > /etc/apt/sources.list.d/nodesource.list \
  && apt-get update && apt-get install -y nodejs \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python engine dependencies pinned to image Chromium binary
COPY apps/engine/requirements.txt ./apps/engine/requirements.txt
RUN pip install --no-cache-dir -r ./apps/engine/requirements.txt \
  && pip install --no-cache-dir --force-reinstall playwright==1.51.0

# Install Backend Node dependencies
COPY apps/backend/package*.json ./apps/backend/
RUN cd ./apps/backend && npm install --omit=dev

# Copy backend & engine source
COPY apps/backend ./apps/backend
COPY apps/engine ./apps/engine
RUN mkdir -p /app/apps/engine/reports /app/apps/engine/screenshots/baselines

ENV NODE_ENV=production
ENV PORT=5000
ENV PYTHON_PATH=python3
ENV ENGINE_DIR=/app/apps/engine

EXPOSE 5000
CMD ["node", "apps/backend/server.js"]
