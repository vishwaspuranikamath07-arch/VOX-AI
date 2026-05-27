import os
import asyncio
import tempfile
from deepgram import DeepgramClient

class DeepgramService:

    def __init__(self):
        api_key = os.getenv("DEEPGRAM_API_KEY")
        self.client = DeepgramClient(api_key=api_key)
        self.whisper_model = None

    @staticmethod
    def _extract_transcript(response) -> str:
        if response is None:
            return ""

        # Pydantic model path
        try:
            channels = response.results.channels  # type: ignore[attr-defined]
            if channels and channels[0].alternatives:
                return (channels[0].alternatives[0].transcript or "").strip()
        except Exception:
            pass

        # Dict path
        if hasattr(response, "to_dict"):
            response = response.to_dict()
        elif hasattr(response, "model_dump"):
            response = response.model_dump()

        if isinstance(response, dict):
            return (
                response.get("results", {})
                .get("channels", [{}])[0]
                .get("alternatives", [{}])[0]
                .get("transcript", "")
                .strip()
            )

        return ""

    async def transcribe(self, audio_bytes: bytes, mime_type: str = "audio/webm"):
        # 1. Try primary path: Deepgram Nova-2
        try:
            api_key = os.getenv("DEEPGRAM_API_KEY")
            if api_key:
                import httpx
                async with httpx.AsyncClient() as client:
                    response = await client.post(
                        "https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&punctuate=true",
                        headers={"Authorization": f"Token {api_key}", "Content-Type": mime_type},
                        content=audio_bytes,
                        timeout=10.0
                    )
                    response.raise_for_status()
                    data = response.json()
                    transcript = data.get("results", {}).get("channels", [{}])[0].get("alternatives", [{}])[0].get("transcript", "").strip()
                    if transcript:
                        return transcript
        except Exception as deepgram_err:
            print("Deepgram transcription failed entirely:", deepgram_err)

        # 2. Local Fallback: Try faster-whisper if installed
        print("Attempting local faster-whisper fallback...")
        try:
            from faster_whisper import WhisperModel
            
            if self.whisper_model is None:
                # Load tiny model for speed and low CPU memory overhead
                print("Loading tiny local Whisper model (on CPU)...")
                self.whisper_model = WhisperModel("tiny", device="cpu", compute_type="int8")

            # Write the bytes to a temp file because whisper works on audio files/arrays
            with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as temp_file:
                temp_file.write(audio_bytes)
                temp_path = temp_file.name

            try:
                # Run transcription inside a thread pool to not block async loops
                def run_whisper():
                    segments, info = self.whisper_model.transcribe(temp_path, beam_size=1)
                    return " ".join([seg.text for seg in segments]).strip()

                text = await asyncio.to_thread(run_whisper)
                print(f"Whisper fallback transcribed: {text}")
                return text
            finally:
                try:
                    os.unlink(temp_path)
                except Exception:
                    pass

        except ImportError:
            print("faster-whisper package not installed. Skipping local fallback.")
        except Exception as whisper_err:
            print("local whisper fallback failed:", whisper_err)

        # 3. Third-party standard SpeechRecognition library fallback (highly portable)
        try:
            import speech_recognition as sr
            import io
            
            # This is a lightweight, zero-model fallback using free Google web speech API
            print("Attempting SpeechRecognition API fallback...")
            r = sr.Recognizer()
            
            # Since speech_recognition needs WAV/FLAC/AIFF, write bytes to wav first
            # WebM needs conversion if not already supported, but sr will try to parse
            # Let's wrap it in an AudioFile if possible, or skip
            with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as temp_file:
                temp_file.write(audio_bytes)
                temp_path = temp_file.name

            try:
                with sr.AudioFile(temp_path) as source:
                    audio_data = r.record(source)
                text = await asyncio.to_thread(r.recognize_google, audio_data)
                print(f"SpeechRecognition fallback transcribed: {text}")
                return text
            finally:
                try:
                    os.unlink(temp_path)
                except Exception:
                    pass
        except Exception as sr_err:
            print("SpeechRecognition API fallback failed:", sr_err)

        return None
