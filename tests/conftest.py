"""Make the src-layout package importable in a checkout without packaging metadata."""

import sys
from pathlib import Path


SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))
