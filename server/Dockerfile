FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
RUN useradd -r -u 10001 bar && mkdir /data && chown bar /data
USER bar
ENV BAR_DB=/data/bar.sqlite3 BAR_TRUST_PROXY=1 BAR_COOKIE_SECURE=1
EXPOSE 8000
# один процесс: лимиты запросов и одноразовые задачки proof-of-work живут в его памяти
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--no-server-header"]
