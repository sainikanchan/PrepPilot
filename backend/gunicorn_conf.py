"""Gunicorn production configuration.

Run from backend/: gunicorn -c gunicorn_conf.py app.main:app
"""

import os

bind = f"0.0.0.0:{os.getenv('PORT', '8000')}"
workers = int(os.getenv("WEB_CONCURRENCY", "2"))
# FastAPI is ASGI: serve it with uvicorn workers, not gunicorn's sync WSGI
# worker (which returns 500 for every request).
worker_class = "uvicorn.workers.UvicornWorker"
timeout = int(os.getenv("GUNICORN_TIMEOUT", "60"))
keepalive = 5
accesslog = "-"
errorlog = "-"
loglevel = os.getenv("LOG_LEVEL", "info").lower()
# Recycle workers periodically to bound memory growth (spaCy models).
max_requests = int(os.getenv("GUNICORN_MAX_REQUESTS", "1000"))
max_requests_jitter = 50
