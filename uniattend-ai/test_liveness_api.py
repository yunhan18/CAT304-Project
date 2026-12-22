import sys

import requests

from getpass import getpass


BASE_URL = (
    "http://127.0.0.1:8002/analyze-liveness"
)

MAX_VIDEO_SIZE = 5 * 1024 * 1024

SERVICE_KEY = getpass("Enter AI service key: ")


if len(sys.argv) != 3:

    raise SystemExit(
        "Usage: test_liveness_api.py "
        "<valid_video> <no_face_video>"
    )


# Load local test videos
with open(sys.argv[1], "rb") as file:

    valid_video = file.read(MAX_VIDEO_SIZE + 1)

with open(sys.argv[2], "rb") as file:

    no_face_video = file.read(MAX_VIDEO_SIZE + 1)


# Use a direct connection to the local AI service
session = requests.Session()
session.trust_env = False


def check(
    name,
    video,
    expected_status,
    expected_pass=None,
    steps="left,blink,right",
    content_type="video/webm",
    key=SERVICE_KEY
):

    headers = {
        "Content-Type": content_type
    }

    if key is not None:

        headers["X-AI-Service-Key"] = key

    response = session.post(

        BASE_URL,

        headers=headers,

        params={"steps": steps},

        data=video,

        timeout=(5, 65),

        allow_redirects=False

    )

    print(f"\n{name}")
    print("HTTP status:", response.status_code)

    assert response.status_code in expected_status, (
        response.text
    )

    if expected_pass is not None:

        result = response.json()

        print("Response:", result)

        assert result["success"] is True

        assert result["passed"] is expected_pass

    print(f"{name}: PASSED")

# Test 1: Valid liveness recording
check(
    "Test 1: Valid recording",
    valid_video,
    (200,),
    expected_pass=True
)


# Test 2: Incorrect expected challenge sequence
check(
    "Test 2: Incorrect sequence",
    valid_video,
    (200,),
    expected_pass=False,
    steps="right,blink,left"
)


# Test 3: Video without any face
check(
    "Test 3: No-face recording",
    no_face_video,
    (200,),
    expected_pass=False
)


# Test 4: Empty video
check(
    "Test 4: Empty video",
    b"",
    (400,)
)


# Test 5: Invalid video
check(
    "Test 5: Invalid video",
    b"invalid video",
    (400,)
)


# Test 6: Oversized video
check(
    "Test 6: Oversized video",
    b"\x00" * (MAX_VIDEO_SIZE + 1),
    (413,)
)


# Test 7: Incorrect content type
check(
    "Test 7: Incorrect content type",
    b"test",
    (415,),
    content_type="text/plain"
)


# Test 8: Invalid challenge sequence
check(
    "Test 8: Invalid challenge",
    b"",
    (400,),
    steps="blink,blink,right"
)


# Test 9: Invalid service key
check(
    "Test 9: Invalid service key",
    b"",
    (403,),
    key="incorrect-test-key"
)


# Test 10: Missing service key
check(
    "Test 10: Missing service key",
    b"",
    (401, 403),
    key=None
)


session.close()

print("\nAll FastAPI liveness tests PASSED.")