import json
import sys

from liveness_video import MAX_VIDEO_SIZE

from liveness_analysis import analyze_liveness_video


def main():

    # Retrieve the expected challenge steps
    expected_steps = sys.argv[1:]

    try:

        # Read video bytes from the process input
        video_bytes = sys.stdin.buffer.read(
            MAX_VIDEO_SIZE + 1
        )

        # Analyse the liveness recording
        result = analyze_liveness_video(
            video_bytes,
            expected_steps
        )

        # Return only the required analysis information
        response = {

            "passed": result["passed"],

            "phase": result["phase"],

            "completed_challenges": (
                result["completed_challenges"]
            ),

            "frames_analyzed": (
                result["frames_analyzed"]
            ),

            "analyzed_until_ms": (
                result["analyzed_until_ms"]
            ),

            "identity_frame_timestamps_ms": (
                result["identity_frame_timestamps_ms"]
            )

        }

        print(
            json.dumps(response),
            flush=True
        )

        return 0

    except Exception as error:

        # Do not include sensitive video data in error messages
        print(
            f"Liveness worker failed: {type(error).__name__}",
            file=sys.stderr
        )

        return 1


if __name__ == "__main__":

    sys.exit(main())