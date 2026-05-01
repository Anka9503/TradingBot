"""
Anka Trading Platform — API Server
FastAPI app + router бүртгэл + CORS
"""
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import uvicorn
import os
import logging

from database import init_db
from routers.auth_router import router as auth_router
from routers.mt5_router import router as mt5_router
from routers.trades_router import router as trades_router
from routers.journal_router import router as journal_router
from routers.reports_router import router as reports_router
from routers.bot_router import router as bot_router, set_bot

logger = logging.getLogger(__name__)

app = FastAPI(title="Anka Trading Platform API")

# ─── Routers ──────────────────────────────────────
app.include_router(auth_router)
app.include_router(mt5_router)
app.include_router(trades_router)
app.include_router(journal_router)
app.include_router(reports_router)
app.include_router(bot_router)

# ─── CORS ─────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await init_db()


# ─── Bot instance тохируулах ──────────────────────

def set_bot_instance(bot):
    set_bot(bot)


async def run_api(bot):
    set_bot_instance(bot)
    config = uvicorn.Config(app, host="0.0.0.0", port=8000, log_level="info")
    server = uvicorn.Server(config)
    await server.serve()


# ─── Dashboard static files ──────────────────────
dashboard_dist = os.path.join(os.path.dirname(__file__), "dashboard", "dist")
if os.path.exists(dashboard_dist):
    app.mount("/assets", StaticFiles(directory=os.path.join(dashboard_dist, "assets")), name="assets")

    # API prefix-үүд (catch-all-аас хамгаалах)
    API_PREFIXES = ("/auth", "/trades", "/mt5", "/reports", "/journal", "/health", "/status", "/account", "/positions", "/candles", "/logs", "/pending_signals", "/dashboard_data", "/approve", "/reject", "/docs", "/openapi.json", "/redoc", "/chat")

    @app.get("/")
    async def serve_dashboard():
        return FileResponse(os.path.join(dashboard_dist, "index.html"))

    @app.get("/{path:path}")
    async def catch_all(path: str):
        # API route бол алгасах
        if path.startswith(API_PREFIXES) or path.startswith("api"):
            return None
        file_path = os.path.join(dashboard_dist, path)
        if os.path.exists(file_path) and os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(dashboard_dist, "index.html"))


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")
