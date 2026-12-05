
import requests
import json
from pathlib import Path
from getpass import getpass


# FastAPI service address
BASE_URL = "http://127.0.0.1:8002"

# Locate testing images
BASE_DIR = Path(__file__).resolve().parent
IMAGE_DIR = BASE_DIR / "test_images"

# Enter existing API service key securely
SERVICE_KEY = getpass("Enter AI service key: ")

HEADERS = {
    "X-AI-Service-Key": SERVICE_KEY
}


def extract_embedding(image_path):

    with open(image_path, "rb") as image:

        response = requests.post(
            f"{BASE_URL}/extract-embedding",
            headers=HEADERS,
            files={
                "file": (
                    image_path.name,
                    image,
                    "image/jpeg"
                )
            },
            timeout=60
        )

    response.raise_for_status()

    result = response.json()

    return result["embedding"]


def verify_face(image_path, embedding):

    with open(image_path, "rb") as image:

        response = requests.post(
            f"{BASE_URL}/verify-face",
            headers=HEADERS,
            files={
                "file": (
                    image_path.name,
                    image,
                    "image/jpeg"
                )
            },
            data={
                "registered_embedding": json.dumps(
                    embedding
                )
            },
            timeout=60
        )

    response.raise_for_status()

    return response.json()


def main():

    try:

        # Step 1: Extract registered embedding
        print("\n--- Extract Facial Embedding ---")

        embedding = extract_embedding(
            IMAGE_DIR / "person1.jpg"
        )

        print("Embedding extraction successful.")
        print("Embedding size:", len(embedding))

        # Step 2: Same-person verification
        print("\n--- Test 1: Same Person ---")

        result1 = verify_face(
            IMAGE_DIR / "person2.jpg",
            embedding
        )

        print("Similarity:", result1["similarity"])
        print("Matched:", result1["matched"])

        # Step 3: Different-person verification
        print("\n--- Test 2: Different Person ---")

        result2 = verify_face(
            IMAGE_DIR / "person3.jpg",
            embedding
        )

        print("Similarity:", result2["similarity"])
        print("Matched:", result2["matched"])

        # Step 4: Test summary
        print("\n--- API Test Summary ---")

        print(
            "Test 1:",
            "PASSED" if result1["matched"]
            else "FAILED"
        )

        print(
            "Test 2:",
            "PASSED" if not result2["matched"]
            else "FAILED"
        )

    except requests.exceptions.HTTPError as error:

        print("HTTP Error:", error.response.status_code)
        print("Response:", error.response.text)

    except requests.exceptions.RequestException as error:

        print("Connection error:", error)

    except Exception as error:

        print("Error:", error)


if __name__ == "__main__":
    main()
