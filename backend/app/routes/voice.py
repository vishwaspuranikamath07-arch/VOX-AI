import base64
import time
import asyncio
import sys
from fastapi import APIRouter, UploadFile, File, Form
from typing import Optional

from app.stt.deepgram_service import DeepgramService
from app.llm.gemini_service import GeminiService
from app.tts.elevenlabs_service import ElevenLabsService
from app.emotion.emotion_service import EmotionService
from app.router.intent_router import IntentRouter
from app.memory.session_memory import SessionMemory

def safe_print(*args, **kwargs):
    encoding = sys.stdout.encoding or 'utf-8'
    safe_args = []
    for arg in args:
        if isinstance(arg, str):
            safe_args.append(arg.encode(encoding, errors='replace').decode(encoding))
        else:
            safe_args.append(arg)
    print(*safe_args, **kwargs)

router = APIRouter()

stt_service = DeepgramService()
llm_service = GeminiService()
tts_service = ElevenLabsService()
emotion_service = EmotionService()
intent_router = IntentRouter()

# Cache store
response_cache: dict[str, str] = {}
audio_cache: dict[str, bytes] = {}
MAX_CACHE_ITEMS = 100

# Session memories mapping
session_memories: dict[str, SessionMemory] = {}

def get_session_memory(session_id: str) -> SessionMemory:
    if session_id not in session_memories:
        session_memories[session_id] = SessionMemory()
    return session_memories[session_id]

def _put_cache(cache_obj: dict, key: str, value):
    cache_obj[key] = value
    if len(cache_obj) > MAX_CACHE_ITEMS:
        oldest_key = next(iter(cache_obj))
        cache_obj.pop(oldest_key, None)

def _normalize_key(text: str) -> str:
    return (text or "").strip().lower()

def resolve_mime_type(file: UploadFile) -> str:
    content_type = (file.content_type or "").lower().strip()
    filename = (file.filename or "").lower()

    if content_type.startswith("audio/"):
        return content_type
    if filename.endswith(".wav"):
        return "audio/wav"
    if filename.endswith(".mp3"):
        return "audio/mpeg"
    if filename.endswith(".ogg"):
        return "audio/ogg"
    return "audio/webm"

@router.post("/voice")
async def voice_chat(
    file: UploadFile = File(...),
    session_id: Optional[str] = Form("default")
):
    total_start = time.perf_counter()
    session_id = session_id or "default"

    try:
        audio_bytes = await file.read()
    except Exception as e:
        print("Audio read error:", e)
        return {
            "ok": False,
            "transcript": "",
            "response": "Audio read error.",
            "audio": None,
            "latency": 0,
            "emotion": "neutral",
            "crisis": False,
            "tool": None
        }

    # Prevent empty audio
    if not audio_bytes or len(audio_bytes) < 512:
        return {
            "ok": False,
            "transcript": "Speech not detected",
            "response": "I didn't catch that. Could you repeat?",
            "audio": None,
            "latency": 0,
            "emotion": "neutral",
            "crisis": False,
            "tool": None
        }

    # ---------- STT ----------
    stt_start = time.perf_counter()
    transcript = await stt_service.transcribe(
        audio_bytes,
        mime_type=resolve_mime_type(file)
    )
    stt_latency = time.perf_counter() - stt_start

    if not transcript or not transcript.strip():
        return {
            "ok": False,
            "transcript": "Speech not detected",
            "response": "I didn't catch that. Could you repeat?",
            "audio": None,
            "latency": round(stt_latency * 1000, 2),
            "emotion": "neutral",
            "crisis": False,
            "tool": None
        }

    safe_print("User Voice:", transcript)

    # ---------- Emotion Detection & Safety check ----------
    detected_emotion = emotion_service.detect_emotion(transcript)
    is_crisis = (detected_emotion == "crisis")

    # Retrieve history
    memory = get_session_memory(session_id)
    history = memory.get()

    ai_text = ""
    tool_triggered = None

    if is_crisis:
        ai_text = "I care so deeply about you, and I want to make sure you're safe right now. You are not alone in this."
    else:
        # ---------- Intent Routing ----------
        route = intent_router.route(transcript, emotion=detected_emotion)
        tool_triggered = route.get("tool")

        if route["type"] == "fast":
            ai_text = route["response"]
        else:
            # ---------- Gemini LLM Generates Response ----------
            llm_start = time.perf_counter()
            transcript_key = _normalize_key(transcript)
            ai_text = response_cache.get(transcript_key)
            
            if not ai_text:
                ai_text = await asyncio.to_thread(
                    llm_service.generate_response,
                    transcript,
                    emotion=detected_emotion,
                    history=history
                )
                if ai_text:
                    _put_cache(response_cache, transcript_key, ai_text)
            
            if not ai_text or not ai_text.strip():
                ai_text = "I hear you. I'm right here with you."

    safe_print("AI Voice Response:", ai_text)

    # ---------- TTS Synthesis (ElevenLabs) ----------
    tts_start = time.perf_counter()
    audio_output = audio_cache.get(ai_text)
    if audio_output is None:
        # Run TTS synthesis in background thread
        audio_output = await asyncio.to_thread(tts_service.text_to_speech, ai_text)
        if audio_output:
            _put_cache(audio_cache, ai_text, audio_output)

    tts_latency = time.perf_counter() - tts_start
    total_latency = time.perf_counter() - total_start

    safe_print(f"STT: {stt_latency:.2f}s | TTS: {tts_latency:.2f}s | TOTAL: {total_latency:.2f}s")

    # Add to memory history
    memory.add("user", transcript)
    memory.add("model", ai_text)

    audio_base64 = None
    if audio_output:
        audio_base64 = base64.b64encode(audio_output).decode("utf-8")

    return {
        "ok": True,
        "transcript": transcript,
        "response": ai_text,
        "audio": audio_base64,
        "latency": round(total_latency * 1000, 2),
        "emotion": detected_emotion,
        "crisis": is_crisis,
        "tool": tool_triggered
    }
