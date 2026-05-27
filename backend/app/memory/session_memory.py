class SessionMemory:
    def __init__(self):
        self.messages = []

    def add(self, role: str, content: str):
        self.messages.append({"role": role, "parts": [content]})

        if len(self.messages) > 16:
            self.messages = self.messages[-16:]

    def get(self):
        return self.messages