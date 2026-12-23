from itertools import permutations
from types import SimpleNamespace

from liveness_sequence import (
    LivenessSequenceValidator
)


# Generate artificial facial landmark data
def make_result(
    direction="center",
    closed=False,
    face_count=1
):

    nose_positions = {
        "center": 0.50,
        "left": 0.54,
        "right": 0.46
    }

    landmarks = [
        SimpleNamespace(x=0.50, y=0.50)
        for _ in range(478)
    ]

    landmarks[33] = SimpleNamespace(
        x=0.40,
        y=0.40
    )

    landmarks[263] = SimpleNamespace(
        x=0.60,
        y=0.40
    )

    landmarks[1] = SimpleNamespace(
        x=nose_positions[direction],
        y=0.50
    )

    blink_score = 0.80 if closed else 0.10

    categories = [

        SimpleNamespace(
            category_name="eyeBlinkLeft",
            score=blink_score
        ),

        SimpleNamespace(
            category_name="eyeBlinkRight",
            score=blink_score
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


# Simulate sequential camera frames
class Simulation:

    def __init__(self, steps):

        self.validator = (
            LivenessSequenceValidator(steps)
        )

        self.timestamp = -100


    def frame(
        self,
        direction="center",
        closed=False,
        face_count=1,
        advance=100
    ):

        self.timestamp += advance

        return self.validator.update(

            make_result(
                direction,
                closed,
                face_count
            ),

            640,
            480,
            self.timestamp

        )


    def hold(self, direction="center", frames=5):

        for _ in range(frames):

            self.frame(direction=direction)


    def blink(self, count=2):

        self.frame()

        for _ in range(count):

            self.frame(closed=True)
            self.frame()


    def perform(self, step):

        if step == "blink":

            self.blink()

        else:

            self.hold(step)


    def run(self, steps, final_center=True):

        self.hold("center")

        for index, step in enumerate(steps):

            self.perform(step)

            if (
                index < len(steps) - 1
                or final_center
            ):
                self.hold("center")


# Test 1: All six valid challenge sequences
for steps in permutations(
    ["left", "blink", "right"]
):

    simulation = Simulation(steps)

    simulation.run(steps)

    result = simulation.validator.finish()

    assert result["passed"] is True

    print(f"Valid sequence {steps}: PASSED")

print("Test 1: All six valid sequences PASSED")


# Test 2: Incorrect challenge order
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.run(
    ["right", "blink", "left"]
)

assert simulation.validator.finish()["passed"] is False

print("Test 2: Incorrect sequence rejected PASSED")


# Test 3: Only one blink
simulation = Simulation(
    ["blink", "left", "right"]
)

simulation.hold("center")
simulation.blink(count=1)

assert simulation.validator.finish()["passed"] is False

print("Test 3: Insufficient blinks rejected PASSED")


# Test 4: Head turn not held long enough
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.hold("center")

simulation.hold(
    direction="left",
    frames=3
)

simulation.hold("center")

assert (
    simulation.validator.get_status()
    ["completed_challenges"] == 0
)

assert simulation.validator.finish()["passed"] is False

print("Test 4: Short head turn rejected PASSED")


# Test 5: Missing final center position
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.run(
    ["left", "blink", "right"],
    final_center=False
)

assert simulation.validator.finish()["passed"] is False

print("Test 5: Missing final center rejected PASSED")


# Test 6: No detected face
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.hold("center")
simulation.frame(face_count=0)

assert simulation.validator.finish()["passed"] is False

print("Test 6: No-face interruption rejected PASSED")


# Test 7: Multiple detected faces
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.hold("center")
simulation.frame(face_count=2)

assert simulation.validator.finish()["passed"] is False

print("Test 7: Multiple faces rejected PASSED")


# Test 8: Interrupted frame sequence
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.hold("center")
simulation.frame(advance=800)

assert simulation.validator.finish()["passed"] is False

print("Test 8: Frame interruption rejected PASSED")


# Test 9: Repeated timestamp
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.hold("center")
simulation.frame(advance=0)

assert simulation.validator.finish()["passed"] is False

print("Test 9: Repeated timestamp rejected PASSED")


# Test 10: Challenge timeout
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.hold(
    direction="center",
    frames=301
)

result = simulation.validator.finish()

assert result["passed"] is False
assert result["reason"] == "Liveness challenge timed out."

print("Test 10: Challenge timeout PASSED")


# Test 11: Invalid challenge configuration
try:

    LivenessSequenceValidator(
        ["blink", "blink", "right"]
    )

except ValueError:

    print("Test 11: Invalid challenge configuration rejected PASSED")

else:

    raise AssertionError(
        "Invalid challenge configuration was accepted."
    )


# Test 12: Invalid frame after completion
simulation = Simulation(
    ["left", "blink", "right"]
)

simulation.run(
    ["left", "blink", "right"]
)

assert (
    simulation.validator.get_status()
    ["completed"] is True
)

simulation.frame(face_count=0)

assert simulation.validator.finish()["passed"] is False

print("Test 12: Invalid trailing frame rejected PASSED")


print("\nAll challenge sequence tests PASSED.")