import requests
from app.config import settings

class ElevenLabsService:
    def __init__(self):
        self.api_key = settings.ELEVENLABS_API_KEY
        if not self.api_key:
            raise ValueError("ELEVENLABS_API_KEY not configured in settings")

        # Let's use an empathetic female voice (e.g. Rachel '21m00Tcm4TlvDq8ikWAM' or custom)
        # 'Rachel' (21m00Tcm4TlvDq8ikWAM) is a very warm, supportive voice.
        self.voice_id = "21m00Tcm4TlvDq8ikWAM"

    def text_to_speech(self, text: str) -> bytes:
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{self.voice_id}"

        headers = {
            "xi-api-key": self.api_key,
            "Content-Type": "application/json"
        }

        # We use eleven_flash_v2_5 for lowest latency (~75ms) and 32-language multilingual support
        data = {
            "text": text,
            "model_id": "eleven_flash_v2_5",
            "voice_settings": {
                "stability": 0.45,
                "similarity_boost": 0.8,
                "style": 0.0,
                "use_speaker_boost": True
            }
        }

        try:
            response = requests.post(url, json=data, headers=headers, timeout=10)
            if response.status_code != 200:
                print(f"ElevenLabs API error: {response.status_code} - {response.text}")
                return b""
            return response.content
        except Exception as e:
            print("ElevenLabs request failed:", e)
            return b""