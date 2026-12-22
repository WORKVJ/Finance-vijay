# One container with the API and the built app. Used by Render (render.yaml),
# and works on any host that runs Docker.

# 1. Build the React app.
FROM node:22-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2. The Python server, which also serves the built app.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt ./
RUN pip install -r requirements.txt
COPY backend/app backend/app
COPY --from=web /app/frontend/dist frontend/dist

WORKDIR /app/backend
RUN useradd --create-home paisa && mkdir -p data && chown paisa data
USER paisa
EXPOSE 8000
# Render passes the port in $PORT and ends HTTPS at its proxy.
CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips="*"
