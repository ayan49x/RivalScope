run-api:
	uvicorn src.api.main:app --reload

replay:
	python -m src.cli.demo_replay

test:
	pytest

