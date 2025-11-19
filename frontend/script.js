const PROXY_URL = "ws://localhost:9080";

const authModeSelect = document.getElementById("authMode");
const vertexConfig = document.getElementById("vertexConfig");
const geminiConfig = document.getElementById("geminiConfig");
const connectBtn = document.getElementById("connectBtn");
const micBtn = document.getElementById("micBtn");
const statusSpan = document.getElementById("status");
const transcriptionDiv = document.getElementById("transcription");
const mainSection = document.getElementById("mainSection");
const configSection = document.querySelector(".config-section");

let isRecording = false;
let geminiLiveApi = null;
let liveAudioInputManager = null;

authModeSelect.addEventListener("change", () => {
  if (authModeSelect.value === "vertex") {
    vertexConfig.classList.remove("hidden");
    geminiConfig.classList.add("hidden");
  } else {
    vertexConfig.classList.add("hidden");
    geminiConfig.classList.remove("hidden");
  }
});

connectBtn.addEventListener("click", () => {
  const mode = authModeSelect.value;
  let config = {};

  if (mode === "vertex") {
    const projectId = document.getElementById("projectId").value;
    const token = document.getElementById("accessToken").value;
    if (!projectId || !token) {
      alert("Please provide Project ID and Access Token");
      return;
    }
    config = { bearer_token: token, project_id: projectId, location: "us-central1" };
  } else {
    const apiKey = document.getElementById("apiKey").value;
    if (!apiKey) {
      alert("Please provide API Key");
      return;
    }
    config = { api_key: apiKey };
  }

  initializeGemini(config);
});

function initializeGemini(config) {
  geminiLiveApi = new GeminiLiveAPI(PROXY_URL);
  liveAudioInputManager = new LiveAudioInputManager();
  const liveAudioOutputManager = new LiveAudioOutputManager();

  geminiLiveApi.onConnectionStarted = () => {
    statusSpan.textContent = "Connected";
    statusSpan.style.color = "green";
    configSection.classList.add("hidden");
    mainSection.classList.remove("hidden");
  };

  let currentParagraph = null;

  geminiLiveApi.onReceiveResponse = async (response) => {
    if (response.type === "TEXT") {
      if (!currentParagraph) {
        currentParagraph = document.createElement("p");
        currentParagraph.className = "model-msg";
        transcriptionDiv.appendChild(currentParagraph);
      }
      currentParagraph.textContent += response.data;
    } else if (response.type === "TRANSCRIPTION") {
      const lastChild = transcriptionDiv.lastElementChild;
      if (lastChild && lastChild.classList.contains("user-msg")) {
        lastChild.textContent += response.data;
      } else {
        const userMsg = document.createElement("p");
        userMsg.className = "user-msg";
        userMsg.textContent = "You: " + response.data;
        transcriptionDiv.appendChild(userMsg);
      }
      currentParagraph = null; // Reset current paragraph for model response
    } else if (response.type === "AUDIO") {
      await liveAudioOutputManager.playAudioChunk(response.data);
    } else {
      console.log("Received non-text response:", response);
    }

    if (response.endOfTurn) {
      console.log("Appending Turn Complete message to UI");
      const turnCompleteMsg = document.createElement("p");
      turnCompleteMsg.className = "system-msg";
      turnCompleteMsg.textContent = "--- Turn Complete ---";
      turnCompleteMsg.style.color = "orange";
      turnCompleteMsg.style.fontSize = "0.8em";
      transcriptionDiv.appendChild(turnCompleteMsg);
      currentParagraph = null;
    }

    if (response.interrupted) {
      console.log("Interrupted!");
      liveAudioOutputManager.stop();
      const interruptedMsg = document.createElement("p");
      interruptedMsg.className = "system-msg";
      interruptedMsg.textContent = "--- Interrupted ---";
      interruptedMsg.style.color = "red";
      interruptedMsg.style.fontSize = "0.8em";
      transcriptionDiv.appendChild(interruptedMsg);
      currentParagraph = null;
    }

    transcriptionDiv.parentElement.scrollTop = transcriptionDiv.parentElement.scrollHeight;
  };

  geminiLiveApi.onErrorMessage = (msg) => {
    statusSpan.textContent = "Error: " + msg;
    statusSpan.style.color = "red";
  };

  geminiLiveApi.onClose = () => {
    statusSpan.textContent = "Disconnected";
    statusSpan.style.color = "gray";
    micBtn.innerHTML = '<span class="material-icons">mic_off</span>';
    micBtn.classList.remove("active");
    isRecording = false;
    liveAudioInputManager.disconnectMicrophone();
  };

  geminiLiveApi.connect(config);

  liveAudioInputManager.onNewAudioRecordingChunk = (chunk) => {
    geminiLiveApi.sendAudioMessage(chunk);
  };
}

micBtn.addEventListener("click", async () => {
  if (!isRecording) {
    await liveAudioInputManager.connectMicrophone();
    isRecording = true;
    micBtn.innerHTML = '<span class="material-icons">mic</span>';
    micBtn.classList.add("active");
    statusSpan.textContent = "Listening...";
  } else {
    liveAudioInputManager.disconnectMicrophone();
    isRecording = false;
    micBtn.innerHTML = '<span class="material-icons">mic_off</span>';
    micBtn.classList.remove("active");
    statusSpan.textContent = "Connected (Idle)";
  }
});
