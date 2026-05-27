import time
import asyncio
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional

from app.llm.gemini_service import GeminiService
from app.router.intent_router import IntentRouter
from app.cache.response_cache import ResponseCache
from app.emotion.emotion_service import EmotionService
from app.memory.session_memory import SessionMemory

router = APIRouter()

gemini = GeminiService()
intent_router = IntentRouter()
emotion_service = EmotionService()
cache = ResponseCache()

# In-memory dictionary to store session memories
session_memories: dict[str, SessionMemory] = {}

def get_session_memory(session_id: str) -> SessionMemory:
    if session_id not in session_memories:
        session_memories[session_id] = SessionMemory()
    return session_memories[session_id]

class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = "default"

@router.post("/chat")
async def chat_endpoint(data: ChatRequest):
    start_time = time.perf_counter()
    user_message = data.message.strip()
    session_id = data.session_id or "default"
    
    if not user_message:
        return {
            "response": "Please say or type something.",
            "emotion": "neutral",
            "crisis": False,
            "latency_ms": 0,
            "tool": None
        }

    # 1. Detect Emotion & Check Crisis
    detected_emotion = emotion_service.detect_emotion(user_message)
    is_crisis = (detected_emotion == "crisis")

    # If it is crisis, respond with safety response immediately
    if is_crisis:
        crisis_text = "I care so deeply about you, and I want to make sure you're safe right now. You are not alone in this."
        return {
            "response": crisis_text,
            "emotion": "crisis",
            "crisis": True,
            "latency_ms": round((time.perf_counter() - start_time) * 1000, 2),
            "tool": None
        }

    # 2. Manage Conversation Memory
    memory = get_session_memory(session_id)
    history = memory.get() # list of {"role": str, "parts": [str]}

    # 3. Check Intent Routing
    route = intent_router.route(user_message, emotion=detected_emotion)
    tool_triggered = route.get("tool")

    if route["type"] == "fast":
        response_text = route["response"]
        
        # Add to memory
        memory.add("user", user_message)
        memory.add("model", response_text)
        
        return {
            "response": response_text,
            "emotion": detected_emotion,
            "crisis": False,
            "latency_ms": round((time.perf_counter() - start_time) * 1000, 2),
            "tool": tool_triggered
        }

    # 4. LLM Fallback (run in background thread to keep FastAPI loop responsive)
    response_text = await asyncio.to_thread(
        gemini.generate_response,
        user_message,
        emotion=detected_emotion,
        history=history
    )

    # 5. Add to memory
    memory.add("user", user_message)
    memory.add("model", response_text)

    return {
        "response": response_text,
        "emotion": detected_emotion,
        "crisis": False,
        "latency_ms": round((time.perf_counter() - start_time) * 1000, 2),
        "tool": None
    }
