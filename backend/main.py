import asyncio
import json
import logging
import os
import websockets
from websockets.asyncio.server import serve
from websockets.asyncio.client import connect

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Default to Vertex AI host
VERTEX_HOST = "us-central1-aiplatform.googleapis.com"
GEMINI_HOST = "generativelanguage.googleapis.com"

async def proxy_task(source_websocket, target_websocket, direction):
    try:
        async for message in source_websocket:
            logger.info(f"Sending {direction}: {message}")
            #logger.info(f"Proxying {direction}: {len(message)} bytes")
            await target_websocket.send(message)
    except websockets.exceptions.ConnectionClosed as e:
        logger.info(f"{direction} connection closed: code={e.code}, reason={e.reason}")
    except Exception as e:
        logger.error(f"Error in {direction} proxy: {e}")
    finally:
        try:
            await target_websocket.close()
        except:
            pass

async def handle_client(client_websocket):
    logger.info("New client connection...")
    try:
        # Wait for the first message from the client (auth)
        auth_message = await client_websocket.recv()
        auth_data = json.loads(auth_message)
    except Exception as e:
        logger.error(f"Error receiving auth message: {e}")
        await client_websocket.close(code=1008, reason="Auth message missing or invalid")
        return

    target_url = ""
    headers = {"Content-Type": "application/json"}

    if "bearer_token" in auth_data:
        bearer_token = auth_data["bearer_token"]
        project_id = auth_data.get("project_id")
        
        if not project_id:
             logger.error("Error: Project ID missing for Vertex AI.")
             await client_websocket.close(code=1008, reason="Project ID missing")
             return

        headers["Authorization"] = f"Bearer {bearer_token}"
        # Use the exact URL structure from the demo app/notebook for Vertex
        target_url = f"wss://{VERTEX_HOST}/ws/google.cloud.aiplatform.v1beta1.LlmBidiService/BidiGenerateContent"
        logger.info(f"Connecting to Vertex AI: {target_url}")

    elif "api_key" in auth_data:
        api_key = auth_data["api_key"]
        # Use the URL for Gemini API (AI Studio)
        # Note: The user reported 404 with v1alpha. Trying v1beta1 or just checking if the path is correct.
        # Standard Gemini API WebSocket URL:
        target_url = f"wss://{GEMINI_HOST}/ws/google.ai.generativelanguage.v1alpha.GenerativeService/BidiGenerateContent?key={api_key}"
        logger.info(f"Connecting to Gemini API: {target_url}")
    else:
        logger.error("Error: No valid credentials found.")
        await client_websocket.close(code=1008, reason="Credentials missing")
        return

    try:
        async with connect(target_url, additional_headers=headers) as server_websocket:
            logger.info("Connected to Google API")
            
            client_to_server = asyncio.create_task(
                proxy_task(client_websocket, server_websocket, "client->server")
            )
            server_to_client = asyncio.create_task(
                proxy_task(server_websocket, client_websocket, "server->client")
            )
            
            await asyncio.gather(client_to_server, server_to_client)
    except Exception as e:
        logger.error(f"Failed to connect to Google API: {e}")
        await client_websocket.close(code=1011, reason="Upstream connection failed")

async def main():
    logger.info("Starting WebSocket server on localhost:9080...")
    async with serve(handle_client, "localhost", 9080):
        await asyncio.get_running_loop().create_future()  # Run forever

if __name__ == "__main__":
    asyncio.run(main())
