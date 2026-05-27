/* eslint-disable no-unused-vars */
let inFlight = false

async function sendMessage(){

const input = document.getElementById("chatInput")
const latencyDiv = document.getElementById("latency")

const text = input.value.trim()

if(!text || inFlight) return

// Show user message
addMessage("user", text)

input.value=""
inFlight = true

const start = performance.now()

try {
const res = await fetch("http://127.0.0.1:8000/chat",{

method:"POST",

headers:{
"Content-Type":"application/json"
},

body:JSON.stringify({
message:text
})

})

const data = await res.json()

const end = performance.now()

latencyDiv.innerText =
"Latency: " + Math.round(end-start) + " ms"

// Show AI response
addMessage("ai", data.response || "No response")
} catch (err) {
console.error(err)
addMessage("ai", "AI server not reachable")
} finally {
inFlight = false
}

}

function addMessage(sender,text){

const chatBoard = document.getElementById("chatBoard")

const msg = document.createElement("div")

if(sender==="user"){

msg.className="text-right"

const bubble = document.createElement("div")
bubble.className = "inline-block bg-blue-600 px-4 py-2 rounded-lg"
bubble.textContent = text
msg.appendChild(bubble)

}

else{

msg.className="text-left"

const bubble = document.createElement("div")
bubble.className = "inline-block bg-slate-700 px-4 py-2 rounded-lg"
bubble.textContent = text
msg.appendChild(bubble)

}

chatBoard.appendChild(msg)

chatBoard.scrollTop = chatBoard.scrollHeight

}
