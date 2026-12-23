import sys

from liveness_video import (
    decode_liveness_video,
    MAX_VIDEO_SIZE
)


def test_invalid_video(name, video_data):

    try:

        for _ in decode_liveness_video(video_data):
            pass

    except ValueError as error:

        print(f"{name}: PASSED")
        print(f"Reason: {error}")

        return

    raise AssertionError(f"{name}: FAILED")


# Test 1: Valid video
print("\nTest 1: Valid WebM video")

with open(sys.argv[1], "rb") as file:
    video_bytes = file.read(MAX_VIDEO_SIZE + 1)

frame_count = 0
last_timestamp = 0
shape = None

for timestamp_ms, frame in decode_liveness_video(video_bytes):

    frame_count += 1
    last_timestamp = timestamp_ms
    shape = frame.shape

assert frame_count >= 2
assert shape == (240, 320, 3)
assert 2000 <= last_timestamp <= 5000

print("Frame count:", frame_count)
print("Frame shape:", shape)
print("Last timestamp:", last_timestamp, "ms")
print("Valid video: PASSED")


# Test 2: Empty video
print("\nTest 2: Empty video")

test_invalid_video(
    "Empty video",
    b""
)


# Test 3: Invalid video
print("\nTest 3: Invalid video")

test_invalid_video(
    "Invalid video",
    b"not a video"
)


# Test 4: Oversized video
print("\nTest 4: Oversized video")

test_invalid_video(
    "Oversized video",
    b"\x00" * (MAX_VIDEO_SIZE + 1)
)


# Test 5: Corrupted video
print("\nTest 5: Corrupted video")

test_invalid_video(
    "Corrupted video",
    b"\x1a\x45\xdf\xa3" + b"\x00" * 100
)


print("\nAll video decoding tests PASSED.")