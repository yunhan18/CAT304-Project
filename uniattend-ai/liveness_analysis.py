from contextlib import closing

import mediapipe as mp

from liveness_video import decode_liveness_video

from liveness_landmarker import create_face_landmarker

from liveness_sequence import LivenessSequenceValidator


def analyze_liveness_video(
    video_bytes,
    expected_steps
):

    # Create an independent sequence validator
    validator = LivenessSequenceValidator(
        expected_steps
    )

    frames_analyzed = 0
    last_timestamp_ms = 0

    transitions = []
    previous_state = None

    identity_frame_timestamps = []

    try:

        # Create a fresh MediaPipe instance for each video
        with create_face_landmarker() as landmarker:

            # Ensure the decoder is closed even if analysis fails
            with closing(
                decode_liveness_video(video_bytes)
            ) as frames:

                for timestamp_ms, rgb_frame in frames:

                    frames_analyzed += 1
                    last_timestamp_ms = timestamp_ms

                    # Retrieve frame dimensions
                    height, width = rgb_frame.shape[:2]

                    # Convert frame into MediaPipe image format
                    mp_image = mp.Image(

                        image_format=mp.ImageFormat.SRGB,

                        data=rgb_frame

                    )

                    # Detect facial landmarks and blendshapes
                    result = landmarker.detect_for_video(
                        mp_image,
                        timestamp_ms
                    )

                    # Evaluate the current liveness frame
                    status = validator.update(
                        result,
                        width,
                        height,
                        timestamp_ms
                    )

                    # Record challenge progress for testing
                    state = (

                        status["phase"],

                        status["completed_challenges"]

                    )

                    if state != previous_state:

                        transitions.append({

                            "timestamp_ms": timestamp_ms,

                            "phase": status["phase"],

                            "completed_challenges": (
                                status["completed_challenges"]
                            ),

                            "current_challenge": (
                                status["current_challenge"]
                            )

                        })

                        if previous_state is not None:

                            old_phase, old_count = previous_state

                            center_checkpoint = (

                                old_phase == "center"

                                and status["phase"] in (
                                    "action",
                                    "completed"
                                )

                            )

                            action_checkpoint = (

                                old_phase == "action"

                                and status["phase"] == "center"

                                and status["completed_challenges"]
                                    == old_count + 1

                            )

                            if center_checkpoint or action_checkpoint:

                                identity_frame_timestamps.append(
                                    timestamp_ms
                                )

                        previous_state = state

                    # Stop early only if validation has failed
                    if status["phase"] == "failed":

                        break

    except ValueError as error:

        validator.fail(str(error))

    # Determine the final result
    final_result = validator.finish()

    return {

        **final_result,

        "frames_analyzed": frames_analyzed,

        "analyzed_until_ms": last_timestamp_ms,

        "transitions": transitions,

        "identity_frame_timestamps_ms": (
            identity_frame_timestamps
            if final_result["passed"]
            else []
        )

    }

