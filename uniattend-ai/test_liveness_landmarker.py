import sys

import mediapipe as mp

from liveness_video import (
    decode_liveness_video,
    MAX_VIDEO_SIZE
)

from liveness_landmarker import (
    create_face_landmarker
)


if len(sys.argv) != 3:

    raise SystemExit(
        "Usage: test_liveness_landmarker.py "
        "<video_path> <image_path>"
    )


# Test 1: Video without a face
print("\nTest 1: Video without a face")

with open(sys.argv[1], "rb") as file:
    video_bytes = file.read(MAX_VIDEO_SIZE + 1)

frame_count = 0

with create_face_landmarker() as landmarker:

    for timestamp_ms, frame in decode_liveness_video(video_bytes):

        mp_image = mp.Image(
            image_format=mp.ImageFormat.SRGB,
            data=frame
        )

        result = landmarker.detect_for_video(
            mp_image,
            timestamp_ms
        )

        assert len(result.face_landmarks) == 0

        frame_count += 1

print("Frames analysed:", frame_count)
print("No-face video: PASSED")


# Test 2: Single facial image
print("\nTest 2: Single facial image")

with create_face_landmarker() as landmarker:

    mp_image = mp.Image.create_from_file(
        sys.argv[2]
    )

    result = landmarker.detect_for_video(
        mp_image,
        0
    )

    assert len(result.face_landmarks) == 1

    landmarks = result.face_landmarks[0]

    print("Detected faces:", len(result.face_landmarks))
    print("Facial landmarks:", len(landmarks))

    assert len(landmarks) >= 264

    print("Face landmark detection: PASSED")


    # Test 3: Facial expression scores
    print("\nTest 3: Facial blendshape detection")

    categories = result.face_blendshapes[0]

    category_names = {
        category.category_name
        for category in categories
    }

    assert "eyeBlinkLeft" in category_names
    assert "eyeBlinkRight" in category_names

    print("Blendshape categories:", len(categories))
    print("Left-eye blink category: Found")
    print("Right-eye blink category: Found")
    print("Blendshape detection: PASSED")


print("\nAll Face Landmarker tests PASSED.")