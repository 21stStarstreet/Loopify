from app.evaluate import run


def test_labeled_benchmark_on_tfidf_backend(capsys):
    # Regression guard for the TF-IDF calibration (see app/evaluate.py).
    assert run(wait_for_model_seconds=0) == 1.0
