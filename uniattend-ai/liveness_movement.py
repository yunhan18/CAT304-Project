import math


# Head movement thresholds
TURN_THRESHOLD = 0.15
CENTER_THRESHOLD = 0.08


# Blink detection thresholds
CLOSE_THRESHOLD = 0.55
OPEN_THRESHOLD = 0.30

REQUIRED_BLINKS = 2

MAX_CLOSED_DURATION = 1200
MAX_FRAME_GAP = 750

def detect_head_movement(
    result,
    video_width,
    video_height
):

    unknown_result = {
        "direction": "unknown",
        "head_score": None
    }

    faces = result.face_landmarks

    # Require exactly one detected face
    if len(faces) != 1:
        return unknown_result

    if video_width <= 0 or video_height <= 0:
        return unknown_result

    landmarks = faces[0]

    if len(landmarks) <= 263:
        return unknown_result

    # Retrieve eye and nose landmarks
    eye1 = landmarks[33]
    eye2 = landmarks[263]
    nose = landmarks[1]

    # Convert normalized coordinates to pixels
    x1 = eye1.x * video_width
    y1 = eye1.y * video_height

    x2 = eye2.x * video_width
    y2 = eye2.y * video_height

    nose_x = nose.x * video_width
    nose_y = nose.y * video_height

    # Calculate midpoint between the eyes
    center_x = (x1 + x2) / 2
    center_y = (y1 + y2) / 2

    # Calculate the eye-to-eye vector
    dx = x2 - x1
    dy = y2 - y1

    eye_distance_squared = dx * dx + dy * dy

    if (
        not math.isfinite(eye_distance_squared)
        or eye_distance_squared < 1
    ):
        return unknown_result

    # Calculate normalized nose displacement
    head_score = (
        (nose_x - center_x) * dx
        + (nose_y - center_y) * dy
    ) / eye_distance_squared

    if not math.isfinite(head_score):
        return unknown_result

    # Determine head direction
    if head_score >= TURN_THRESHOLD:

        direction = "left"

    elif head_score <= -TURN_THRESHOLD:

        direction = "right"

    elif abs(head_score) <= CENTER_THRESHOLD:

        direction = "center"

    else:

        direction = "transitioning"

    return {
        "direction": direction,
        "head_score": head_score
    }

    

def get_blink_scores(result):

    # Require exactly one detected face
    if len(result.face_landmarks) != 1:
        return None

    if len(result.face_blendshapes) != 1:
        return None

    categories = result.face_blendshapes[0]

    scores = {
        category.category_name: category.score
        for category in categories
    }

    left_eye = scores.get("eyeBlinkLeft")
    right_eye = scores.get("eyeBlinkRight")

    if (
        left_eye is None
        or right_eye is None
        or not math.isfinite(left_eye)
        or not math.isfinite(right_eye)
        or not 0 <= left_eye <= 1
        or not 0 <= right_eye <= 1
    ):
        return None

    return left_eye, right_eye


class BlinkDetector:

    def __init__(self):

        self.reset()


    def reset(self):

        self.blink_count = 0
        self.eye_state = "waiting"
        self.closed_at = None
        self.previous_timestamp = None


    def get_status(self):

        return {
            "blink_count": self.blink_count,
            "required_blinks": REQUIRED_BLINKS,
            "eye_state": self.eye_state,
            "completed": (
                self.blink_count >= REQUIRED_BLINKS
            )
        }


    def update(self, result, timestamp_ms):

        # Validate frame timestamp
        if type(timestamp_ms) is not int or timestamp_ms < 0:

            self.reset()
            return self.get_status()

        # Detect invalid timestamps or interrupted frames
        if self.previous_timestamp is not None:

            gap = timestamp_ms - self.previous_timestamp

            if gap <= 0:

                self.reset()
                return self.get_status()

            if gap > MAX_FRAME_GAP:

                self.reset()

        self.previous_timestamp = timestamp_ms

        # Retrieve both eye blink scores
        scores = get_blink_scores(result)

        if scores is None:

            self.reset()
            return self.get_status()

        left_eye, right_eye = scores

        if self.blink_count >= REQUIRED_BLINKS:
            return self.get_status()

        eyes_closed = (
            left_eye >= CLOSE_THRESHOLD
            and right_eye >= CLOSE_THRESHOLD
        )

        eyes_open = (
            left_eye <= OPEN_THRESHOLD
            and right_eye <= OPEN_THRESHOLD
        )

        # Wait until both eyes are initially open
        if self.eye_state == "waiting" and eyes_open:

            self.eye_state = "open"

        # Detect closing of both eyes
        elif self.eye_state == "open" and eyes_closed:

            self.eye_state = "closed"
            self.closed_at = timestamp_ms

        # Count a blink when both eyes reopen
        elif self.eye_state == "closed" and eyes_open:

            duration = timestamp_ms - self.closed_at

            if 0 < duration <= MAX_CLOSED_DURATION:

                self.blink_count += 1

            self.eye_state = "open"
            self.closed_at = None

        return self.get_status()