import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .content import models as _content_models  # noqa: F401  (registers tables)
from .content.router import admin as content_admin_router
from .content.router import router as content_router
from .database import Base, engine
from .payments_routes import router as payments_router
from .ticketing import models as _ticketing_models  # noqa: F401
from .ticketing.router import router as ticketing_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Creates missing tables. Use migrations (Alembic) once there is production data.
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="VYN API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("VYN_CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ticketing_router)
app.include_router(content_router)
app.include_router(content_admin_router)
app.include_router(payments_router)
