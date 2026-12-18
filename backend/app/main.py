"""Loopify API entrypoint."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app.matching import similarity_backend, start_embedder_warmup
from app.routers import businesses, materials, needs, matches

Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Load (and on first run, download) the embedding model in the
    # background; requests are served with the TF-IDF backend until then.
    start_embedder_warmup()
    yield


app = FastAPI(
    lifespan=lifespan,
    title="Loopify API",
    description=(
        "Matches a business's waste or surplus material with other "
        "businesses that can reuse it, and estimates the transport cost, "
        "disposal cost avoided, and CO2e saved for each match."
    ),
    version="0.1.0",
)

# Permissive CORS for the hackathon frontend (runs on a different dev port).
# Fine for a demo; would be scoped to a specific origin in a production
# deployment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(businesses.router)
app.include_router(materials.router)
app.include_router(needs.router)
app.include_router(matches.router)


@app.get("/health")
def health():
    return {"status": "ok", "similarity_backend": similarity_backend()}
