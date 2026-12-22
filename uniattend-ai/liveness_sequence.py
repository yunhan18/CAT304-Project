from liveness_movement import (
    BlinkDetector,
    detect_head_movement,
    MAX_FRAME_GAP
)


TIME_LIMIT_MS = 30000

CENTER_DURATION = 400
TURN_DURATION = 350

REQUIRED_CHALLENGES = {"blink", "left", "right"}

class LivenessSequenceValidator:

    def __init__(self, expected_steps):

        # Validate the server-provided challenge sequence
        if (
            not isinstance(expected_steps, (list, tuple))
            or len(expected_steps) != 3
            or not all(
                isinstance(step, str)
                for step in expected_steps
            )
            or set(expected_steps) != REQUIRED_CHALLENGES
        ):
            raise ValueError("Invalid challenge sequence.")

        self.expected_steps = list(expected_steps)

        self.current_index = 0
        self.phase = "center"

        self.first_timestamp = None
        self.previous_timestamp = None
        self.held_since = None

        self.failure_reason = None

        self.blink_detector = BlinkDetector()


    def get_status(self):

        current_challenge = None

        if self.current_index < len(self.expected_steps):

            current_challenge = (
                self.expected_steps[self.current_index]
            )

        return {
            "phase": self.phase,
            "completed_challenges": self.current_index,
            "total_challenges": len(self.expected_steps),
            "current_challenge": current_challenge,
            "completed": self.phase == "completed",
            "reason": self.failure_reason
        }


    def fail(self, reason):

        self.phase = "failed"
        self.failure_reason = reason

        return self.get_status()


    def is_held(self, condition, timestamp_ms, duration):

        if not condition:

            self.held_since = None
            return False

        if self.held_since is None:

            self.held_since = timestamp_ms

        return (
            timestamp_ms - self.held_since >= duration
        )


    def complete_challenge(self):

        self.current_index += 1

        self.phase = "center"
        self.held_since = None

        self.blink_detector.reset()


    def update(
        self,
        result,
        video_width,
        video_height,
        timestamp_ms
    ):

        # A failed challenge cannot restart
        if self.phase == "failed":

            return self.get_status()

        # Validate the frame timestamp
        if (
            type(timestamp_ms) is not int
            or timestamp_ms < 0
        ):
            return self.fail(
                "Invalid frame timestamp."
            )

        if self.first_timestamp is None:

            self.first_timestamp = timestamp_ms

        # Check frame continuity
        if self.previous_timestamp is not None:

            gap = (
                timestamp_ms - self.previous_timestamp
            )

            if gap <= 0:
                return self.fail(
                    "Invalid frame timestamp order."
                )

            if gap > MAX_FRAME_GAP:
                return self.fail(
                    "Video frame sequence interrupted."
                )

        self.previous_timestamp = timestamp_ms

        # Require exactly one detected face
        if len(result.face_landmarks) != 1:

            return self.fail(
                "Exactly one face must remain visible."
            )

        # Determine the current head direction
        head_result = detect_head_movement(
            result,
            video_width,
            video_height
        )

        direction = head_result["direction"]

        if direction == "unknown":

            return self.fail(
                "Unable to determine head direction."
            )

        # Validate any remaining frames after completion
        if self.phase == "completed":

            if direction != "center":

                return self.fail(
                    "Face moved away after completion."
                )

            return self.get_status()

        # Check the challenge time limit
        elapsed = timestamp_ms - self.first_timestamp

        if elapsed >= TIME_LIMIT_MS:

            return self.fail(
                "Liveness challenge timed out."
            )

        # Require the center position
        if self.phase == "center":

            centered = self.is_held(
                direction == "center",
                timestamp_ms,
                CENTER_DURATION
            )

            if centered:

                self.held_since = None

                if self.current_index >= len(
                    self.expected_steps
                ):

                    self.phase = "completed"

                else:

                    self.phase = "action"

            return self.get_status()

        # Retrieve the current required challenge
        challenge = self.expected_steps[
            self.current_index
        ]

        # Process the blink challenge
        if challenge == "blink":

            if direction != "center":

                self.blink_detector.reset()

                return self.get_status()

            blink_status = self.blink_detector.update(
                result,
                timestamp_ms
            )

            if blink_status["completed"]:

                self.complete_challenge()

        # Process the left or right head turn
        elif challenge in ("left", "right"):

            correct_direction = self.is_held(
                direction == challenge,
                timestamp_ms,
                TURN_DURATION
            )

            if correct_direction:

                self.complete_challenge()

        return self.get_status()


    def finish(self):

        # Only pass if the entire sequence was completed
        if self.phase not in ("completed", "failed"):

            self.fail(
                "Challenge sequence incomplete."
            )

        return {
            "passed": self.phase == "completed",
            **self.get_status()
        }