from fastapi import WebSocket
from app.llm.gemini_service import GeminiService

gemini = GeminiService()

async def handle_websocket(websocket: WebSocket):
    await websocket.accept()

    await websocket.send_json({
        "type": "text",
        "content": "Hello, I am VOX AI. How are you feeling today?"
    })

    while True:
        try:
            user_input = await websocket.receive_text()

            for chunk in gemini.stream_response(user_input):
                await websocket.send_json({
                    "type": "stream",
                    "content": chunk
                })

        except:
            break