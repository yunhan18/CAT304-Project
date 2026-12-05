
import cv2
import numpy as np
from insightface.app import FaceAnalysis


class FaceRecognitionEngine:

    # Initialize the pretrained AI model
    def __init__(self):
        print("Loading facial recognition model...")

        self.model = FaceAnalysis(
            name="buffalo_l",
            allowed_modules=["detection", "recognition"],
            providers=["CPUExecutionProvider"]
        )

        self.model.prepare(
            ctx_id=-1,
            det_size=(640, 640)
        )

        print("Facial recognition model loaded successfully.")

    # Read an image from a file
    def load_image(self, image_path):
        image = cv2.imread(str(image_path))

        if image is None:
            raise ValueError("Unable to read the image.")

        return image

    # Detect a single face from an image
    def detect_face(self, image):
        faces = self.model.get(image)

        if len(faces) == 0:
            raise ValueError("No face detected.")

        if len(faces) > 1:
            raise ValueError("Multiple faces detected.")

        return faces[0]

    # Extract normalized facial embedding
    def extract_embedding(self, image):
        face = self.detect_face(image)

        embedding = face.normed_embedding

        if embedding is None:
            raise ValueError("Unable to extract facial embedding.")

        return embedding

    # Calculate cosine similarity
    @staticmethod
    def cosine_similarity(embedding1, embedding2):
        embedding1 = np.asarray(embedding1, dtype=np.float32)
        embedding2 = np.asarray(embedding2, dtype=np.float32)

        if embedding1.ndim != 1 or embedding1.shape != embedding2.shape:
            raise ValueError("Invalid embedding dimensions.")

        if not np.all(np.isfinite(embedding1)) or not np.all(np.isfinite(embedding2)):
            raise ValueError("Invalid embedding values.")

        norm = np.linalg.norm(embedding1) * np.linalg.norm(embedding2)

        if norm == 0:
            raise ValueError("Invalid zero embedding.")

        similarity = np.dot(embedding1, embedding2) / norm

        return float(np.clip(similarity, -1.0, 1.0))

    # Verify whether two facial embeddings match
    def verify_face(self, registered_embedding,
                    live_embedding, threshold=0.50):

        similarity = self.cosine_similarity(
            registered_embedding,
            live_embedding
        )

        is_match = similarity >= threshold

        return {
            "matched": is_match,
            "similarity": similarity,
            "threshold": threshold
        }
