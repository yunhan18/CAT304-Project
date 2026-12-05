
from pathlib import Path
from face_recognition import FaceRecognitionEngine


def main():
    # Initialize the AI engine
    engine = FaceRecognitionEngine()

    # Set initial verification threshold
    threshold = 0.50

    # Locate the test images
    base_dir = Path(__file__).resolve().parent
    image_dir = base_dir / "test_images"

    try:
        # Load test images
        image1 = engine.load_image(image_dir / "person1.jpg")
        image2 = engine.load_image(image_dir / "person2.jpg")
        image3 = engine.load_image(image_dir / "person3.jpg")

        # Extract facial embeddings
        embedding1 = engine.extract_embedding(image1)
        embedding2 = engine.extract_embedding(image2)
        embedding3 = engine.extract_embedding(image3)

        print("\n--- Facial Embedding Information ---")
        print("Embedding 1 shape:", embedding1.shape)
        print("Embedding 2 shape:", embedding2.shape)
        print("Embedding 3 shape:", embedding3.shape)

        # Test 1: Same person verification
        same_person = engine.verify_face(
            embedding1,
            embedding2,
            threshold
        )

        # Test 2: Different person verification
        different_person = engine.verify_face(
            embedding1,
            embedding3,
            threshold
        )

        print("\n--- Verification Settings ---")
        print(f"Threshold: {threshold:.2f}")

        print("\n--- Test 1: Same Person ---")
        print(f"Similarity: {same_person['similarity']:.4f}")
        print("Matched:", same_person["matched"])

        print("\n--- Test 2: Different Person ---")
        print(f"Similarity: {different_person['similarity']:.4f}")
        print("Matched:", different_person["matched"])

        # Evaluate the initial test cases
        print("\n--- Test Summary ---")

        if same_person["matched"]:
            print("Test 1: PASSED")
        else:
            print("Test 1: FAILED")

        if not different_person["matched"]:
            print("Test 2: PASSED")
        else:
            print("Test 2: FAILED")

    except ValueError as error:
        print("Error:", error)


if __name__ == "__main__":
    main()
