class GeminiLiveResponseMessage {
  constructor(data) {
    this.data = "";
    this.type = "";
    this.endOfTurn = data?.serverContent?.turnComplete;
    this.interrupted = data?.serverContent?.interrupted;
    console.log("Server Content:", data?.serverContent);
    console.log("Turn Complete:", this.endOfTurn);
    if (this.endOfTurn) {
      console.log("Turn Complete!");
    }

    const parts = data?.serverContent?.modelTurn?.parts;
    console.log("Parsing message:", data);
    if (data?.serverContent) {
      console.log("ServerContent keys:", Object.keys(data.serverContent));
      console.log("turnComplete value:", data.serverContent.turnComplete);
      console.log("turn_complete value:", data.serverContent.turn_complete);
    }

    if (data?.setupComplete) {
      this.type = "SETUP COMPLETE";
    } else if (data?.serverContent?.inputTranscription?.text) {
      this.data = data.serverContent.inputTranscription.text;
      this.type = "TRANSCRIPTION";
    } else if (data?.serverContent?.outputTranscription?.text) {
      this.data = data.serverContent.outputTranscription.text;
      this.type = "TEXT";
    } else if (parts?.length && parts[0].text) {
      this.data = parts[0].text;
      this.type = "TEXT";
    } else if (parts?.length && parts[0].inlineData) {
      this.data = parts[0].inlineData.data;
      this.type = "AUDIO";
    } else {
      this.type = "UNKNOWN";
    }
  }
}

class GeminiLiveAPI {
  constructor(proxyUrl) {
    this.proxyUrl = proxyUrl;
    this.websocket = null;
    this.onReceiveResponse = (message) => { };
    this.onConnectionStarted = () => { };
    this.onErrorMessage = (message) => { };
    this.onClose = () => { };
  }

  connect(config) {
    this.websocket = new WebSocket(this.proxyUrl);

    this.websocket.onopen = () => {
      console.log("WebSocket Connected");
      this.sendInitialSetupMessages(config);
      this.onConnectionStarted();
    };

    this.websocket.onmessage = async (event) => {
      let messageData;
      try {
        if (event.data instanceof Blob) {
          const text = await event.data.text();
          messageData = JSON.parse(text);
        } else {
          messageData = JSON.parse(event.data);
        }
      } catch (e) {
        console.error("Error parsing message:", e, event.data);
        return;
      }

      const message = new GeminiLiveResponseMessage(messageData);
      this.onReceiveResponse(message);
    };

    this.websocket.onerror = (event) => {
      console.error("WebSocket Error:", event);
      this.onErrorMessage("Connection error");
    };

    this.websocket.onclose = (event) => {
      console.log("WebSocket Closed:", event);
      this.onClose();
    };
  }

  disconnect() {
    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }
  }

  sendInitialSetupMessages(config) {
    // Send auth config first
    this.sendMessage(config);

    // Send session setup
    const sessionSetupMessage = {
      setup: {
        model: `projects/${config.project_id || 'unknown'}/locations/us-central1/publishers/google/models/gemini-live-2.5-flash-preview-native-audio-09-2025`, // gemini-2.0-flash-live-preview-04-09
        generation_config: {
          response_modalities: ["AUDIO"],
        },
        input_audio_transcription: {},
        output_audio_transcription: {},
        realtime_input_config: {
          automatic_activity_detection: {
            end_of_speech_sensitivity: "END_SENSITIVITY_LOW",
            silence_duration_ms: 500
          }
        }
      },
    };
    // If using API Key, the model resource name might be different or not needed in the same way.
    // But let's send a generic setup.
    // Actually, for simple transcription, we might want the model to just listen and transcribe.
    // But Gemini Live is conversational. It will reply.
    // If we just want transcription, we might need to instruct it to "Repeat what I say" or just use it as is and display what it thinks we said?
    // Wait, the user asked to "transcribe the audio that is recieved".
    // Gemini Live API sends back "User" turn recognition?
    // No, it sends back "Model" responses.
    // If we want transcription of USER audio, we rely on the model's understanding?
    // Actually, the API might send back intermediate transcripts of user input?
    // Let's check the docs or the `websocket-demo-app`.
    // The `websocket-demo-app` logs "Gemini said: ...".
    // It doesn't seem to show user transcription from the server.
    // However, usually these real-time APIs do send back user transcript.
    // Let's check `GeminiLiveResponseMessage` class in `gemini-live-api.js` of the demo.
    // It only checks `serverContent.modelTurn`.
    // There might be `serverContent.turnComplete` or other fields.
    // There is `toolCall` etc.
    // If the user wants "transcription", they might mean "Speech to Text".
    // Gemini Live is S2S/S2T.
    // If the user speaks, the model replies.
    // If the user wants to see what THEY said, we might need to look for specific server messages.
    // But the prompt says "transcribe the audio that is recieved by the gemini api".
    // But the prompt says "transcribe the audio that is recieved".
    // This usually means "STT".
    // If Gemini Live doesn't provide user transcript, we might be just getting the model's response.
    // But maybe the model can be instructed to "transcribe this"?
    // "You are a transcriber. Repeat exactly what I say."
    // I will add system instructions to the setup.

    sessionSetupMessage.setup.system_instruction = {
      parts: [{ text: "You are a helpful assistant." }]
    };

    this.sendMessage(sessionSetupMessage);
  }

  sendMessage(message) {
    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      this.websocket.send(JSON.stringify(message));
    }
  }

  sendAudioMessage(base64PCM) {
    const message = {
      realtime_input: {
        media_chunks: [
          {
            mime_type: "audio/pcm",
            data: base64PCM,
          },
        ],
      },
    };
    this.sendMessage(message);
  }
}
