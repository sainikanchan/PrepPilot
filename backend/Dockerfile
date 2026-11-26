# PrepPilot backend image: FastAPI served by gunicorn.
FROM python:3.12-slim

WORKDIR /app

# spaCy 3.8.3 publishes no manylinux aarch64 wheel, so on arm64 hosts it
# compiles from source. Build tools are installed only for the pip step and
# removed afterwards to keep the image lean.
RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && python -m spacy download en_core_web_md \
    && apt-get purge -y --auto-remove build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY . .

ENV APP_ENV=production \
    PORT=8000

EXPOSE 8000

# Apply migrations, then serve. gunicorn_conf.py reads PORT/WEB_CONCURRENCY.
CMD ["sh", "-c", "alembic upgrade head && gunicorn -c gunicorn_conf.py app.main:app"]
