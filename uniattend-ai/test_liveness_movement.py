from types import SimpleNamespace

from liveness_movement import (
    detect_head_movement,
    BlinkDetector
)


# Create artificial facial landmark results
def make_result(
    nose_x=0.50,
    left_blink=0.10,
    right_blink=0.10,
    face_count=1
):

    landmarks = [
        SimpleNamespace(x=0.50, y=0.50)
        for _ in range(478)
    ]

    # Eye landmarks
    landmarks[33] = SimpleNamespace(
        x=0.40,
        y=0.40
    )

    landmarks[263] = SimpleNamespace(
        x=0.60,
        y=0.40
    )

    # Nose landmark
    landmarks[1] = SimpleNamespace(
        x=nose_x,
        y=0.50
    )

    categories = [

        SimpleNamespace(
            category_name="eyeBlinkLeft",
            score=left_blink
        ),

        SimpleNamespace(
            category_name="eyeBlinkRight",
            score=right_blink
        )

    ]

    return SimpleNamespace(

        face_landmarks=[
            landmarks for _ in range(face_count)
        ],

        face_blendshapes=[
            categories for _ in range(face_count)
        ]

    )


# Test 1: Center head position
result = detect_head_movement(
    make_result(nose_x=0.50),
    640,
    480
)

assert result["direction"] == "center"

print("Test 1: Center position PASSED")


# Test 2: Left head movement
result = detect_head_movement(
    make_result(nose_x=0.54),
    640,
    480
)

assert result["direction"] == "left"

print("Test 2: Left movement PASSED")


# Test 3: Right head movement
result = detect_head_movement(
    make_result(nose_x=0.46),
    640,
    480
)

assert result["direction"] == "right"

print("Test 3: Right movement PASSED")


# Test 4: Transitioning head position
result = detect_head_movement(
    make_result(nose_x=0.52),
    640,
    480
)

assert result["direction"] == "transitioning"

print("Test 4: Transitioning position PASSED")


# Test 5: No detected face
result = detect_head_movement(
    make_result(face_count=0),
    640,
    480
)

assert result["direction"] == "unknown"

print("Test 5: No-face detection PASSED")


# Test 6: Multiple faces
result = detect_head_movement(
    make_result(face_count=2),
    640,
    480
)

assert result["direction"] == "unknown"

print("Test 6: Multiple-face detection PASSED")


# Test 7: Successful two blinks
detector = BlinkDetector()

detector.update(make_result(), 0)

detector.update(
    make_result(
        left_blink=0.80,
        right_blink=0.80
    ),
    100
)

status = detector.update(make_result(), 200)

assert status["blink_count"] == 1

detector.update(
    make_result(
        left_blink=0.80,
        right_blink=0.80
    ),
    300
)

status = detector.update(make_result(), 400)

assert status["blink_count"] == 2
assert status["completed"] is True

print("Test 7: Two-blink detection PASSED")


# Test 8: Winking only one eye
detector = BlinkDetector()

detector.update(make_result(), 0)

detector.update(
    make_result(
        left_blink=0.80,
        right_blink=0.10
    ),
    100
)

status = detector.update(make_result(), 200)

assert status["blink_count"] == 0

print("Test 8: Single-eye wink rejected PASSED")


# Test 9: Eyes closed for too long
detector = BlinkDetector()

detector.update(make_result(), 0)

closed_eyes = make_result(
    left_blink=0.80,
    right_blink=0.80
)

detector.update(closed_eyes, 100)
detector.update(closed_eyes, 700)
detector.update(closed_eyes, 1200)

status = detector.update(make_result(), 1400)

assert status["blink_count"] == 0

print("Test 9: Excessive eye closure rejected PASSED")


# Test 10: Interrupted frame sequence
detector = BlinkDetector()

detector.update(make_result(), 0)
detector.update(closed_eyes, 100)

status = detector.update(make_result(), 1000)

assert status["blink_count"] == 0

print("Test 10: Interrupted frames rejected PASSED")


# Test 11: Multiple faces interrupt a blink
detector = BlinkDetector()

detector.update(make_result(), 0)
detector.update(closed_eyes, 100)
detector.update(make_result(face_count=2), 200)

status = detector.update(make_result(), 300)

assert status["blink_count"] == 0

print("Test 11: Multiple-face interruption PASSED")


print("\nAll facial movement tests PASSED.")