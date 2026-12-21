const WINDOW_MS = 60 * 1000;

const MAX_REQUESTS = 5;


// Create an independent rate limiter
function createFaceRateLimiter() {

    const requestRecords = new Map();


    return function (req, res, next) {

        const studentId = req.uid;

        if (
            typeof studentId !== "string" ||
            studentId.length === 0
        ) {
            return res.status(401).json({
                error: "Invalid student identity."
            });
        }


        const now = Date.now();


        // Remove expired request records
        for (const [uid, record] of requestRecords) {

            if (now >= record.resetAt) {

                requestRecords.delete(uid);
            }
        }


        let record = requestRecords.get(studentId);


        if (!record) {

            record = {
                count: 0,
                resetAt: now + WINDOW_MS
            };

            requestRecords.set(studentId, record);
        }


        if (record.count >= MAX_REQUESTS) {

            const retryAfter = Math.max(
                1,
                Math.ceil(
                    (record.resetAt - now) / 1000
                )
            );

            res.set("Retry-After", String(retryAfter));

            return res.status(429).json({

                error:
                    "Too many facial recognition requests. " +
                    `Please try again in ${retryAfter} seconds.`,

                retryAfter: retryAfter
            });
        }


        record.count++;

        next();
    };
}


// Shared limiter for registration and verification
export const faceRateLimiter =
    createFaceRateLimiter();


// Independent limiter for challenge generation
export const faceChallengeRateLimiter =
    createFaceRateLimiter();