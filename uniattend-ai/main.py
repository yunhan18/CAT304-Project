
import os
import json
import secrets
import threading
import asyncio
import cv2
import numpy as np

from fastapi import (
    FastAPI, File, Form, UploadFile,
    HTTPException, Depends, Request, Response
)
from fastapi.security import APIKeyHeader
from face_recognition import FaceRecognitionEngine
from starlette.concurrency import run_in_threadpool

from starlette.requests import ClientDisconnect

from liveness_worker_client import (
    MAX_VIDEO_SIZE,
    LivenessWorkerError,
    LivenessWorkerTimeout,
    validate_challenge_steps,
    run_liveness_worker
)

from liveness_identity import (
    extract_liveness_embedding
)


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
liveness_slot = threading.BoundedSemaphore(1)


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

# Shared liveness request processing
async def process_liveness(
    request: Request,
    steps: str,
    include_identity: bool = False
):

    # Validate the supplied challenge sequence
    expected_steps = steps.split(",")

    if not validate_challenge_steps(expected_steps):

        raise HTTPException(

            status_code=400,

            detail="Invalid liveness challenge sequence."

        )

    # Only accept WebM video
    content_type = request.headers.get(
        "content-type",
        ""
    )

    content_type = (
        content_type.split(";")[0].strip().lower()
    )

    if content_type != "video/webm":

        raise HTTPException(

            status_code=415,

            detail="Only WebM videos are supported."

        )

    # Limit concurrent analysis requests
    if not liveness_slot.acquire(blocking=False):

        raise HTTPException(

            status_code=429,

            detail="Liveness analysis is busy. Please try again."

        )

    try:

        video_data = bytearray()

        # Read the video directly into bounded memory
        try:

            async with asyncio.timeout(10):

                async for chunk in request.stream():

                    if (
                        len(video_data) + len(chunk)
                        > MAX_VIDEO_SIZE
                    ):

                        raise HTTPException(

                            status_code=413,

                            detail="Video exceeds the 5 MB limit."

                        )

                    video_data.extend(chunk)

        except TimeoutError:

            raise HTTPException(

                status_code=408,

                detail="Video upload timed out."

            )

        except ClientDisconnect:

            raise HTTPException(

                status_code=400,

                detail="Video upload interrupted."

            )

        if not video_data:

            raise HTTPException(

                status_code=400,

                detail="Liveness video is required."

            )

        # Preliminary WebM signature validation
        if not video_data.startswith(
            b"\x1a\x45\xdf\xa3"
        ):

            raise HTTPException(

                status_code=400,

                detail="Invalid WebM video."

            )

        video_bytes = bytes(video_data)

        # Execute liveness analysis outside the async event loop
        try:

            result = await run_in_threadpool(

                run_liveness_worker,

                video_bytes,

                expected_steps

            )

        except LivenessWorkerTimeout:

            raise HTTPException(

                status_code=503,

                detail="Liveness analysis timed out."

            )

        except LivenessWorkerError:

            raise HTTPException(

                status_code=503,

                detail="Liveness analysis service is unavailable."

            )

        identity_timestamps = result.pop(
            "identity_frame_timestamps_ms"
        )

        response = {

            "success": True,

            **result

        }

        # Preserve the original liveness-only behaviour
        if not include_identity:

            return response

        response["liveness_passed"] = result["passed"]

        response["identity_consistent"] = None

        # Never extract an embedding from a failed recording
        if not result["passed"]:

            return response

        try:

            embedding = await run_in_threadpool(

                extract_liveness_embedding,

                video_bytes,

                identity_timestamps,

                engine,

                model_lock,

                THRESHOLD

            )

        except ValueError:

            response["passed"] = False

            response["identity_consistent"] = False

            response["message"] = (
                "Facial identity consistency check failed."
            )

            return response

        except Exception as error:

            print(
                "Identity analysis failed:",
                type(error).__name__
            )

            raise HTTPException(

                status_code=503,

                detail="Facial identity analysis is unavailable."

            )

        # Return embedding only after both checks pass
        response.update({

            "identity_consistent": True,

            "embedding_size": len(embedding),

            "model": MODEL_NAME,

            "embedding": embedding.tolist()

        })

        return response

    finally:

        liveness_slot.release()

# Endpoint 4: Liveness analysis only
@app.post(
    "/analyze-liveness",
    dependencies=[Depends(authenticate_service)]
)
async def analyze_liveness(
    request: Request,
    steps: str = ""
):

    return await process_liveness(
        request,
        steps,
        include_identity=False
    )


# Endpoint 5: Extract identity from validated video
@app.post(
    "/extract-live-embedding",
    dependencies=[Depends(authenticate_service)]
)
async def extract_live_embedding(
    request: Request,
    response: Response,
    steps: str = ""
):

    response.headers["Cache-Control"] = "no-store"

    return await process_liveness(
        request,
        steps,
        include_identity=True
    )