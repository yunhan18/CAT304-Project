import argparse
import json

from liveness_analysis import (
    analyze_liveness_video
)

from liveness_video import MAX_VIDEO_SIZE


parser = argparse.ArgumentParser(
    description="Test standalone liveness video analysis"
)

parser.add_argument(
    "video_path"
)

parser.add_argument(
    "steps",
    nargs=3,
    choices=["blink", "left", "right"]
)

parser.add_argument(
    "--expect",
    choices=["pass", "reject"],
    required=True
)

args = parser.parse_args()


# Load the local test recording
with open(args.video_path, "rb") as file:

    video_bytes = file.read(
        MAX_VIDEO_SIZE + 1
    )


# Run liveness analysis
result = analyze_liveness_video(
    video_bytes,
    args.steps
)


# Display the analysis result
print("\nLiveness analysis result:")

print(
    json.dumps(
        result,
        indent=2
    )
)


# Validate the expected test outcome
expected_pass = args.expect == "pass"

assert result["passed"] == expected_pass, (
    "Unexpected liveness analysis result."
)

print(f"\nExpected outcome ({args.expect}): PASSED")