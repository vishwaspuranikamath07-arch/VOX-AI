class EmotionService:
    def __init__(self):
        # Keyword mappings for various emotional states
        self.emotion_keywords = {
            "crisis": [
                "suicide", "suicid", "kill myself", "kill my self", "end my life", "ending my life", "want to die", "wanna die",
                "jump from", "hang myself", "overdose", "cut myself", "self harm", "self-harm",
                "not worth living", "rather be dead", "hurt myself", "hurting myself"
            ],
            "anxiety": [
                "anxious", "anxiet", "panic", "worry", "worried", "nervous", "scared", "fear", "afraid",
                "gabhrahat", "darr", "dara", "chinta", "shaky", "unsettled", "dread"
            ],
            "sadness": [
                "sad", "cry", "crying", "depress", "depressed", "depressing", "hopeless", "empty", "heartbroken",
                "udaas", "udasi", "dukh", "dukhi", "rona", "ro raha", "tears", "miserable"
            ],
            "loneliness": [
                "alone", "lonely", "isolated", "no one", "nobody", "akela", "akelaपन", "loneliness",
                "unwanted", "left out", "abandoned"
            ],
            "stress": [
                "stressed", "stress", "overwhelmed", "too much", "tension", "pressure", "burdened"
            ],
            "anger": [
                "angry", "furious", "frustrated", "rage", "mad", "hate", "irritated", "chidh",
                "gussa", "irritating", "annoyed"
            ],
            "fear": [
                "scared", "terrified", "spooked", "fearful", "horror", "panic attack"
            ],
            "emotional exhaustion": [
                "exhausted", "exhaust", "drained", "burnout", "burnt out", "no energy", "emotionally tired",
                "thak gaya", "tired of everything", "cannot go on", "numb", "tired"
            ],
            "happiness": [
                "happy", "happi", "excit", "great", "wonder", "joy", "cheer", "glad", "khush",
                "achha", "maza", "superb", "bless"
            ]
        }

    def detect_emotion(self, text: str) -> str:
        if not text:
            return "neutral"
            
        text_lower = text.lower().strip()

        # Check for tone indicators first (e.g. sighs, punctuation)
        sigh_indicator = any(x in text_lower for x in ["*sigh*", "sigh", "huff", "whew", "uff"])
        panic_punctuation = text_lower.count("!") >= 3 or text_lower.count("?") >= 3
        hesitation = "..." in text_lower or text_lower.count("um") > 1 or text_lower.count("uh") > 1

        # Direct Keyword Matching
        scores = {emotion: 0 for emotion in self.emotion_keywords.keys()}
        
        # Calculate matching scores
        for emotion, keywords in self.emotion_keywords.items():
            for word in keywords:
                if word in text_lower:
                    scores[emotion] += 2  # high weight for exact match
            
            # Additional contextual patterns
            if emotion == "sadness" and sigh_indicator:
                scores[emotion] += 1
            if emotion == "anxiety" and (panic_punctuation or hesitation):
                scores[emotion] += 1.5
            if emotion == "stress" and sigh_indicator:
                scores[emotion] += 1
            if emotion == "emotional exhaustion" and (sigh_indicator or hesitation):
                scores[emotion] += 1

        # Find emotion with highest score
        max_score = 0
        detected = "neutral"
        for emotion, score in scores.items():
            if score > max_score:
                max_score = score
                detected = emotion

        # Map "crisis" keyword detection directly to return "crisis"
        if scores["crisis"] > 0:
            return "crisis"

        return detected