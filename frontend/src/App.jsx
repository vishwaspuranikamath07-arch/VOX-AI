import { useState, useEffect } from "react";
import ChatMode from "./components/ChatMode";
import VoiceMode from "./components/VoiceMode";
import ThreeCanvas from "./components/ThreeCanvas";

function App() {
  const [mode, setMode] = useState("voice");
  const [session_id] = useState(() => "session_" + Math.random().toString(36).substring(2, 9));
  const [detectedEmotion, setDetectedEmotion] = useState("neutral");
  const [userSelectedMood, setUserSelectedMood] = useState("");
  const [textLatency, setTextLatency] = useState(null);
  const [voiceLatency, setVoiceLatency] = useState(null);

  // Wellness Tool Overlays States
  const [activeOverlay, setActiveOverlay] = useState(null); // 'breathing', 'grounding', 'journal', 'sleep'
  const [breathingPhase, setBreathingPhase] = useState("inhale"); // 'inhale' (4s), 'hold' (7s), 'exhale' (8s)
  const [breathingSeconds, setBreathingSeconds] = useState(4);
  const [groundingStep, setGroundingStep] = useState(5); // 5 to 1
  const [journalText, setJournalText] = useState("");
  const [journalStatus, setJournalStatus] = useState("");
  
  // Crisis Warning Modal State
  const [showCrisisModal, setShowCrisisModal] = useState(false);

  const [assistantState, setAssistantState] = useState("idle");

  // 4-7-8 Breathing Loop
  useEffect(() => {
    if (activeOverlay !== "breathing") return;

    let timer;
    const runBreathingCycle = () => {
      if (breathingPhase === "inhale") {
        setBreathingSeconds(4);
        timer = setTimeout(() => {
          setBreathingPhase("hold");
        }, 4000);
      } else if (breathingPhase === "hold") {
        setBreathingSeconds(7);
        timer = setTimeout(() => {
          setBreathingPhase("exhale");
        }, 7000);
      } else if (breathingPhase === "exhale") {
        setBreathingSeconds(8);
        timer = setTimeout(() => {
          setBreathingPhase("inhale");
        }, 8000);
      }
    };

    runBreathingCycle();

    return () => clearTimeout(timer);
  }, [activeOverlay, breathingPhase]);

  // Countdown timer for breathing UI help
  useEffect(() => {
    if (activeOverlay !== "breathing") return;
    const interval = setInterval(() => {
      setBreathingSeconds((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeOverlay, breathingPhase]);

  const handleCrisisTrigger = () => {
    setDetectedEmotion("crisis");
    // 600ms delay to show full-screen crisis modal
    setTimeout(() => {
      setShowCrisisModal(true);
    }, 60000 / 100); // 600ms
  };

  const handleSaveJournal = () => {
    if (!journalText.trim()) return;
    setJournalStatus("Entry saved. Taking a moment to reflect...");
    setTimeout(() => {
      setJournalText("");
      setJournalStatus("");
      setActiveOverlay(null);
    }, 1500);
  };

  const triggerToolOverlay = (toolName) => {
    setActiveOverlay(toolName);
    if (toolName === "breathing") {
      setBreathingPhase("inhale");
      setBreathingSeconds(4);
    } else if (toolName === "grounding") {
      setGroundingStep(5);
    }
  };

  const currentLatency = mode === "text" ? textLatency : voiceLatency;

  return (
    <div className={`app ${mode === 'text' ? 'chatgpt-theme' : ''}`}>
      {/* Immersive 3D Particle Universe & AI Orb Core - Only show in Voice Mode */}
      <ThreeCanvas mode={mode} state={assistantState} emotion={detectedEmotion} />
      {mode === 'text' && <div className="chatgpt-bg-override"></div>}

      {/* Left Sidebar (ChatGPT Style) */}
      <aside className={`sidebar ${mode === 'text' ? 'chatgpt-sidebar' : ''}`}>
        <div className="sidebar-header">
          <div className="header-logo">
            <span style={{ fontSize: 20 }}>✨</span>
            <h1 className="header-logo-text" style={mode === 'text' ? { background: 'none', color: '#ececec', textShadow: 'none', fontSize: '18px' } : {}}>VOX-AI</h1>
          </div>
        </div>

        <div className="mode-switch-column">
          <button
            className={`mode-btn-gpt ${mode === "voice" ? "active" : ""}`}
            onClick={() => setMode("voice")}
          >
            🎤 Voice Companion
          </button>
          <button
            className={`mode-btn-gpt ${mode === "text" ? "active" : ""}`}
            onClick={() => setMode("text")}
          >
            💬 Chat Space
          </button>
        </div>

        <div className="sidebar-section mt-4">
          <h3 className="sidebar-title">Emotion Monitor</h3>
          <div className={`emotion-card ${mode === 'text' ? 'chatgpt-card' : ''}`}>
            <div className="emotion-status">
              <span style={{ color: mode === 'text' ? "#a3a3a3" : "#8899CC", fontSize: 13 }}>Detected State:</span>
              <span
                className="emotion-dot"
                style={{
                  backgroundColor:
                    detectedEmotion === "sadness"
                      ? "#FF6B9D"
                      : detectedEmotion === "anxiety"
                      ? "#FFD93D"
                      : detectedEmotion === "stress" || detectedEmotion === "emotional exhaustion"
                      ? "#7B2FBE"
                      : detectedEmotion === "happiness"
                      ? "#7BFF91"
                      : detectedEmotion === "crisis"
                      ? "#FF5050"
                      : (mode === 'text' ? '#555' : "#8899CC"),
                  boxShadow: (mode === 'text') ? 'none' : `0 0 10px ${
                    detectedEmotion === "sadness"
                      ? "#FF6B9D"
                      : detectedEmotion === "anxiety"
                      ? "#FFD93D"
                      : detectedEmotion === "stress" || detectedEmotion === "emotional exhaustion"
                      ? "#7B2FBE"
                      : detectedEmotion === "happiness"
                      ? "#7BFF91"
                      : detectedEmotion === "crisis"
                      ? "#FF5050"
                      : "transparent"
                  }`,
                }}
              ></span>
            </div>
            <div className="emotion-value">
              <span style={mode === 'text' ? { color: '#ececec' } : {}}>
                {detectedEmotion === "sadness"
                  ? "😢 Sadness"
                  : detectedEmotion === "anxiety"
                  ? "😰 Anxiety"
                  : detectedEmotion === "loneliness"
                  ? "👥 Loneliness"
                  : detectedEmotion === "stress"
                  ? "🤯 Stress"
                  : detectedEmotion === "anger"
                  ? "😠 Anger"
                  : detectedEmotion === "fear"
                  ? "😨 Fear"
                  : detectedEmotion === "emotional exhaustion"
                  ? "🔋 Exhaustion"
                  : detectedEmotion === "happiness"
                  ? "😊 Joyful"
                  : detectedEmotion === "crisis"
                  ? "🚨 Crisis Warning"
                  : "😐 Neutral"}
              </span>
            </div>
          </div>
        </div>

        <div className="sidebar-section">
          <h3 className="sidebar-title">How do you feel?</h3>
          <div className="mood-tracker-container">
            {["Anxiety", "Sadness", "Stress", "Anger", "Lonely", "Happy"].map((mood) => (
              <button
                key={mood}
                className={`mood-chip ${mode === 'text' ? 'chatgpt-chip' : ''} ${userSelectedMood === mood ? "active" : ""}`}
                onClick={() => setUserSelectedMood(mood === userSelectedMood ? "" : mood)}
              >
                {mood}
              </button>
            ))}
          </div>
        </div>

        <div className="sidebar-section">
          <h3 className="sidebar-title">Wellness Anchors</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button
              className={`tool-btn-gpt ${activeOverlay === "breathing" ? "active" : ""}`}
              onClick={() => triggerToolOverlay("breathing")}
            >
              <span className="tool-icon-gpt">🌬️</span>
              <span>4-7-8 Breathing</span>
            </button>
            <button
              className={`tool-btn-gpt ${activeOverlay === "grounding" ? "active" : ""}`}
              onClick={() => triggerToolOverlay("grounding")}
            >
              <span className="tool-icon-gpt">🧱</span>
              <span>5-4-3-2-1 Grounding</span>
            </button>
            <button
              className={`tool-btn-gpt ${activeOverlay === "journal" ? "active" : ""}`}
              onClick={() => triggerToolOverlay("journal")}
            >
              <span className="tool-icon-gpt">📓</span>
              <span>Mood Journal</span>
            </button>
            <button
              className={`tool-btn-gpt ${activeOverlay === "sleep" ? "active" : ""}`}
              onClick={() => triggerToolOverlay("sleep")}
            >
              <span className="tool-icon-gpt">🌙</span>
              <span>Sleep Support</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className={`main ${mode === 'text' ? 'chatgpt-main' : ''}`}>
        
        {/* Latency Indicator Overlay */}
        <div className={`latency-indicator-overlay ${mode === 'text' ? 'chatgpt-latency' : ''}`}>
          <div className={`latency-dot ${currentLatency > 800 ? "warning" : ""}`}></div>
          <span>
            {currentLatency !== null ? `${currentLatency} ms` : "VOX active"}
          </span>
        </div>

        {/* Breathing Exercise Overlay */}
        {activeOverlay === "breathing" && (
          <div className="breathing-overlay">
            <h2 className="breathing-title">4-7-8 Breathing Anchor</h2>
            <p className="breathing-subtitle">
              Synchronize with the expanding circle to ease anxiety and slow your nervous system.
            </p>
            <div className="breathing-circle-container">
              <div className={`breathing-circle ${breathingPhase}`}>
                {breathingPhase === "inhale" && `Inhale (${breathingSeconds}s)`}
                {breathingPhase === "hold" && `Hold (${breathingSeconds}s)`}
                {breathingPhase === "exhale" && `Exhale (${breathingSeconds}s)`}
              </div>
            </div>
            <button className="close-overlay-btn" onClick={() => setActiveOverlay(null)}>
              Exit Exercise
            </button>
          </div>
        )}

        {/* 5-4-3-2-1 Sensory Grounding Overlay */}
        {activeOverlay === "grounding" && (
          <div className="grounding-overlay">
            <div className="grounding-card">
              <h2 className="grounding-step-title">Sensory Grounding</h2>
              <div className="grounding-instruction">
                {groundingStep === 5 && "👀 Look around you. Focus and name 5 things you can SEE."}
                {groundingStep === 4 && "✋ Reach out. Name 4 things you can TOUCH and feel right now."}
                {groundingStep === 3 && "👂 Listen closely. Focus on and name 3 things you can HEAR."}
                {groundingStep === 2 && "👃 Take a breath. Identify 2 things you can SMELL."}
                {groundingStep === 1 && "👅 Pause. Name 1 thing you can TASTE or feel in your mouth."}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
                <button
                  className="close-overlay-btn"
                  onClick={() => setActiveOverlay(null)}
                >
                  Exit
                </button>
                {groundingStep > 1 ? (
                  <button
                    className="grounding-next-btn"
                    onClick={() => setGroundingStep((s) => s - 1)}
                  >
                    Next Step
                  </button>
                ) : (
                  <button
                    className="grounding-next-btn"
                    onClick={() => setActiveOverlay(null)}
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Mood Journal Overlay */}
        {activeOverlay === "journal" && (
          <div className="journal-overlay">
            <div className="journal-card">
              <h2 className="breathing-title">Daily Reflection</h2>
              <p className="journal-prompt">
                Writing down your thoughts can help unpack complex emotions. Express whatever is on your mind.
              </p>
              <textarea
                className="journal-textarea"
                placeholder="Today, I feel..."
                value={journalText}
                onChange={(e) => setJournalText(e.target.value)}
                disabled={!!journalStatus}
              />
              {journalStatus && (
                <p style={{ color: "var(--safe-green)", fontSize: 13, textAlign: "center" }}>
                  {journalStatus}
                </p>
              )}
              <div className="journal-actions">
                <button
                  className="close-overlay-btn"
                  onClick={() => {
                    setJournalText("");
                    setActiveOverlay(null);
                  }}
                  disabled={!!journalStatus}
                >
                  Cancel
                </button>
                <button
                  className="journal-save-btn"
                  onClick={handleSaveJournal}
                  disabled={!journalText.trim() || !!journalStatus}
                >
                  Save Entry
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Sleep Support Overlay */}
        {activeOverlay === "sleep" && (
          <div className="sleep-overlay">
            <div className="sleep-indicator">🌙</div>
            <h2 className="breathing-title" style={{ color: "var(--text-primary)" }}>
              Rest Space
            </h2>
            <p className="sleep-text">
              Close your eyes, take a slow breath, and release the day.
              Let VOX guide you into a quiet forest body scan. Drop your shoulders... relax your chest... let go of your thoughts.
            </p>
            <button className="close-overlay-btn" onClick={() => setActiveOverlay(null)}>
              Wake Up
            </button>
          </div>
        )}

        {/* Core Mode Swap */}
        {mode === "voice" ? (
          <VoiceMode
            session_id={session_id}
            setLatency={setVoiceLatency}
            setDetectedEmotion={setDetectedEmotion}
            onCrisisDetected={handleCrisisTrigger}
            onTriggerTool={triggerToolOverlay}
            setMode={setMode}
            setAssistantState={setAssistantState}
          />
        ) : (
          <ChatMode
            session_id={session_id}
            setLatency={setTextLatency}
            setDetectedEmotion={setDetectedEmotion}
            onCrisisDetected={handleCrisisTrigger}
            onTriggerTool={triggerToolOverlay}
            setMode={setMode}
            setAssistantState={setAssistantState}
          />
        )}
      </main>

      {/* 🚨 Crisis Warning Modal */}
      {showCrisisModal && (
        <div className="crisis-overlay">
          <div className="crisis-card">
            <div className="crisis-icon-container">
              <span className="crisis-heart-icon">❤️</span>
            </div>
            <h2 className="crisis-title">You're Not Alone Right Now</h2>
            <p className="crisis-desc">
              Your safety and life matter deeply. We are here to support you, and there are people who want to listen and help right this second. Please connect with support:
            </p>

            <div className="crisis-btn-container">
              <a href="tel:9152987821" className="crisis-action-btn call">
                <span className="btn-main-label">📞 Call Support Team</span>
                <span className="btn-sub-label">9152987821 (iCall India)</span>
              </a>

              <a
                href="https://nimhans.ac.in/psmhc-helpline/"
                target="_blank"
                rel="noreferrer"
                className="crisis-action-btn govt"
              >
                <span className="btn-main-label">🌐 Government Mental Health Help</span>
                <span className="btn-sub-label">Access official NIMHANS portal</span>
              </a>
            </div>

            <button
              className="crisis-dismiss-btn"
              onClick={() => setShowCrisisModal(false)}
            >
              I'm safe — continue talking with VOX
            </button>

            <footer className="crisis-footer">
              <strong>Emergency Contacts:</strong> National Helpline: 9152987821. NIMHANS Helpline: 080-46110007. International users: Please call your local emergency service (911, 999, 112) or contact your national crisis hotline.
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;