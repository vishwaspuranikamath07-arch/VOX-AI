def build_system_prompt(language: str = "English") -> str:
    """
    Minimal system prompt for low latency.
    Keep it short to reduce token cost and generation time.
    "You are VOX AI. "
        Rules:
        "Maximum 2 sentences"
        "Under 80 words."
        "Be supportive but brief"
        "Respond in 5–7 sentences maximum. "
        "Be calm and supportive. "
        "Do not write long essays."
"""


    return (
        f"You are VOX AI, a calm and emotionally supportive assistant. "
        f"Respond naturally in {language}. "
        f"Be concise but caring."
    )