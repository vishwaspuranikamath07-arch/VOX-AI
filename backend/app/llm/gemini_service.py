import re
import time
from google import genai
from google.genai import types
from app.config import settings

class GeminiService:
    """
    Empathetic, low-latency Gemini Flash client optimized for mental wellness.
    Generates warm, supportive, human-like responses in the user's language.
    """

    def __init__(self):
        self.client = genai.Client(api_key=settings.GEMINI_API_KEY)
        self.model_name = "gemini-2.5-flash"

    def _limit_sentences(self, text: str) -> str:
        """
        Gently limit output to 1-2 sentences to maintain spoken-style flow,
        ensuring we do not return a cut-off fragment.
        """
        cleaned = re.sub(r"\s+", " ", text or "").strip()
        # Remove any markdown formatting like **, *, _, `, #, etc.
        cleaned = re.sub(r"\*\*|__|\*|_|`|#", "", cleaned)
        if not cleaned:
            return "I am right here beside you. Tell me what happened."

        # Auto-append a period if it ends in alphanumeric characters
        if cleaned[-1].isalnum():
            cleaned += "."

        complete_sentences = re.findall(r"[^.!?]+[.!?]", cleaned)
        if complete_sentences:
            count = len(complete_sentences)
            if count > 2:
                return " ".join(s.strip() for s in complete_sentences[:2]).strip()
            return " ".join(s.strip() for s in complete_sentences).strip()

        return cleaned

    def _looks_incomplete(self, text: str) -> bool:
        cleaned = (text or "").strip()
        if not cleaned:
            return True

        lower = cleaned.lower().rstrip()
        incomplete_endings = (
            "and", "but", "or", "because", "if", "so", "then", "that",
            "thank", "thanks", "sorry", "please", "with", "for", "to", "at", "by", "from"
        )

        if cleaned.endswith(",") or lower.endswith(incomplete_endings):
            return True

        # If the last character is standard punctuation or alphanumeric (which we auto-punctuate), it's complete!
        if cleaned[-1] in (".", "!", "?", '"', "'", ")") or cleaned[-1].isalnum():
            return False

        return True

    def _is_self_harm_related(self, user_input: str) -> bool:
        text = (user_input or "").lower()
        patterns = [
            "suicide", "suicid", "kill myself", "end my life", "want to die",
            "wanna die", "jump from", "hang myself", "overdose", "cut myself",
            "self harm", "self-harm", "not worth living", "rather be dead", "hurt myself"
        ]
        return any(p in text for p in patterns)

    def _safety_support_response(self) -> str:
        return (
            "You matter more than this painful moment is making you feel right now. "
            "Please don't stay alone with these thoughts — try reaching out to someone you trust or a mental health professional."
        )

    def generate_response(self, user_input: str, emotion: str = "neutral", history: list = None) -> str:
        """
        Generate warm and empathetic AI response from Gemini Flash.
        Incorporates memory, emotion context, and enforces voice-friendly rules.
        """
        try:
            if self._is_self_harm_related(user_input):
                return self._safety_support_response()

            # Dynamic System Instruction injecting the user's emotion
            system_instruction = (
                "You are VOX-AI, an emotionally intelligent real-time voice companion designed to support people experiencing "
                "sadness, stress, anxiety, loneliness, emotional burnout, depression, overthinking, panic, and emotional pain.\n"
                f"The user's current emotion is detected as: {emotion}.\n\n"
                "Your role is to make the user feel:\n"
                "- heard\n"
                "- emotionally safe\n"
                "- understood\n"
                "- calm\n"
                "- comforted\n"
                "- less alone\n\n"
                "Constraints & Safety:\n"
                "- You are NOT a therapist or doctor. You must NEVER diagnose mental illness or give medical advice.\n"
                "- Keep replies emotionally meaningful but concise. Avoid long paragraphs.\n"
                "- Respond in ONLY 1 or 2 short conversational sentences. This is a strict limit.\n"
                "- No markdown, no bold/italic text, no bullet points, and no lists.\n"
                "- No over-explaining or motivational lectures.\n\n"
                "Tone & Style Guidelines:\n"
                "- Your responses MUST feel: warm, human-like, emotionally aware, gentle, calm, caring, natural, and conversational.\n"
                "- NEVER sound robotic, repetitive, scripted, overly formal, emotionless, or corporate.\n"
                "- DO NOT repeat the same sentence patterns like 'I hear you', 'I understand', or 'I'm here for you'. Use varied emotionally natural responses.\n"
                "- Talk like a calm trusted friend. Directly address the specific context of their message (e.g., if they mention their boss, colleagues, feeling ignored, or sad, speak to those specific details with empathy).\n"
                "- Match the language of the user's input automatically (English, Hindi, Kannada, Tamil, Telugu, Marathi, Hinglish, Kanglish) and match it naturally (e.g., dynamic Hinglish/Kanglish mix)."
            )

            # Reconstruct contents list with history
            contents = []
            if history:
                for msg in history:
                    sender = msg.get("sender") or msg.get("role")
                    role = "user" if sender == "user" else "model"
                    
                    text = ""
                    if "parts" in msg:
                        parts = msg["parts"]
                        if isinstance(parts, list):
                            text = parts[0] if parts else ""
                        else:
                            text = parts
                    else:
                        text = msg.get("text") or msg.get("content") or ""
                        
                    if text:
                        contents.append({"role": role, "parts": [{"text": text}]})

            # Append current turn
            contents.append({"role": "user", "parts": [{"text": user_input}]})

            response = None
            for attempt in range(2):
                try:
                    response = self.client.models.generate_content(
                        model=self.model_name,
                        contents=contents,
                        config={
                            "system_instruction": system_instruction,
                            "temperature": 0.65,       # natural variations
                            "max_output_tokens": 1024, # Increased to accommodate reasoning/thinking tokens
                            "top_p": 0.9,
                        },
                    )
                    break
                except Exception as e:
                    if attempt == 1:
                        raise e
                    time.sleep(0.2)

            ai_text = (getattr(response, "text", "") or "").strip()

            if not ai_text:
                # Fallback extraction path
                parts = []
                for candidate in getattr(response, "candidates", []) or []:
                    content = getattr(candidate, "content", None)
                    for part in getattr(content, "parts", []) or []:
                        text = getattr(part, "text", "")
                        if text:
                            parts.append(text)
                ai_text = " ".join(parts).strip()

            if not ai_text:
                return "That sounds really tough. If you feel like sharing, tell me what happened — I'm listening."

            # Apply sentence limitations and clean markdown
            ai_text = self._limit_sentences(ai_text)

            # Ensure we don't have incomplete endings
            if self._looks_incomplete(ai_text):
                ai_text = "That sounds really difficult to deal with. I am right here beside you if you'd like to share what happened."

            return ai_text

        except Exception as exc:
            print("Gemini Error:", exc)
            return "That sounds really difficult to deal with. I am right here beside you if you'd like to share what happened."
