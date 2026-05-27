from datetime import datetime

class IntentRouter:

    def route(self, message: str, emotion: str = "neutral"):
        msg = message.lower().strip()
        words = msg.split()

        # 1. Wellness Tool - 4-7-8 Breathing
        if any(w in msg for w in ["breathing", "breathe", "breath", "4-7-8"]):
            return {
                "type": "fast",
                "tool": "breathing",
                "response": "Let's practice the 4-7-8 breathing technique together. Follow the circle animation on your screen: inhale for 4 seconds, hold for 7, and exhale for 8."
            }

        # 2. Wellness Tool - Grounding 5-4-3-2-1
        if any(w in msg for w in ["grounding", "ground myself", "5-4-3-2-1", "distract"]):
            return {
                "type": "fast",
                "tool": "grounding",
                "response": "Let's ground ourselves with the 5-4-3-2-1 sensory exercise. Look around you and name five things you can see, four you can touch, three you can hear, two you can smell, and one you can taste."
            }

        # 3. Wellness Tool - Mood Journal
        if any(w in msg for w in ["journal", "diary", "mood journal", "log mood"]):
            return {
                "type": "fast",
                "tool": "journal",
                "response": "I've opened the Mood Journal for you. To begin, complete this sentence: 'Right now, my mind feels like...' or share whatever is on your heart."
            }

        # 4. Wellness Tool - Sleep Support
        if any(w in msg for w in ["sleep", "can't sleep", "cant sleep", "insomnia", "nightmare"]):
            return {
                "type": "fast",
                "tool": "sleep",
                "response": "I'm here to help you rest. Let's start a calming body scan. Close your eyes, relax your jaw, drop your shoulders, and let go of any tension. I am right here."
            }

        # 5. Wellness Tool - Daily Motivation / Affirmation
        if any(w in msg for w in ["motivate", "motivation", "affirmation", "inspire"]):
            affirmation = "I am doing the best I can, and that is enough. I deserve peace and rest."
            if emotion == "sadness":
                affirmation = "My feelings are valid, but they do not define my future. Tomorrow is a fresh start."
            elif emotion == "anxiety":
                affirmation = "I am safe in this present moment. I can breathe through this storm."
            elif emotion == "loneliness":
                affirmation = "I am connected to the world in small ways. I matter, and I am not truly alone."
            elif emotion == "stress":
                affirmation = "I am allowed to rest. Taking a break is a sign of strength, not weakness."
            
            return {
                "type": "fast",
                "tool": "motivate",
                "response": f"Here is a daily affirmation for you: '{affirmation}' I believe in you, and I am here for you."
            }

        # 6. Basic Greetings
        if msg in ["hi", "hello", "hey", "greetings", "yo"]:
            return {
                "type": "fast",
                "response": "Hello. I am VOX-AI. How are you feeling today?"
            }

        # 7. Basic Thanks
        if msg in ["thanks", "thank you", "thank u", "dhanyawad"]:
            return {
                "type": "fast",
                "response": "You're very welcome. Remember, I am always here for you."
            }

        # 8. Time Query
        if msg in ["time", "what time is it", "current time"]:
            now = datetime.now().strftime("%H:%M")
            return {
                "type": "fast",
                "response": f"The current time is {now}."
            }

        # 9. Simple affirmations/short responses
        if len(words) <= 2 and msg in ["ok", "hmm", "yes", "no", "okay", "yeah", "hmmm"]:
            return {
                "type": "fast",
                "response": "I'm listening. Tell me more about what is going on."
            }

        # Otherwise handoff to LLM
        return {"type": "llm"}