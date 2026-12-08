
import {
    FaceLandmarker,
    FilesetResolver
} from "@mediapipe/tasks-vision";


const WASM_PATH =
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm";

const MODEL_PATH =
    "https://storage.googleapis.com/mediapipe-models/" +
    "face_landmarker/face_landmarker/float16/1/" +
    "face_landmarker.task";


// Initialize MediaPipe Face Landmarker
export async function createFaceLandmarker() {

    const vision = await FilesetResolver.forVisionTasks(
        WASM_PATH
    );

    const faceLandmarker =
        await FaceLandmarker.createFromOptions(
            vision,
            {
                baseOptions: {
                    modelAssetPath: MODEL_PATH,
                    delegate: "CPU"
                },

                runningMode: "VIDEO",

                numFaces: 2,

                minFaceDetectionConfidence: 0.5,

                minFacePresenceConfidence: 0.5,

                minTrackingConfidence: 0.5,

                outputFaceBlendshapes: true,

                outputFacialTransformationMatrixes: false
            }
        );

    return faceLandmarker;
}
