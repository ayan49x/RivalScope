run-api:
	uvicorn src.main:app --reload

replay:
	python replay.py

test:
	pytest

