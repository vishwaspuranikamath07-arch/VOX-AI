// eslint-disable-next-line no-unused-vars
async function sendVoice(audioBlob){

const formData=new FormData()
const ext = audioBlob.type && audioBlob.type.includes("wav") ? "wav" : "webm"
formData.append("file", audioBlob, `voice.${ext}`)

const res=await fetch("http://127.0.0.1:8000/voice",{
method:"POST",
body:formData
})

const data=await res.json()

document.getElementById("latency").innerText =
"Latency: "+((data.latency || 0) / 1000).toFixed(2)+" sec"


const chat=document.getElementById("chat")

// USER MESSAGE
if(data.ok && data.transcript && data.transcript.toLowerCase() !== "speech not detected"){

let user=document.createElement("div")
user.className="user"
user.textContent=data.transcript
chat.appendChild(user)

}

// AI MESSAGE
if(data.response){

let ai=document.createElement("div")
ai.className="ai"
ai.textContent=data.response
chat.appendChild(ai)

}

// PLAY AUDIO
if(data.audio){

let audio=new Audio("data:audio/mpeg;base64,"+data.audio)
audio.play().catch(() => {
  const status = document.getElementById("status")
  if (status) {
    status.textContent = "Audio blocked by browser. Interact and try again."
  }
})

}

chat.scrollTop = chat.scrollHeight

}
