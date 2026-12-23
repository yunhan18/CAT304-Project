import sys
import math

import requests

from getpass import getpass


SERVICE_KEY = getpass("Enter AI service key: ")

session = requests.Session()

session.trust_env = False

url = (
    "http://127.0.0.1:8002/extract-live-embedding"
)


# Use the valid test recording
with open(sys.argv[1], "rb") as file:

    video_bytes = file.read(
        5 * 1024 * 1024 + 1
    )


def request_analysis(steps):

    response = session.post(

        url,

        headers={

            "X-AI-Service-Key": SERVICE_KEY,

            "Content-Type": "video/webm"

        },

        params={"steps": steps},

        data=video_bytes,

        timeout=(5, 100),

        allow_redirects=False

    )

    print("HTTP status:", response.status_code)

    response.raise_for_status()

    return response.json()


# Test 1: Valid liveness and consistent identity
print("\nTest 1: Valid liveness and identity")

result = request_analysis(
    "left,blink,right"
)

print("Liveness passed:", result["liveness_passed"])

print("Identity consistent:", result["identity_consistent"])

assert result["passed"] is True
assert result["liveness_passed"] is True
assert result["identity_consistent"] is True

embedding = result["embedding"]

assert len(embedding) == 512

assert all(
    math.isfinite(value)
    for value in embedding
)

assert math.isclose(
    math.sqrt(sum(value * value for value in embedding)),
    1.0,
    abs_tol=0.0001
)

print("Embedding size:", len(embedding))

print("Test 1: PASSED")


# Test 2: Invalid liveness sequence
print("\nTest 2: Incorrect sequence")

result = request_analysis(
    "right,blink,left"
)

assert result["passed"] is False

assert result["liveness_passed"] is False

assert "embedding" not in result

print("Test 2: PASSED")


session.close()

print("\nAll live embedding API tests PASSED.")