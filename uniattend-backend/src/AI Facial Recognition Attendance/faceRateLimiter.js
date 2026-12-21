// Facial recognition API rate limiter

const WINDOW_MS = 60 * 1000;

const MAX_REQUESTS = 5;

// Store request counts for each authenticated student
const requestRecords = new Map();


export function faceRateLimiter(req, res, next) {

    const studentId = req.uid;

    // Validate authenticated student identity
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


    // Retrieve student's request record
    let record = requestRecords.get(studentId);


    // Create a new request window
    if (!record) {

        record = {
            count: 0,
            resetAt: now + WINDOW_MS
        };

        requestRecords.set(studentId, record);
    }


    // Reject requests exceeding the limit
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


    // Count the current request
    record.count++;


    // Continue processing the request
    next();
}