import json
import os
import subprocess

from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent

WORKER_SCRIPT = BASE_DIR / "liveness_worker.py"

MAX_VIDEO_SIZE = 5 * 1024 * 1024

WORKER_TIMEOUT_SECONDS = 45

MAX_WORKER_OUTPUT_SIZE = 16 * 1024

REQUIRED_STEPS = {"blink", "left", "right"}


# Locate the isolated Python interpreter
if os.name == "nt":

    WORKER_PYTHON = (
        BASE_DIR
        / ".venv-liveness"
        / "Scripts"
        / "python.exe"
    )

else:

    WORKER_PYTHON = (
        BASE_DIR
        / ".venv-liveness"
        / "bin"
        / "python"
    )


class LivenessWorkerError(RuntimeError):

    pass


class LivenessWorkerTimeout(LivenessWorkerError):

    pass


def validate_challenge_steps(steps):

    return (

        isinstance(steps, (list, tuple))

        and len(steps) == 3

        and all(
            isinstance(step, str)
            for step in steps
        )

        and set(steps) == REQUIRED_STEPS

    )


def run_liveness_worker(
    video_bytes,
    expected_steps
):

    # Validate worker configuration
    if not WORKER_PYTHON.is_file():

        raise LivenessWorkerError(
            "Liveness Python environment is missing."
        )

    if not WORKER_SCRIPT.is_file():

        raise LivenessWorkerError(
            "Liveness worker script is missing."
        )

    # Validate the authorised input
    if not validate_challenge_steps(expected_steps):

        raise ValueError(
            "Invalid liveness challenge sequence."
        )

    if (
        not isinstance(video_bytes, bytes)
        or len(video_bytes) == 0
        or len(video_bytes) > MAX_VIDEO_SIZE
    ):

        raise ValueError("Invalid video input.")

    # Build the worker command without using a shell
    command = [

        str(WORKER_PYTHON),

        str(WORKER_SCRIPT),

        *expected_steps

    ]

    # Preserve basic system settings without passing AI credentials
    allowed_environment = {

        "PATH", "SYSTEMROOT", "WINDIR",

        "TEMP", "TMP", "HOME",

        "USERPROFILE", "LOCALAPPDATA", "APPDATA",

        "LANG", "LC_ALL"

    }

    worker_env = {
        name: value
        for name, value in os.environ.items()
        if name.upper() in allowed_environment
    }

    try:

        process = subprocess.run(

            command,

            input=video_bytes,

            stdout=subprocess.PIPE,

            stderr=subprocess.DEVNULL,

            timeout=WORKER_TIMEOUT_SECONDS,

            cwd=str(BASE_DIR),

            env=worker_env,

            shell=False

        )

    except subprocess.TimeoutExpired as error:

        raise LivenessWorkerTimeout(
            "Liveness worker timed out."
        ) from error

    except OSError as error:

        raise LivenessWorkerError(
            "Unable to start liveness worker."
        ) from error

    # Check whether the worker executed correctly
    if process.returncode != 0:

        raise LivenessWorkerError(
            "Liveness worker execution failed."
        )

    if len(process.stdout) > MAX_WORKER_OUTPUT_SIZE:

        raise LivenessWorkerError(
            "Invalid liveness worker output."
        )

    # Decode the JSON response
    try:

        result = json.loads(
            process.stdout.decode("utf-8")
        )

    except (ValueError, UnicodeDecodeError) as error:

        raise LivenessWorkerError(
            "Invalid liveness worker response."
        ) from error

    # Validate the returned result
    if not isinstance(result, dict):

        raise LivenessWorkerError(
            "Invalid liveness result."
        )

    passed = result.get("passed")
    phase = result.get("phase")

    completed = result.get("completed_challenges")
    frame_count = result.get("frames_analyzed")
    timestamp_ms = result.get("analyzed_until_ms")

    if (

        type(passed) is not bool

        or phase not in ("completed", "failed")

        or type(completed) is not int

        or not 0 <= completed <= 3

        or type(frame_count) is not int

        or not 0 <= frame_count <= 1920

        or type(timestamp_ms) is not int

        or not 0 <= timestamp_ms <= 32000

        or passed != (phase == "completed")

        or (passed and completed != 3)

        or (passed and frame_count < 2)

    ):

        raise LivenessWorkerError(
            "Invalid liveness result values."
        )
    
    identity_timestamps = result.get(
        "identity_frame_timestamps_ms"
    )

    if not isinstance(identity_timestamps, list):

        raise LivenessWorkerError(
            "Invalid identity checkpoints."
        )

    if passed:

        if (
            len(identity_timestamps) != 7

            or not all(
                type(timestamp) is int
                and 0 <= timestamp <= timestamp_ms
                for timestamp in identity_timestamps
            )

            or any(
                current <= previous
                for previous, current in zip(
                    identity_timestamps,
                    identity_timestamps[1:]
                )
            )
        ):

            raise LivenessWorkerError(
                "Invalid identity checkpoint sequence."
            )

    elif identity_timestamps:

        raise LivenessWorkerError(
            "Unexpected identity checkpoints."
        )

    return {

        "passed": passed,

        "completed_challenges": completed,

        "frames_analyzed": frame_count,

        "analyzed_until_ms": timestamp_ms,

        "identity_frame_timestamps_ms": (
            identity_timestamps
        )

    }

