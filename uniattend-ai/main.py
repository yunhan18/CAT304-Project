
import os
import json
import secrets
import threading
import cv2
import numpy as np

from fastapi import (
    FastAPI, File, Form, UploadFile,
    HTTPException, Depends
)
from fastapi.security import APIKeyHeader
from face_recognition import FaceRecognitionEngine


# Configuration
THRESHOLD = 0.50
EMBEDDING_SIZE = 512
MAX_IMAGE_SIZE = 5 * 1024 * 1024
MODEL_NAME = "buffalo_l"

SERVICE_KEY = os.environ.get("AI_SERVICE_KEY")

if not SERVICE_KEY:
    raise RuntimeError("AI_SERVICE_KEY is not configured.")


# Initialize FastAPI application
app = FastAPI(
    title="UniAttend AI Facial Recognition API",
    description="AI facial verification service for UniAttend",
    version="1.0.0"
)


# Initialize AI engine only once
engine = FaceRecognitionEngine()
model_lock = threading.Lock()


# Protect internal AI endpoints
api_key_header = APIKeyHeader(
    name="X-AI-Service-Key"
)


def authenticate_service(
    api_key: str = Depends(api_key_header)
):
    if not secrets.compare_digest(
        api_key, SERVICE_KEY
    ):
        raise HTTPException(
            status_code=403,
            detail="Invalid service key."
        )


# Convert uploaded image into OpenCV format
def decode_image(file: UploadFile):

    contents = file.file.read(MAX_IMAGE_SIZE + 1)

    if len(contents) == 0:
        raise HTTPException(
            status_code=400,
            detail="Empty image file."
        )

    if len(contents) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds the 5 MB limit."
        )

    image_array = np.frombuffer(
        contents, dtype=np.uint8
    )

    try:
        image = cv2.imdecode(
            image_array,
            cv2.IMREAD_COLOR
        )
    except cv2.error:
        image = None

    if image is None:
        raise HTTPException(
            status_code=400,
            detail="Invalid image file."
        )

    return image


# Endpoint 1: Check API status
@app.get("/health")
def health_check():

    return {
        "status": "running",
        "service": "UniAttend AI",
        "model": MODEL_NAME,
        "threshold": THRESHOLD
    }


# Endpoint 2: Extract facial embedding
@app.post(
    "/extract-embedding",
    dependencies=[Depends(authenticate_service)]
)
def extract_embedding(
    file: UploadFile = File(...)
):

    image = decode_image(file)

    try:
        with model_lock:
            embedding = engine.extract_embedding(image)

        return {
            "success": True,
            "model": MODEL_NAME,
            "embedding_size": len(embedding),
            "embedding": embedding.tolist()
        }

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )


# Endpoint 3: Verify facial identity
@app.post(
    "/verify-face",
    dependencies=[Depends(authenticate_service)]
)
def verify_face(
    file: UploadFile = File(...),
    registered_embedding: str = Form(...)
):

    # Validate registered embedding
    try:
        embedding_data = json.loads(registered_embedding)

        stored_embedding = np.asarray(
            embedding_data,
            dtype=np.float32
        )

        if stored_embedding.shape != (EMBEDDING_SIZE,):
            raise ValueError("Invalid embedding size values.")

        if not np.all(np.isfinite(stored_embedding)):
            raise ValueError("Invalid embedding values.")

        if np.any(np.abs(stored_embedding) > 1.0001):
            raise ValueError("Invalid normalized embedding.")

        if np.linalg.norm(stored_embedding) == 0:
            raise ValueError("Invalid zero embedding.")

    except (ValueError, TypeError, OverflowError):
        raise HTTPException(
            status_code=400,
            detail="Invalid registered facial embedding."
        )

    # Decode uploaded facial image
    image = decode_image(file)

    try:
        # Generate live facial embedding
        with model_lock:
            live_embedding = engine.extract_embedding(image)

        # Compare registered and live embeddings
        result = engine.verify_face(
            stored_embedding,
            live_embedding,
            THRESHOLD
        )

        return {
            "success": True,
            "matched": result["matched"],
            "similarity": round(result["similarity"], 4),
            "threshold": result["threshold"],
            "message": (
                "Facial verification successful."
                if result["matched"]
                else "Facial verification failed."
            )
        }

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )
