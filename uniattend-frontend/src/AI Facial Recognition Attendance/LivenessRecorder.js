// Liveness evidence recording configuration

const MAX_RECORDING_MS = 32000;

const MAX_VIDEO_SIZE = 5 * 1024 * 1024;

const VIDEO_BITRATE = 600000;


// Start recording liveness video evidence
export function startLivenessRecording(stream) {

    // Validate camera stream
    const videoTracks = stream?.getVideoTracks()
        .filter(track => track.readyState === "live");

    if (!videoTracks?.length) {

        throw new Error("Camera video stream is unavailable.");
    }


    // Check browser support
    if (typeof MediaRecorder === "undefined") {

        throw new Error("Video recording is not supported.");
    }


    // Select supported WebM format
    const supportedTypes = [
        "video/webm;codecs=vp8",
        "video/webm;codecs=vp9",
        "video/webm"
    ];


    const mimeType = supportedTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
    );


    if (!mimeType) {

        throw new Error("WebM recording is not supported.");
    }


    // Create stream containing video only
    const videoStream = new MediaStream(videoTracks);


    const recorder = new MediaRecorder(
        videoStream,
        {
            mimeType: mimeType,
            videoBitsPerSecond: VIDEO_BITRATE
        }
    );


    let chunks = [];

    let totalBytes = 0;

    let failure = null;

    let settled = false;

    let requestedStop = false;

    let timeoutId = null;

    let resolveRecording;


    const startedAt = performance.now();


    const finished = new Promise(resolve => {

        resolveRecording = resolve;
    });


    // Complete the recording result
    function finalize(result) {

        if (settled) return;

        settled = true;

        clearTimeout(timeoutId);

        chunks = [];

        resolveRecording(result);
    }


    // Reject and discard invalid recording
    function fail(message) {

        if (settled) return;

        failure = message;

        chunks = [];

        clearTimeout(timeoutId);


        if (recorder.state !== "inactive") {

            try {

                recorder.stop();

            } catch {

                finalize({
                    ok: false,
                    error: failure
                });
            }

        } else {

            finalize({
                ok: false,
                error: failure
            });
        }
    }


    // Collect recorded video chunks
    recorder.ondataavailable = (event) => {

        if (
            settled ||
            failure ||
            event.data.size === 0
        ) {

            return;
        }


        totalBytes += event.data.size;


        // Enforce maximum video size
        if (totalBytes > MAX_VIDEO_SIZE) {

            fail("Liveness recording exceeds the 5 MB limit.");

            return;
        }


        chunks.push(event.data);
    };


    // Handle recording errors
    recorder.onerror = () => {

        fail("Liveness video recording failed.");
    };


    // Combine recorded chunks after stopping
    recorder.onstop = () => {

        if (settled) return;


        if (failure || !requestedStop) {

            finalize({

                ok: false,

                error: failure ||
                    "Liveness recording ended unexpectedly."
            });

            return;
        }


        const videoBlob = new Blob(
            chunks,
            { type: recorder.mimeType || mimeType }
        );


        if (
            videoBlob.size === 0 ||
            videoBlob.size > MAX_VIDEO_SIZE
        ) {

            finalize({
                ok: false,
                error: "Invalid liveness video recording."
            });

            return;
        }


        finalize({

            ok: true,

            videoBlob: videoBlob,

            durationMs: Math.round(
                performance.now() - startedAt
            )
        });
    };


    // Collect video chunks every 250 milliseconds
    recorder.start(250);


    // Enforce maximum recording duration
    timeoutId = setTimeout(() => {

        fail("Liveness recording time limit exceeded.");

    }, MAX_RECORDING_MS);


    // Stop and retrieve recorded video
    function stop() {

        if (
            !settled &&
            recorder.state !== "inactive"
        ) {

            requestedStop = true;

            try {

                recorder.stop();

            } catch {

                fail("Unable to stop liveness recording.");
            }
        }

        return finished;
    }


    // Discard recorded evidence
    function discard() {

        fail("Liveness recording discarded.");

        return finished;
    }


    return {

        stop,

        discard,

        finished
    };
}