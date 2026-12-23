import { createHash } from "node:crypto";


// Duplicate video protection configuration
const REPLAY_TTL_MS = 10 * 60 * 1000;

const MAX_RECORDS = 1000;


// Create temporary replay detection storage
export function createFaceReplayGuard({

    ttlMs = REPLAY_TTL_MS,

    maxEntries = MAX_RECORDS,

    now = () => performance.now()

} = {}) {

    const videoRecords = new Map();


    // Remove expired video hash records
    function removeExpiredRecords(currentTime) {

        for (const [hash, expiresAt] of videoRecords) {

            if (currentTime >= expiresAt) {

                videoRecords.delete(hash);
            }
        }
    }


    // Check and reserve a submitted video
    function reserveVideo(videoBuffer) {

        if (
            !Buffer.isBuffer(videoBuffer) ||
            videoBuffer.length === 0
        ) {

            throw new Error(
                "Invalid video buffer."
            );
        }


        const currentTime = now();


        removeExpiredRecords(currentTime);


        // Generate fingerprint from video content
        const videoHash = createHash("sha256")

            .update(videoBuffer)

            .digest("hex");


        // Reject previously submitted video
        if (videoRecords.has(videoHash)) {

            return {

                allowed: false,

                reasonCode: "VIDEO_REPLAY"

            };
        }


        // Prevent unlimited memory usage
        if (videoRecords.size >= maxEntries) {

            return {

                allowed: false,

                reasonCode: "REPLAY_GUARD_BUSY"

            };
        }


        // Reserve video before asynchronous AI processing
        videoRecords.set(

            videoHash,

            currentTime + ttlMs

        );


        return {

            allowed: true,

            reasonCode: null

        };
    }


    return {

        reserveVideo

    };
}