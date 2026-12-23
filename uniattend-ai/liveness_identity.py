from contextlib import closing

import cv2
import numpy as np

from liveness_video import decode_liveness_video


EMBEDDING_SIZE = 512

REQUIRED_IDENTITY_FRAMES = 7


def validate_identity_embeddings(
    embeddings,
    threshold
):

    # Require all seven checkpoint embeddings
    if len(embeddings) != REQUIRED_IDENTITY_FRAMES:

        raise ValueError(
            "Insufficient facial identity evidence."
        )

    normalized_embeddings = []

    # Validate and normalize each embedding
    for embedding in embeddings:

        vector = np.asarray(
            embedding,
            dtype=np.float32
        )

        if (
            vector.shape != (EMBEDDING_SIZE,)
            or not np.all(np.isfinite(vector))
        ):

            raise ValueError(
                "Invalid facial embedding."
            )

        norm = np.linalg.norm(vector)

        if not np.isfinite(norm) or norm <= 0:

            raise ValueError(
                "Invalid facial embedding norm."
            )

        normalized_embeddings.append(
            vector / norm
        )

    # Compare every pair of checkpoint embeddings
    for i in range(len(normalized_embeddings)):

        for j in range(
            i + 1,
            len(normalized_embeddings)
        ):

            similarity = float(
                np.dot(
                    normalized_embeddings[i],
                    normalized_embeddings[j]
                )
            )

            if similarity < threshold:

                raise ValueError(
                    "Facial identity changed during recording."
                )

    # Use the final center-position embedding
    return normalized_embeddings[-1]


def extract_liveness_embedding(
    video_bytes,
    identity_timestamps,
    engine,
    model_lock,
    threshold
):

    if (
        not isinstance(identity_timestamps, list)
        or len(identity_timestamps)
            != REQUIRED_IDENTITY_FRAMES
        or not all(
            type(timestamp) is int
            and 0 <= timestamp <= 32000
            for timestamp in identity_timestamps
        )
        or any(
            current <= previous
            for previous, current in zip(
                identity_timestamps,
                identity_timestamps[1:]
            )
        )
    ):

        raise ValueError(
            "Invalid identity frame timestamps."
        )

    required_timestamps = set(
        identity_timestamps
    )

    embeddings = []

    extracted_timestamps = []

    # Decode the exact video that passed liveness
    with closing(
        decode_liveness_video(video_bytes)
    ) as frames:

        for timestamp_ms, rgb_frame in frames:

            if timestamp_ms not in required_timestamps:

                continue

            # Convert RGB to OpenCV's BGR format
            bgr_frame = cv2.cvtColor(
                rgb_frame,
                cv2.COLOR_RGB2BGR
            )

            # Use the existing InsightFace engine
            with model_lock:

                embedding = engine.extract_embedding(
                    bgr_frame
                )

            embeddings.append(embedding)

            extracted_timestamps.append(
                timestamp_ms
            )

    if extracted_timestamps != identity_timestamps:

        raise ValueError(
            "Unable to retrieve all identity frames."
        )

    return validate_identity_embeddings(
        embeddings,
        threshold
    )