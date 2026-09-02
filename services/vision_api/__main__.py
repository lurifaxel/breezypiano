"""Run the local vision API with ``python -m services.vision_api``."""

from .predictors import build_predictor
from .server import serve


if __name__ == "__main__":
    serve(build_predictor())
