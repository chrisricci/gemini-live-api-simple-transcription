# Simple Transcriber with Gemini Live API

This project demonstrates a real-time audio transcription and interaction application using the Gemini Live API.

## Features

-   **Real-time Transcription**: Transcribes user speech in real-time.
-   **Audio & Text Responses**: Receives both text and audio responses from the Gemini model.
-   **Echo Cancellation**: Configured to prevent audio feedback loops.
-   **Interruption Handling**: Automatically stops playback when the user speaks or the model interrupts.
-   **Voice Activity Detection (VAD)**: Tuned for natural turn-taking.

## Structure

-   `frontend/`: A vanilla JavaScript/HTML frontend.
-   `backend/`: A Python WebSocket proxy for the Gemini API.

## Setup

1.  **Backend**:
    ```bash
    cd backend
    uv run main.py
    ```
2.  **Frontend**:
    ```bash
    cd frontend
    python3 -m http.server 8000
    ```
3.  **Usage**:
    Open `http://localhost:8000` in your browser.
