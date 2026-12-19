# Competitive Intelligence Agent

An offline-first Competitive Intelligence Agent that ingests competitor signals, stores timestamped memories in Hindsight, compares a 7-day stateless baseline with six-month cumulative context, and presents the result in a zero-build vanilla web UI.

## Architecture

```mermaid
flowchart LR
    U[Browser / Signal Room] -->|GET / and /static/*| API[FastAPI API]
    U -->|POST /api/*| API
    API --> ING[Fixture / Kaggle Ingestion]
    ING --> SIG[CompetitorSignal schemas]
    SIG --> RET[Retainer: tags + historical timestamp]
    RET --> HS[Hindsight Cloud or Dry-Run Memory]
    API --> BASE[7-Day Baseline]
    API --> AGENT[CI Agent]
    AGENT -->|recall + reflect| HS
    AGENT --> LLM[OpenAI-Compatible LLM]
    BASE --> PAY[Comparison Payload]
    AGENT --> PAY
    PAY --> U
```

## Signal and memory flow

```mermaid
sequenceDiagram
    participant User
    participant UI as Signal Room
    participant API as FastAPI
    participant Loader
    participant Memory as Hindsight
    participant Agent as CI Agent

    User->>UI: Replay Month 1 → 6
    UI->>API: POST /api/replay-fixture
    API->>Loader: Load and sort historical events
    Loader->>Memory: retain(content, timestamp, tags)
    Memory-->>API: Retention result
    API-->>UI: stage_trace + monthly_series
    User->>UI: Compare competitor
    UI->>API: POST /api/compare
    API->>Agent: Build weekly baseline
    Agent->>Memory: recall with trajectory query
    Agent->>Memory: reflect with synthesis query
    Agent-->>API: Executive brief and counter-moves
    API-->>UI: Without vs With Hindsight comparison
```

## Repository layout

```text
.
├── data/
│   ├── fixtures/six_month_competitors.json
│   └── kaggle/                       # Raw CSV data; kept in the repository
├── src/
│   ├── agent/
│   │   ├── baseline.py               # Stateless seven-day comparison
│   │   ├── ci_agent.py               # Recall, reflect, and brief generation
│   │   └── llm.py                    # OpenAI-compatible JSON chat client
│   ├── api/main.py                   # FastAPI routes and static serving
│   ├── ingestion/
│   │   ├── loader.py                 # JSON fixture replay
│   │   └── kaggle_loader.py          # Raw CSV auto-detection and normalization
│   ├── memory/
│   │   ├── client.py                 # Hindsight SDK/HTTP wrapper + dry run
│   │   ├── retainer.py               # Bank IDs, tags, timestamps
│   │   └── analyzer.py               # Recall and reflect helpers
│   └── schemas.py                    # Pydantic request, signal, and telemetry models
├── tests/                            # Offline smoke and contract tests
├── web/                              # Zero-build HTML, CSS, and JavaScript
├── .env.example
├── Makefile
└── pyproject.toml
```

## Quick start

Requires Python 3.10 or newer.

```bash
python -m venv .venv

# Windows CMD
.venv\Scripts\activate

# PowerShell
# .venv\Scripts\Activate.ps1

python -m pip install -e .
copy .env.example .env
```

Start the API and UI:

```bash
make run-api
```

Or directly:

```bash
uvicorn src.api.main:app --reload
```

Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/).

## Environment configuration

Copy `.env.example` to `.env` and configure:

| Variable | Purpose | Offline default |
|---|---|---|
| `HINDSIGHT_BASE_URL` | Hindsight Cloud or self-hosted API URL | `https://api.hindsight.vectorize.io` |
| `HINDSIGHT_API_KEY` | Hindsight authentication token | empty |
| `HINDSIGHT_BANK_PREFIX` | Prefix for competitor memory banks | `competitive-intelligence` |
| `HINDSIGHT_DRY_RUN` | Use local in-memory fallback | `true` |
| `HINDSIGHT_LIVE_TESTS` | Opt into live Hindsight tests | `0` |
| `LLM_BASE_URL` | OpenAI-compatible chat endpoint | `http://localhost:11434/v1` |
| `LLM_API_KEY` | LLM provider key | empty |
| `LLM_MODEL` | Chat model name | `llama3.1` |

