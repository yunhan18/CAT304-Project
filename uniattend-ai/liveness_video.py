import io
import math

import av
from av.error import FFmpegError


# Video validation configuration
MAX_VIDEO_SIZE = 5 * 1024 * 1024
MAX_DURATION_MS = 32000
MAX_FRAME_COUNT = 1920

MAX_FRAME_WIDTH = 1920
MAX_FRAME_HEIGHT = 1080

ALLOWED_CODECS = {"vp8", "vp9"}

WEBM_SIGNATURE = b"\x1a\x45\xdf\xa3"


def validate_resolution(width, height):

    if (
        width <= 0
        or height <= 0
        or width > MAX_FRAME_WIDTH
        or height > MAX_FRAME_HEIGHT
    ):
        raise ValueError("Unsupported video resolution.")


def decode_liveness_video(video_bytes):

    # Validate video content
    if not isinstance(video_bytes, bytes):
        raise ValueError("Invalid video data.")

    if not video_bytes:
        raise ValueError("Video is empty.")

    if len(video_bytes) > MAX_VIDEO_SIZE:
        raise ValueError("Video exceeds the 5 MB limit.")

    if not video_bytes.startswith(WEBM_SIGNATURE):
        raise ValueError("Invalid WebM video.")

    frame_count = 0
    first_timestamp = None
    previous_timestamp = -1

    try:

        # Decode directly from memory
        with av.open(
            io.BytesIO(video_bytes),
            mode="r",
            format="matroska"
        ) as container:

            # Require exactly one stream containing video
            if (
                len(container.streams) != 1
                or len(container.streams.video) != 1
            ):
                raise ValueError(
                    "Exactly one video stream without audio is required."
                )

            video_stream = container.streams.video[0]
            codec = video_stream.codec_context.name

            if codec not in ALLOWED_CODECS:
                raise ValueError("Unsupported video codec.")

            validate_resolution(
                video_stream.codec_context.width,
                video_stream.codec_context.height
            )

            # Process each decoded frame
            for frame in container.decode(video=0):

                frame_count += 1

                if frame_count > MAX_FRAME_COUNT:
                    raise ValueError("Video contains too many frames.")

                validate_resolution(frame.width, frame.height)

                # Validate the frame timestamp
                timestamp = frame.time

                if timestamp is None or not math.isfinite(timestamp):
                    raise ValueError("Invalid video timestamp.")

                if first_timestamp is None:
                    first_timestamp = timestamp

                # Convert timestamp to relative milliseconds
                timestamp_ms = round(
                    (timestamp - first_timestamp) * 1000
                )

                if timestamp_ms <= previous_timestamp:
                    raise ValueError(
                        "Video timestamps are not strictly increasing."
                    )

                if timestamp_ms > MAX_DURATION_MS:
                    raise ValueError(
                        "Video exceeds the allowed timestamp span."
                    )

                previous_timestamp = timestamp_ms

                # Convert the frame into an RGB NumPy array
                rgb_frame = frame.to_ndarray(format="rgb24")

                yield timestamp_ms, rgb_frame

            if frame_count < 2:
                raise ValueError(
                    "Video does not contain enough frames."
                )

    except FFmpegError as error:

        raise ValueError(
            "Unable to decode the liveness video."
        ) from error