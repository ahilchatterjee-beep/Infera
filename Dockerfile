FROM python:3.12.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 LLM_DEVICE=cpu \
    HF_HOME=/home/inference/cache OMP_NUM_THREADS=2
WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu \
    && python -m pip install --no-cache-dir -r requirements.txt \
    && python -m pip check \
    && useradd --create-home --uid 10001 inference \
    && install -d -o inference -g inference /home/inference/cache
COPY engine/ engine/
COPY server/ server/
USER inference
EXPOSE 8000
HEALTHCHECK --start-period=180s --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health',timeout=3)"
CMD ["python", "-m", "uvicorn", "server.app:app", "--host", "0.0.0.0", "--port", "8000"]
