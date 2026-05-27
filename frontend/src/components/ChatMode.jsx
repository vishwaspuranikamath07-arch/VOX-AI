import { useState, useRef, useEffect } from "react";

const BACKEND_CHAT_URL = import.meta.env.VITE_BACKEND_URL ? `${import.meta.env.VITE_BACKEND_URL}/chat` : "http://127.0.0.1:8000/chat";

function ChatMode({
  session_id,
  setLatency,
  setDetectedEmotion,
  onCrisisDetected,
  onTriggerTool,
  setMode,
  setAssistantState
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (textToSend) => {
    const text = (textToSend || input).trim();
    if (!text || sending) return;

    const userMsg = { sender: "user", text: text };
    setMessages((prev) => [...prev, userMsg]);

    if (!textToSend) {
      setInput("");
    }
    setSending(true);
    setAssistantState("thinking");

    const startCall = performance.now();

    try {
      const response = await fetch(BACKEND_CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: text,
          session_id: session_id,
        }),
      });

      if (!response.ok) {
        throw new Error(`Chat API error status: ${response.status}`);
      }

      const data = await response.json();
      const elapsedMs = performance.now() - startCall;
      setLatency(Math.round(data?.latency_ms ?? elapsedMs));

      if (data?.crisis) {
        onCrisisDetected();
      }

      setDetectedEmotion(data?.emotion || "neutral");

      const aiMsg = {
        sender: "ai",
        text: data?.response || "I am here with you. What is on your mind?",
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (data?.tool) {
        setTimeout(() => {
          onTriggerTool(data.tool);
        }, 1200);
      }
    } catch (error) {
      console.error("Chat flow failed:", error);
      setMessages((prev) => [
        ...prev,
        { sender: "ai", text: "I had a moment of silence due to a server error. Let's try again." },
      ]);
    } finally {
      setSending(false);
      setAssistantState("idle");
    }
  };

  return (
    <div className="chatgpt-chat-container">
      {messages.length === 0 ? (
        <div className="chatgpt-empty-state">
          <div className="chatgpt-logo">✨</div>
          <h2 className="chatgpt-welcome-text">How can I help you today?</h2>
        </div>
      ) : (
        <div className="chatgpt-messages">
          <div className="chatgpt-message-list">
            {messages.map((msg, index) => (
              <div key={index} className={`chatgpt-msg-row ${msg.sender}`}>
                <div className="chatgpt-msg-content">
                  {msg.sender === "ai" && <div className="chatgpt-avatar ai">✨</div>}
                  <div className={`chatgpt-text ${msg.sender}`}>
                    {msg.text}
                  </div>
                </div>
              </div>
            ))}
            {sending && (
              <div className="chatgpt-msg-row ai">
                <div className="chatgpt-msg-content">
                  <div className="chatgpt-avatar ai">✨</div>
                  <div className="chatgpt-text ai typing">
                    <span className="dot"></span>
                    <span className="dot"></span>
                    <span className="dot"></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef}></div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Input Area */}
      <div className="chatgpt-input-area">
        <div className="chatgpt-input-box">
          <button 
            className="chatgpt-mic-btn" 
            title="Switch to Voice Companion"
            onClick={() => setMode("voice")}
          >
            🎤
          </button>
          
          <textarea
            className="chatgpt-textarea"
            placeholder="Message VOX-AI..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            disabled={sending}
            rows={1}
          />
          
          <button 
            className={`chatgpt-send-btn ${input.trim() ? 'active' : ''}`}
            onClick={() => sendMessage()} 
            disabled={sending || !input.trim()}
          >
            {sending ? "..." : "↑"}
          </button>
        </div>
        <div className="chatgpt-disclaimer">
          VOX-AI can reflect & guide, but it is not a replacement for clinical therapy or emergency services.
        </div>
      </div>
    </div>
  );
}

export default ChatMode;
