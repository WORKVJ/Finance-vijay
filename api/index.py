"""Vercel entry point: every /api/* request runs the FastAPI app in backend/.

The React app is built to frontend/dist and served by Vercel itself (see vercel.json).
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.main import app, prepare  # noqa: E402

# Serverless functions may not run FastAPI's start-up hook, so set up the database here.
prepare()

__all__ = ["app"]