Keep `HINDSIGHT_DRY_RUN=true` for deterministic local development. Set it to `false` only after configuring a valid Hindsight API key. If no LLM key is configured, the agent uses a safe deterministic JSON fallback.

## API reference

### `GET /api/health`

Returns service health and the service name.

### `POST /api/ingest`

Loads and retains all fixture events.

### `POST /api/replay-fixture`

Replays the first one to six fixture months.

```json
{"month_limit": 6}
```

The response includes `stage_trace`, `monthly_series`, and `comparison_metrics`.

### `POST /api/compare`

Compares the seven-day baseline with six-month cumulative memory. A competitor may be supplied as a query parameter or JSON body, using either its display name or slug:

```bash
curl -X POST "http://127.0.0.1:8000/api/compare?competitor=acme-analytics"
curl -X POST http://127.0.0.1:8000/api/compare -H "Content-Type: application/json" -d "{\"competitor\":\"Acme Analytics\"}"
```

### `GET /api/evidence`

Returns evidence filtered by `competitor` and/or `signal_type`. Display names and slugs are accepted.

### `POST /api/reflect`

Runs a custom Hindsight reflection:

```json
{"competitor":"acme-analytics","query":"What changed before the pricing move?"}
```

### Static and browser routes

- `GET /` serves `web/index.html`.
- `/static/styles.css` and `/static/app.js` are served by FastAPI `StaticFiles`.
- `GET /.well-known/appspecific/com.chrome.devtools.json` returns `204 No Content` for Chrome DevTools compatibility.

## Comparison contract

The compare, replay, and reflect responses expose telemetry for the live demo:

```mermaid
flowchart TD
    T[stage_trace] --> I[ingest]
    T --> R[retain_timestamped]
    T --> C[recall_multi_strategy]
    T --> F[reflect_synthesis]
    T --> B[brief_generation]
    S[monthly_series] --> CH[Timeline chart]
    M[comparison_metrics] --> CM[Before / After chart]
    W[without_hindsight] --> WEEK[7-day card]
    H[with_hindsight] --> MEMORY[6-month card]
```

`comparison_metrics` includes context window sizes, analyzed signals, blind-spot count, grounded citation count, and an improvement summary. `monthly_series` contains per-month counts for hiring, messaging, feature, and pricing signals.

## Fixture and Kaggle replay

Replay the included JSON fixture with verification:

```bash
python -m src.cli.demo_replay --verify
```

Load the raw Kaggle CSV without editing it manually:

```bash
python -m src.cli.demo_replay --kaggle-csv "data/kaggle/ai_jobs_2026 (1).csv" --limit 100 --verify
```

The CSV loader auto-detects company, role, date, salary, funding, and industry columns, normalizes timestamps to UTC dates, and maps rows to `hiring_signal` or `messaging_shift`.

## Testing

Tests are designed to run offline by default:

```bash
pytest -v
```

The live Hindsight test is skipped unless explicitly enabled:

```bash
# Windows CMD
set HINDSIGHT_LIVE_TESTS=1 && pytest -v

# PowerShell
$env:HINDSIGHT_LIVE_TESTS="1"; pytest -v
```

## Hindsight Cloud credits and promotion

Hindsight Cloud may provide promotional or trial credits depending on the current signup campaign and account eligibility. Offers, credit amounts, expiration dates, and terms can change. Check the official Hindsight Cloud signup and billing pages for the active offer. This project does not guarantee or automatically apply credits, and its dry-run mode works without a Hindsight account.

## Make targets

```text
make run-api     Start the FastAPI server with reload
make replay      Replay the offline fixture
make test        Run pytest
```
