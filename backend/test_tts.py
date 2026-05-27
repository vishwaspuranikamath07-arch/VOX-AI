from app.tts.elevenlabs_service import ElevenLabsService

tts = ElevenLabsService()

audio = tts.text_to_speech(
    "Hello Vishwas. Your VOX AI voice system is now working successfully."
)

print("Final Audio Size:", len(audio))

with open("output.mp3", "wb") as f:
    f.write(audio)

print("Audio generated successfully!")