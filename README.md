# Competitive Intelligence Agent

Offline-first competitive intelligence demo with FastAPI, Hindsight memory, a vanilla web UI, and fixture/Kaggle ingestion.

## Setup

Requires Python 3.10+.

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
python -m pip install -e .
cp .env.example .env  # PowerShell: Copy-Item .env.example .env
```

Run the API and UI:

```bash
make run-api
# or: uvicorn src.api.main:app --reload
```

Open `http://127.0.0.1:8000/`. Run tests with `pytest -v`.

## Environment

Copy `.env.example` to `.env`. For offline development, keep `HINDSIGHT_DRY_RUN=true`; no external service is contacted. For Hindsight Cloud, set `HINDSIGHT_BASE_URL`, `HINDSIGHT_API_KEY`, and `HINDSIGHT_DRY_RUN=false`. Set `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` for optional OpenAI-compatible reasoning. Live tests remain opt-in with `HINDSIGHT_LIVE_TESTS=1`.

## Replay data

Replay the included six-month JSON fixture:

```bash
python -m src.cli.demo_replay --verify
```

Ingest the raw Kaggle CSV without editing it:

```bash
python -m src.cli.demo_replay --kaggle-csv "data/kaggle/ai_jobs_2026 (1).csv" --limit 100 --verify
```

The loader auto-detects role, company/industry, date, salary, and funding columns and normalizes dates.

## Hindsight Cloud promo and credits

Hindsight Cloud may offer promotional credits or trial credits depending on the current signup campaign and account eligibility. Check the official Hindsight Cloud signup and billing pages for the active offer; credits and terms can change. This repository does not assume, guarantee, or automatically apply any promotion. The app remains fully runnable in dry-run mode without cloud credits.
