# ═══ TradingBot Backend ═══
FROM python:3.12-slim

WORKDIR /app

# System dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy project files
COPY *.py ./
COPY *.joblib ./
COPY *.json ./
COPY *.txt ./
COPY *.csv ./
COPY routers/ ./routers/
COPY indicators/ ./indicators/
COPY dashboard/dist/ ./dashboard/dist/

# FastAPI port
EXPOSE 8000

# Run Bot + API server together
CMD ["python", "trading_bot.py"]
