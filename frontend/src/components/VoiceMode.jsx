import { useEffect, useRef, useState, useCallback } from "react";

// ─── Constants ─────────────────────────────────────────────────────────────
const BASE_URL = import.meta.env.VITE_BACKEND_URL || "http://127.0.0.1:8000";
const STREAM_URL = `${BASE_URL}/voice/stream`;

const MAX_RECORDING_MS   = 12000;
const SILENCE_STOP_MS    = 2000;
const MIN_RECORDING_MS   = 900;
const VAD_INTERVAL_MS    = 120;
const CHUNK_MS           = 250;
const SPEECH_RMS_THRESHOLD = 0.015;

let _msgIdCounter = 0;
const nextId = () => ++_msgIdCounter;

// ─── Component ─────────────────────────────────────────────────────────────
function VoiceMode({
  session_id,
  setLatency,
  setDetectedEmotion,
  onCrisisDetected,
  onTriggerTool,
  setMode,
  setAssistantState,
}) {
  const [recording,   setRecording]   = useState(false);
  const [processing,  setProcessing]  = useState(false);
  const [messages,    setMessages]    = useState([]);
  const [status,      setStatus]      = useState("Click the orb to start talking.");
  const [autoListen,  setAutoListen]  = useState(true);

  // ── MediaRecorder / VAD refs ──────────────────────────────────────────
  const mediaRecorder        = useRef(null);
  const audioChunks          = useRef([]);
  const streamRef            = useRef(null);
  const maxDurationTimerRef  = useRef(null);
  const recordingStartedAtRef= useRef(0);
  const lastSpeechAtRef      = useRef(0);

  const audioContextRef      = useRef(null);
  const analyserRef          = useRef(null);
  const sourceNodeRef        = useRef(null);
  const vadIntervalRef       = useRef(null);
  const autoListenTimerRef   = useRef(null);

  // ── Playback refs ─────────────────────────────────────────────────────
  const currentAudioRef      = useRef(null);
  const currentAudioUrlRef   = useRef(null);

  // ── Web Speech API refs (live transcript) ─────────────────────────────
  const recognitionRef       = useRef(null);
  const liveMessageIdRef     = useRef(null);  // id of the "live" message bubble

  // ─── Cleanup on unmount ──────────────────────────────────────────────
  useEffect(() => {
    return () => {
      clearAllTimers();
      stopAllAudio();
      stopSpeechRecognition();
    };
  }, []);

  // ─── Utility: clear timers ───────────────────────────────────────────
  const clearAllTimers = () => {
    if (maxDurationTimerRef.current)  clearTimeout(maxDurationTimerRef.current);
    if (vadIntervalRef.current)       clearInterval(vadIntervalRef.current);
    if (autoListenTimerRef.current)   clearTimeout(autoListenTimerRef.current);
  };

  // ─── Utility: stop playback ──────────────────────────────────────────
  const stopAllAudio = () => {
    if (sourceNodeRef.current) {
      try { sourceNodeRef.current.disconnect(); } catch (_) {}
    }
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch (_) {}
    }
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
    }
    if (currentAudioUrlRef.current) {
      URL.revokeObjectURL(currentAudioUrlRef.current);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
  };

  // ─── VAD ────────────────────────────────────────────────────────────
  const stopVoiceActivityDetection = () => {
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (sourceNodeRef.current) {
      try { sourceNodeRef.current.disconnect(); } catch (_) {}
      sourceNodeRef.current = null;
    }
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch (_) {}
      audioContextRef.current = null;
    }
    analyserRef.current = null;
  };

  const startVoiceActivityDetection = async (stream) => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const context  = new AudioCtx();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.8;

      const source = context.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = context;
      analyserRef.current     = analyser;
      sourceNodeRef.current   = source;

      lastSpeechAtRef.current  = Date.now();
      const timeDomain = new Uint8Array(analyser.fftSize);

      vadIntervalRef.current = setInterval(() => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(timeDomain);

        let sumSquares = 0;
        for (let i = 0; i < timeDomain.length; i++) {
          const n = (timeDomain[i] - 128) / 128;
          sumSquares += n * n;
        }
        const rms = Math.sqrt(sumSquares / timeDomain.length);
        const now = Date.now();

        if (rms > SPEECH_RMS_THRESHOLD) lastSpeechAtRef.current = now;

        const elapsed  = now - recordingStartedAtRef.current;
        const silence  = now - lastSpeechAtRef.current;
        if (elapsed > MIN_RECORDING_MS && silence >= SILENCE_STOP_MS) {
          stopRecording();
        }
      }, VAD_INTERVAL_MS);
    } catch (err) {
      console.warn("VAD init failed:", err);
    }
  };

  // ─── Web Speech API — live transcript ───────────────────────────────
  const startSpeechRecognition = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return; // not supported — graceful degradation

    try {
      const rec = new SR();
      rec.continuous      = true;
      rec.interimResults  = true;
      rec.lang            = "en-IN";  // Indian-English default; adjust as needed
      rec.maxAlternatives = 1;

      liveMessageIdRef.current = null; // reset

      rec.onresult = (event) => {
        let finalPart   = "";
        let interimPart = "";

        for (let i = 0; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalPart += event.results[i][0].transcript;
          } else {
            interimPart += event.results[i][0].transcript;
          }
        }

        const displayText = (finalPart + interimPart).trim();
        if (!displayText) return;

        const existingId = liveMessageIdRef.current;
        if (existingId !== null) {
          // Update the existing live bubble in place
          setMessages((prev) =>
            prev.map((m) =>
              m.id === existingId ? { ...m, text: displayText } : m
            )
          );
        } else {
          // Create a new live bubble and record its id
          const id = nextId();
          liveMessageIdRef.current = id;
          setMessages((prev) => [
            ...prev,
            { id, sender: "user", text: displayText, live: true },
          ]);
        }
      };

      rec.onerror = (e) => {
        // "no-speech" and "aborted" are expected; others worth logging
        if (!["no-speech", "aborted"].includes(e.error)) {
          console.warn("SpeechRecognition error:", e.error);
        }
      };

      rec.start();
      recognitionRef.current = rec;
    } catch (err) {
      console.warn("SpeechRecognition could not start:", err);
    }
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (_) {}
      recognitionRef.current = null;
    }
  };

  // ─── Recording lifecycle ─────────────────────────────────────────────
  const startRecording = async () => {
    if (recording || processing) return;

    // Stop any playing audio
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }

    try {
      const stream   = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

      streamRef.current          = stream;
      mediaRecorder.current      = new MediaRecorder(stream, { mimeType });
      audioChunks.current        = [];
      liveMessageIdRef.current   = null; // reset live bubble id

      mediaRecorder.current.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunks.current.push(e.data);
      };

      mediaRecorder.current.onstop = () => {
        sendAudioStream(mimeType);
      };

      mediaRecorder.current.start(CHUNK_MS);
      recordingStartedAtRef.current = Date.now();
      lastSpeechAtRef.current       = recordingStartedAtRef.current;

      setRecording(true);
      setStatus("Listening… (Speak naturally)");
      setAssistantState("listening");

      // Start live transcript display in parallel with recording
      startSpeechRecognition();
      await startVoiceActivityDetection(stream);

      maxDurationTimerRef.current = setTimeout(stopRecording, MAX_RECORDING_MS);
    } catch (err) {
      console.error("Microphone access failed:", err);
      setStatus("Microphone permission denied.");
    }
  };

  const stopRecording = () => {
    if (!mediaRecorder.current || mediaRecorder.current.state === "inactive") return;

    clearAllTimers();
    stopVoiceActivityDetection();
    stopSpeechRecognition();

    mediaRecorder.current.stop();
    setRecording(false);
    setProcessing(true);
    setStatus("VOX is listening and reflecting…");
    setAssistantState("thinking");

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  // ─── Audio playback helper ───────────────────────────────────────────
  const playAudioFromChunks = async (binaryChunks) => {
    if (!binaryChunks.length) {
      setStatus("VOX completed talking.");
      setAssistantState("idle");
      if (autoListen) autoListenTimerRef.current = setTimeout(startRecording, 450);
      return;
    }

    // Stop any existing playback
    if (currentAudioRef.current) currentAudioRef.current.pause();
    if (currentAudioUrlRef.current) URL.revokeObjectURL(currentAudioUrlRef.current);

    // Combine all Uint8Array chunks → single Blob
    const totalLen = binaryChunks.reduce((s, c) => s + c.length, 0);
    const combined = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of binaryChunks) { combined.set(c, offset); offset += c.length; }

    const blob = new Blob([combined], { type: "audio/mpeg" });
    const url  = URL.createObjectURL(blob);
    currentAudioUrlRef.current = url;

    const audio = new Audio(url);
    currentAudioRef.current = audio;

    audio.onended = () => {
      setStatus("VOX is waiting for you.");
      setAssistantState("idle");
      if (autoListen) autoListenTimerRef.current = setTimeout(startRecording, 450);
    };

    try {
      setStatus("VOX speaking…");
      setAssistantState("speaking");
      await audio.play();
    } catch (err) {
      console.error("Audio playback failed:", err);
      setStatus("Playback blocked. Tap the orb to talk.");
      setAssistantState("idle");
    }
  };

  // ─── Core: streaming fetch → NDJSON reader ───────────────────────────
  const sendAudioStream = async (mimeType) => {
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

    const liveId = liveMessageIdRef.current; // may be null if SpeechRecognition unsupported
    const callStart = performance.now();

    try {
      const blob     = new Blob(audioChunks.current, { type: mimeType });
      const formData = new FormData();
      formData.append("file",       blob, "voice.webm");
      formData.append("session_id", session_id);

      const response = await fetch(STREAM_URL, { method: "POST", body: formData });
      if (!response.ok) throw new Error(`Server error ${response.status}`);

      const reader  = response.body.getReader();
      const decoder = new TextDecoder();
      let   lineBuf = "";
      const audioChunksBin = []; // collected Uint8Array chunks for playback

      // Helpers to update chat feed
      const commitUserMessage = (text) => {
        if (liveId !== null) {
          // Replace the live (SpeechRecognition) bubble with the accurate Deepgram transcript
          setMessages((prev) =>
            prev.map((m) =>
              m.id === liveId
                ? { ...m, text, live: false }  // finalize the bubble
                : m
            )
          );
        } else {
          // SpeechRecognition wasn't available — add user message now
          setMessages((prev) => [
            ...prev,
            { id: nextId(), sender: "user", text, live: false },
          ]);
        }
      };

      const addAiMessage = (text) => {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), sender: "ai", text, live: false },
        ]);
      };

      // NDJSON stream reader loop
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        lineBuf += decoder.decode(value, { stream: true });
        const lines = lineBuf.split("\n");
        lineBuf = lines.pop(); // keep incomplete last segment

        for (const raw of lines) {
          const line = raw.trim();
          if (!line) continue;

          let event;
          try { event = JSON.parse(line); } catch (_) { continue; }

          switch (event.type) {
            case "transcript": {
              // ✅ Accurate Deepgram transcript — update/create user bubble immediately
              const txt = (event.text || "").trim();
              if (txt && txt.toLowerCase() !== "speech not detected") {
                commitUserMessage(txt);
              }
              break;
            }

            case "response": {
              // ✅ AI text — add AI bubble before audio is ready
              const txt = (event.text || "").trim();
              if (txt) addAiMessage(txt);

              setDetectedEmotion(event.emotion || "neutral");

              if (event.crisis) {
                onCrisisDetected();
                setStatus("Safety resources triggered.");
              }
              if (event.tool) {
                setTimeout(() => onTriggerTool(event.tool), 1200);
              }
              break;
            }

            case "audio_chunk": {
              // Decode base64 → Uint8Array and queue for playback
              if (event.data) {
                const bin = Uint8Array.from(
                  atob(event.data),
                  (c) => c.charCodeAt(0)
                );
                audioChunksBin.push(bin);
              }
              break;
            }

            case "done": {
              const latency = event.latency ?? Math.round(performance.now() - callStart);
              setLatency(latency);
              break;
            }

            case "error": {
              console.warn("Stream error event:", event.message);
              if (event.message?.toLowerCase().includes("speech not detected")) {
                setStatus("I didn't catch that. Please try again.");
              }
              break;
            }

            default:
              break;
          }
        }
      }

      // Process any remaining buffer fragment
      if (lineBuf.trim()) {
        try {
          const event = JSON.parse(lineBuf);
          if (event.type === "audio_chunk" && event.data) {
            const bin = Uint8Array.from(atob(event.data), (c) => c.charCodeAt(0));
            audioChunksBin.push(bin);
          }
        } catch (_) {}
      }

      // ✅ Play audio — all chunks collected, combine and play
      await playAudioFromChunks(audioChunksBin);

    } catch (err) {
      console.error("Voice pipeline failed:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId(),
          sender: "ai",
          text: "I hit a connection snag. Please tap the orb and try speaking again.",
          live: false,
        },
      ]);
      setStatus("Snag occurred. Click orb to retry.");
      setAssistantState("idle");
    } finally {
      setProcessing(false);
      audioChunks.current = [];
    }
  };

  // ─── Orb click handler ───────────────────────────────────────────────
  const handleOrbClick = () => {
    if (recording) stopRecording();
    else startRecording();
  };

  // ─── Render ──────────────────────────────────────────────────────────
  return (
    <div className="voice-interface">
      {/* Central Orb */}
      <div className="orb-system">
        <div className="orb-ring-outer" />
        <div className="orb-ring-inner" />
        <div
          id="voice-trigger-orb"
          className={`voice-orb ${recording ? "recording" : ""} ${processing ? "processing" : ""}`}
          onClick={handleOrbClick}
          role="button"
          aria-label={recording ? "Stop recording" : "Start recording"}
        >
          <span className="voice-orb-icon">
            {recording ? "⏹️" : processing ? "✨" : "🎤"}
          </span>
        </div>
      </div>

      {/* 32-bar Waveform */}
      <div className={`waveform-container ${recording ? "active" : ""}`}>
        {Array.from({ length: 32 }).map((_, i) => (
          <div key={i} className="waveform-bar" />
        ))}
      </div>

      {/* Status */}
      <div className="voice-status-text">{status}</div>

      {/* Controls */}
      <div className="voice-options">
        <div
          id="hands-free-toggle-container"
          className={`toggle-control ${autoListen ? "active" : ""}`}
          onClick={() => setAutoListen((v) => !v)}
        >
          <div className="toggle-switch" />
          <span>Hands-Free Auto-Listening</span>
        </div>

        <button
          id="switch-to-chat-btn"
          className="voice-text-switch-btn"
          onClick={() => {
            stopAllAudio();
            clearAllTimers();
            stopSpeechRecognition();
            setMode("text");
          }}
          title="Switch to Chat Space"
        >
          💬 Chat Space
        </button>
      </div>

      {/* ✅ Conversation transcript — shows live interim + final messages */}
      {messages.length > 0 && (
        <div className="voice-chat-feed">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={msg.sender === "user" ? "user-msg" : "ai-msg"}
            >
              <span className="msg-label">
                {msg.sender === "user" ? "You: " : "VOX: "}
              </span>
              <span className={`msg-text ${msg.live ? "live-transcript" : ""}`}>
                {msg.text}
                {msg.live && <span className="live-cursor" aria-hidden="true">|</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default VoiceMode;
