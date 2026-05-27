import edge_tts
import asyncio


class EdgeTTSService:

    async def text_to_speech(self, text: str):

        try:
            if not text or not text.strip():
                return None

            communicate = edge_tts.Communicate(
                text=text.strip(),
                voice="en-US-JennyNeural",
                rate="+20%"
            )

            audio_chunks = bytearray()

            async for chunk in communicate.stream():

                if "data" in chunk:
                    audio_chunks.extend(chunk["data"])

            return bytes(audio_chunks) if audio_chunks else None

        except Exception as e:

            print("TTS error:", e)

            return None
