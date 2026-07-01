import requests
import httpx
from app.config import settings


class ElevenLabsService:
    def __init__(self):
        self.api_key = settings.ELEVENLABS_API_KEY
        if not self.api_key:
            raise ValueError("ELEVENLABS_API_KEY not configured in settings")

        # Rachel voice — warm, supportive
        self.voice_id = "21m00Tcm4TlvDq8ikWAM"
        self._voice_settings = {
            "stability": 0.45,
            "similarity_boost": 0.8,
            "style": 0.0,
            "use_speaker_boost": True,
        }

    def _build_payload(self, text: str) -> dict:
        return {
            "text": text,
            "model_id": "eleven_flash_v2_5",   # lowest-latency EL model
            "voice_settings": self._voice_settings,
        }

    # ------------------------------------------------------------------ #
    # Synchronous — used as fallback / for audio_cache fills              #
    # ------------------------------------------------------------------ #
    def text_to_speech(self, text: str) -> bytes:
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{self.voice_id}"
        headers = {
            "xi-api-key": self.api_key,
            "Content-Type": "application/json",
        }
        try:
            response = requests.post(
                url, json=self._build_payload(text), headers=headers, timeout=15
            )
            if response.status_code != 200:
                print(f"ElevenLabs API error: {response.status_code} – {response.text}")
                return b""
            return response.content
        except Exception as e:
            print("ElevenLabs request failed:", e)
            return b""

    # ------------------------------------------------------------------ #
    # Async streaming — yields MP3 chunks as they arrive from ElevenLabs  #
    # First chunk arrives in ~75 ms with eleven_flash_v2_5               #
    # ------------------------------------------------------------------ #
    async def text_to_speech_stream(self, text: str):
        """Async generator — yields raw MP3 byte chunks from ElevenLabs streaming endpoint."""
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{self.voice_id}/stream"
        headers = {
            "xi-api-key": self.api_key,
            "Content-Type": "application/json",
        }
        payload = self._build_payload(text)
        # optimize_streaming_latency=4 = max latency reduction (may slightly reduce quality)
        payload["optimize_streaming_latency"] = 3

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                async with client.stream("POST", url, json=payload, headers=headers) as resp:
                    if resp.status_code != 200:
                        body = await resp.aread()
                        print(f"ElevenLabs stream error {resp.status_code}: {body[:200]}")
                        return
                    async for chunk in resp.aiter_bytes(chunk_size=4096):
                        if chunk:
                            yield chunk
        except Exception as e:
            print("ElevenLabs streaming failed:", e)