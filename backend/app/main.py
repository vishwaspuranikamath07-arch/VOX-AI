import asyncio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Routes
from app.routes.chat import router as chat_router
from app.routes.health import router as health_router
from app.routes.voice import router as voice_router

# Optional: import Gemini for warmup
from app.llm.gemini_service import GeminiService


app = FastAPI(
    title="VOX AI Backend",
    description="Emotionally Intelligent Voice Assistant",
    version="1.0.0"
)

# -----------------------------
# CORS (Allow frontend access)
# -----------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # In production restrict to frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -----------------------------
# Include Routes
# -----------------------------
app.include_router(chat_router)
app.include_router(health_router)
app.include_router(voice_router)

# -----------------------------
# Root Endpoint
# -----------------------------
@app.get("/")
def root():
    return {"message": "VOX AI Backend Running"}


async def warmup_llm_task():
    try:
        gemini = GeminiService()
        if asyncio.iscoroutinefunction(gemini.generate_response):
            await gemini.generate_response("Hello")
        else:
            await asyncio.to_thread(gemini.generate_response, "Hello")
        print("Gemini warmup complete")
    except Exception as e:
        print("Warmup failed:", e)


@app.on_event("startup")
async def startup_tasks():
    # Keep startup non-blocking so health checks succeed immediately.
    asyncio.create_task(warmup_llm_task())
