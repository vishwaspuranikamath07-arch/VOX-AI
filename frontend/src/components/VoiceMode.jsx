import { useEffect, useRef, useState } from "react";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ? `${import.meta.env.VITE_BACKEND_URL}/voice` : "http://127.0.0.1:8000/voice";
const MAX_RECORDING_MS = 12000;
const SILENCE_STOP_MS = 2000;
const MIN_RECORDING_MS = 900;
const VAD_INTERVAL_MS = 120;
const CHUNK_MS = 250;
const SPEECH_RMS_THRESHOLD = 0.015;

function VoiceMode({
  session_id,
  setLatency,
  setDetectedEmotion,
  onCrisisDetected,
  onTriggerTool,
  setMode,
  setAssistantState
}) {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState("Click the orb to start talking.");
  const [autoListen, setAutoListen] = useState(true);

  const mediaRecorder = useRef(null);
  const audioChunks = useRef([]);
  const streamRef = useRef(null);
  const maxDurationTimerRef = useRef(null);
  const currentAudioRef = useRef(null);
  const currentAudioUrlRef = useRef(null);
  const recordingStartedAtRef = useRef(0);
  const lastSpeechAtRef = useRef(0);

  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const vadIntervalRef = useRef(null);
  const autoListenTimerRef = useRef(null);

  // Clean up all resources on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      stopAllAudio();
    };
  }, []);

  const clearAllTimers = () => {
    if (maxDurationTimerRef.current) clearTimeout(maxDurationTimerRef.current);
    if (vadIntervalRef.current) clearInterval(vadIntervalRef.current);
    if (autoListenTimerRef.current) clearTimeout(autoListenTimerRef.current);
  };

  const stopAllAudio = () => {
    if (sourceNodeRef.current) {
      try { sourceNodeRef.current.disconnect(); } catch (e) { console.warn(e); }
    }
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch (e) { console.warn(e); }
    }
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
    }
    if (currentAudioUrlRef.current) {
      URL.revokeObjectURL(currentAudioUrlRef.current);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
  };

  const stopVoiceActivityDetection = () => {
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (sourceNodeRef.current) {
      try { sourceNodeRef.current.disconnect(); } catch (e) { console.warn(e); }
      sourceNodeRef.current = null;
    }
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch (e) { console.warn(e); }
      audioContextRef.current = null;
    }
    analyserRef.current = null;
  };

  const startVoiceActivityDetection = async (stream) => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const context = new AudioCtx();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.8;

      const source = context.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = context;
      analyserRef.current = analyser;
      sourceNodeRef.current = source;

      lastSpeechAtRef.current = Date.now();
      const timeDomain = new Uint8Array(analyser.fftSize);

      vadIntervalRef.current = setInterval(() => {
        if (!analyserRef.current) return;

        analyserRef.current.getByteTimeDomainData(timeDomain);

        let sumSquares = 0;
        for (let i = 0; i < timeDomain.length; i += 1) {
          const normalized = (timeDomain[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }

        const rms = Math.sqrt(sumSquares / timeDomain.length);
        const now = Date.now();

        // Update last speech timestamp if above threshold
        if (rms > SPEECH_RMS_THRESHOLD) {
          lastSpeechAtRef.current = now;
        }

        const recordingDuration = now - recordingStartedAtRef.current;
        const silenceDuration = now - lastSpeechAtRef.current;

        // Auto-stop if user is silent for more than 2 seconds
        if (recordingDuration > MIN_RECORDING_MS && silenceDuration >= SILENCE_STOP_MS) {
          stopRecording();
        }
      }, VAD_INTERVAL_MS);
    } catch (error) {
      console.warn("VAD init failed, fallback to max-duration stop:", error);
    }
  };

  const startRecording = async () => {
    // Prevent starting if already active or playing audio
    if (recording || processing) return;

    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

      streamRef.current = stream;
      mediaRecorder.current = new MediaRecorder(stream, { mimeType });
      audioChunks.current = [];

      mediaRecorder.current.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunks.current.push(event.data);
        }
      };

      mediaRecorder.current.onstop = () => {
        sendAudio(mimeType);
      };

      mediaRecorder.current.start(CHUNK_MS);
      recordingStartedAtRef.current = Date.now();
      lastSpeechAtRef.current = recordingStartedAtRef.current;
      setRecording(true);
      setStatus("Listening... (Speak naturally)");
      setAssistantState("listening");

      await startVoiceActivityDetection(stream);

      // Max recording duration limit (12s)
      maxDurationTimerRef.current = setTimeout(() => {
        stopRecording();
      }, MAX_RECORDING_MS);
    } catch (error) {
      console.error("Microphone access failed:", error);
      setStatus("Microphone permission denied.");
    }
  };

  const stopRecording = () => {
    if (!mediaRecorder.current || mediaRecorder.current.state === "inactive") return;

    clearAllTimers();
    stopVoiceActivityDetection();

    mediaRecorder.current.stop();
    setRecording(false);
    setProcessing(true);
    setStatus("VOX is listening and reflecting...");
    setAssistantState("thinking");

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const playAudio = async (audioBase64) => {
    if (!audioBase64) {
      setStatus("VOX completed talking.");
      setAssistantState("idle");
      // Auto-listen loop triggers here even if there's no audio
      if (autoListen) {
        autoListenTimerRef.current = setTimeout(startRecording, 450);
      }
      return;
    }

    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
    }

    if (currentAudioUrlRef.current) {
      URL.revokeObjectURL(currentAudioUrlRef.current);
    }

    const binary = atob(audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }

    const audioBlob = new Blob([bytes], { type: "audio/mpeg" });
    const url = URL.createObjectURL(audioBlob);
    currentAudioUrlRef.current = url;

    const audio = new Audio(url);
    currentAudioRef.current = audio;

    audio.onended = () => {
      setStatus("VOX is waiting for you.");
      setAssistantState("idle");
      // Trigger continuous listening after response finishes playing
      if (autoListen) {
        autoListenTimerRef.current = setTimeout(startRecording, 450);
      }
    };

    try {
      setStatus("VOX speaking...");
      setAssistantState("speaking");
      await audio.play();
    } catch (error) {
      console.error("Audio playback failed:", error);
      setStatus("Playback blocked. Tap the orb to talk.");
      setAssistantState("idle");
    }
  };

  const sendAudio = async (mimeType) => {
    if (!audioChunks.current.length) {
      setStatus("No audio captured. Try again.");
      setProcessing(false);
      return;
    }

    const durationMs = Date.now() - recordingStartedAtRef.current;
    if (durationMs < MIN_RECORDING_MS) {
      setStatus("Please speak for a moment longer.");
      setProcessing(false);
      audioChunks.current = [];
      return;
    }

    const startCall = performance.now();

    try {
      const blob = new Blob(audioChunks.current, { type: mimeType });
      const formData = new FormData();
      formData.append("file", blob, "voice.webm");
      formData.append("session_id", session_id);

      const response = await fetch(BACKEND_URL, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Server returned error status (${response.status})`);
      }

      const data = await response.json();
      const elapsedMs = performance.now() - startCall;
      setLatency(Math.round(data?.latency ?? elapsedMs));

      const transcript = (data?.transcript || "").trim();
      const aiResponse = (data?.response || "").trim();

      // Trigger safety layer modal on crisis detection
      if (data?.crisis) {
        onCrisisDetected();
        setStatus("Safety resources triggered.");
        setProcessing(false);
        // Display local text and speak crisis response
        setMessages((prev) => [...prev, { sender: "ai", text: aiResponse }]);
        await playAudio(data.audio);
        return;
      }

      if (data?.ok && transcript && transcript.toLowerCase() !== "speech not detected") {
        setMessages((prev) => [...prev, { sender: "user", text: transcript }]);
        setDetectedEmotion(data?.emotion || "neutral");
      }

      if (aiResponse) {
        setMessages((prev) => [...prev, { sender: "ai", text: aiResponse }]);
      }

      // If a wellness tool was triggered by voice intent, launch overlay
      if (data?.tool) {
        setTimeout(() => {
          onTriggerTool(data.tool);
        }, 1200);
      }

      await playAudio(data?.audio);
    } catch (error) {
      console.error("Voice pipeline failed:", error);
      setMessages((prev) => [
        ...prev,
        { sender: "ai", text: "I hit a connection snag. Please tap the orb and try speaking again." },
      ]);
      setStatus("Snag occurred. Click orb to retry.");
      setAssistantState("idle");
    } finally {
      setProcessing(false);
      audioChunks.current = [];
    }
  };

  const handleOrbClick = () => {
    if (recording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <div className="voice-interface">
      {/* Central Visualizer Orb & Rings */}
      <div className="orb-system">
        <div className="orb-ring-outer"></div>
        <div className="orb-ring-inner"></div>
        <div
          id="voice-trigger-orb"
          className={`voice-orb ${recording ? "recording" : ""} ${processing ? "processing" : ""}`}
          onClick={handleOrbClick}
        >
          <span className="voice-orb-icon">
            {recording ? "⏹️" : processing ? "✨" : "🎤"}
          </span>
        </div>
      </div>

      {/* 32-bar Waveform Visualizer */}
      <div className={`waveform-container ${recording ? "active" : ""}`}>
        {Array.from({ length: 32 }).map((_, index) => (
          <div key={index} className="waveform-bar" />
        ))}
      </div>

      {/* Voice Status Text */}
      <div className="voice-status-text">{status}</div>

      {/* Auto-listening Continuous Conversation Toggle */}
      <div className="voice-options">
        <div
          id="hands-free-toggle-container"
          className={`toggle-control ${autoListen ? "active" : ""}`}
          onClick={() => setAutoListen(!autoListen)}
        >
          <div className="toggle-switch"></div>
          <span>Hands-Free Auto-Listening</span>
        </div>

        <button 
          id="switch-to-chat-btn"
          className="voice-text-switch-btn" 
          onClick={() => {
            stopAllAudio();
            clearAllTimers();
            setMode("text");
          }}
          title="Switch to Chat Space"
        >
          💬 Chat Space
        </button>
      </div>

      {/* Conversation transcription history */}
      {messages.length > 0 && (
        <div className="voice-chat-feed">
          {messages.map((msg, index) => (
            <div key={index} className={msg.sender === "user" ? "user-msg" : "ai-msg"}>
              {msg.sender === "user" ? "You: " : "VOX: "}
              {msg.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default VoiceMode;
