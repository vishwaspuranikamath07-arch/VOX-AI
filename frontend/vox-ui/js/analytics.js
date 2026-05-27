let total = localStorage.getItem("totalRequests") || 0
let latency = localStorage.getItem("avgLatency") || 0
let voice = localStorage.getItem("voiceCount") || 0

document.getElementById("totalRequests").innerText = total
document.getElementById("avgLatency").innerText = latency + " ms"
document.getElementById("voiceCount").innerText = voice