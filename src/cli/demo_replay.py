import argparse
from pathlib import Path
from src.ingestion.loader import ingest_months
from src.ingestion.kaggle_loader import load_kaggle_signals
from src.memory.retainer import retain_signal
from src.memory.analyzer import reflect_trajectory
from src.memory.client import HindsightClient

def main() -> None:
    parser = argparse.ArgumentParser(description="Replay competitive intelligence signals.")
    parser.add_argument("--kaggle-csv", type=Path)
    parser.add_argument("--limit", type=int, default=100)
    args = parser.parse_args()
    client = HindsightClient()
    events = load_kaggle_signals(args.kaggle_csv, args.limit) if args.kaggle_csv else list(ingest_months(client=client))
    if args.kaggle_csv:
        for event in events:
            retain_signal(event, client)
    print(f"Replayed {len(events)} events sequentially across Months 1-6.")
    for competitor in sorted({event.competitor for event in events}):
        print(f"\n{competitor}: {reflect_trajectory(competitor, client)['reflection']}")

if __name__ == "__main__":
    main()

