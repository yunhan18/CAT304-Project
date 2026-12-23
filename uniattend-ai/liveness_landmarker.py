from pathlib import Path

import mediapipe as mp


MODEL_PATH = (
    Path(__file__).resolve().parent
    / "liveness-models"
    / "face_landmarker.task"
)


def create_face_landmarker():

    # Make sure the model file exists
    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            "Face Landmarker model file is missing."
        )

    # Configure MediaPipe Face Landmarker
    options = mp.tasks.vision.FaceLandmarkerOptions(

        base_options=mp.tasks.BaseOptions(
            model_asset_path=str(MODEL_PATH)
        ),

        running_mode=mp.tasks.vision.RunningMode.VIDEO,

        num_faces=2,

        min_face_detection_confidence=0.5,

        min_face_presence_confidence=0.5,

        min_tracking_confidence=0.5,

        output_face_blendshapes=True

    )

    return mp.tasks.vision.FaceLandmarker.create_from_options(
        options
    )