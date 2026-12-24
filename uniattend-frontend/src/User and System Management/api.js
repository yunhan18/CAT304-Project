import {
  auth,
  authReady,
  loginFirebase,
  logoutFirebase,
  changeFirebasePassword,
} from "./firebase";
const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
async function apiFetch(path, options = {}) {
  await authReady;
  const user = auth.currentUser;
  if (!user) {
    const e = new Error("Please sign in");
    e.status = 401;
    throw e;
  }
  const token = await user.getIdToken();
  const request = {
    ...options,
    headers: { ...options.headers, Authorization: "Bearer " + token },
  };
  const isDashboardRead = path === "state" && (!options.method || options.method === "GET");
  const delays = isDashboardRead ? [0, 250, 500, 1000] : [0];
  for (const [index, delay] of delays.entries()) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const lastAttempt = index === delays.length - 1;
    try {
      const response = await fetch(base + "/api/" + path, request);
      if (lastAttempt || ![500, 502, 503, 504].includes(response.status)) return response;
      await response.body?.cancel();
    } catch (error) {
      if (lastAttempt || error.name === "AbortError") throw error;
    }
  }
}
export async function api(path, data) {
  if (path === "login") {
    await loginFirebase(data);
    return { ok: true };
  }
  if (path === "logout") {
    await logoutFirebase();
    return { ok: true };
  }
  if (path === "password") {
    await changeFirebasePassword(data);
    return { ok: true };
  }
  const r = await apiFetch(path, {
    method: data === undefined ? "GET" : "POST",
    headers:
      data === undefined
        ? {}
        : { "Content-Type": "application/json", "X-UniAttend": "1" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  let result;
  try {
    result = await r.json();
  } catch {
    throw new Error(
      "Cannot reach the UniAttend API. Start the backend or check the Hosting API rewrite.",
    );
  }
  if (!r.ok) {
    const e = new Error(result.error || "Request failed");
    e.status = r.status;
    throw e;
  }
  return result;
}

// Register facial profile during controlled development testing
export async function testFaceStorage(imageBlob) {

    // Allow only controlled development testing
    if (
        !import.meta.env.DEV ||
        import.meta.env.VITE_FACE_STORAGE_TEST_MODE !== "true"
    ) {
        throw new Error("Facial storage testing is disabled.");
    }

    // Validate JPEG image
    if (
        !(imageBlob instanceof Blob) ||
        imageBlob.type !== "image/jpeg" ||
        imageBlob.size === 0
    ) {
        throw new Error("A valid JPEG image is required.");
    }

    // Validate image size
    if (imageBlob.size > 5 * 1024 * 1024) {
        throw new Error("Image exceeds the 5 MB limit.");
    }

    // Submit image to controlled storage endpoint
    const response = await apiFetch(
        "face/register?mode=write-test&consentVersion=test-storage-v1",
        {
            method: "POST",

            headers: {
                "Content-Type": "image/jpeg",
                "X-UniAttend": "1"
            },

            body: imageBlob
        }
    );

    let result;

    try {

        result = await response.json();

    } catch {

        throw new Error(
            `Invalid response from facial recognition API (HTTP ${response.status}).`
        );
    }

    if (!response.ok) {

        const error = new Error(
            result.error || "Facial registration failed."
        );

        error.status = response.status;

        throw error;
    }

    // Verify successful registration response
    if (
        response.status !== 201 ||
        result.ok !== true ||
        result.testMode !== true ||
        result.registered !== true ||
        result.embeddingSize !== 512 ||
        result.model !== "buffalo_l"
    ) {
        throw new Error("Unexpected registration response.");
    }

    return result;
}

// Verify facial identity during controlled development testing
export async function testFaceVerification(imageBlob) {

    // Restrict verification to development testing
    if (
        !import.meta.env.DEV ||
        import.meta.env.VITE_FACE_VERIFICATION_TEST_MODE !== "true"
    ) {
        throw new Error("Facial verification testing is disabled.");
    }

    // Validate JPEG image
    if (
        !(imageBlob instanceof Blob) ||
        imageBlob.type !== "image/jpeg" ||
        imageBlob.size === 0
    ) {
        throw new Error("A valid JPEG image is required.");
    }

    // Validate image size
    if (imageBlob.size > 5 * 1024 * 1024) {
        throw new Error("Image exceeds the 5 MB limit.");
    }

    // Send image to verification endpoint
    const response = await apiFetch(
        "face/verify?consentVersion=test-verify-v1",
        {
            method: "POST",

            headers: {
                "Content-Type": "image/jpeg",
                "X-UniAttend": "1"
            },

            body: imageBlob
        }
    );

    let result;

    try {

        result = await response.json();

    } catch {

        throw new Error(
            `Invalid response from facial verification API (HTTP ${response.status}).`
        );
    }

    // Handle API errors
    if (!response.ok) {

        const error = new Error(
            result.error || "Facial verification failed."
        );

        error.status = response.status;

        throw error;
    }

    // Validate verification response
    if (
        result.ok !== true ||
        result.testMode !== true ||
        typeof result.verified !== "boolean" ||
        !Number.isFinite(result.similarity) ||
        result.similarity < -1 ||
        result.similarity > 1 ||
        !Number.isFinite(result.threshold)
    ) {
        throw new Error("Invalid facial verification response.");
    }

    return result;
}

// Submit a facial image for development-stage extraction testing
export async function testFaceExtraction(imageBlob) {

    // Restrict this helper to development builds
    if (!import.meta.env.DEV) {
        throw new Error(
            "Facial extraction testing is disabled."
        );
    }

    // Validate JPEG image
    if (
        !(imageBlob instanceof Blob) ||
        imageBlob.type !== "image/jpeg" ||
        imageBlob.size === 0
    ) {
        throw new Error("A valid JPEG image is required.");
    }

    // Validate image size
    if (imageBlob.size > 5 * 1024 * 1024) {
        throw new Error("Image exceeds the 5 MB limit.");
    }

    // Send image to facial registration test endpoint
    const response = await apiFetch(
        "face/register?consentVersion=test-v1",
        {
            method: "POST",

            headers: {
                "Content-Type": "image/jpeg",
                "X-UniAttend": "1"
            },

            body: imageBlob
        }
    );

    let result;

    try {

        result = await response.json();

    } catch {

        throw new Error(
            `Invalid response from facial recognition API (HTTP ${response.status}).`
        );
    }

    // Handle unsuccessful API response
    if (!response.ok) {

        const error = new Error(
            result.error || "Facial extraction failed."
        );

        error.status = response.status;

        throw error;
    }

    // Confirm expected test response
    if (
        result.ok !== true ||
        result.testMode !== true ||
        result.embeddingExtracted !== true ||
        result.embeddingSize !== 512 ||
        result.registered !== false
    ) {
        throw new Error(
            "Unexpected facial extraction response."
        );
    }

    return result;
}

// Delete facial profile during controlled development testing
export async function testFaceDeletion(confirmed) {

    // Restrict deletion to development testing
    if (
        !import.meta.env.DEV ||
        import.meta.env.VITE_FACE_DELETION_TEST_MODE !== "true"
    ) {
        throw new Error(
            "Facial profile deletion testing is disabled."
        );
    }

    // Require explicit confirmation
    if (confirmed !== true) {
        throw new Error(
            "Facial profile deletion must be confirmed."
        );
    }

    // Send deletion request
    const result = await api(
        "face/delete",
        { confirm: true }
    );

    // Validate deletion response
    if (
        result.ok !== true ||
        result.testMode !== true ||
        result.registered !== false
    ) {
        throw new Error(
            "Invalid facial profile deletion response."
        );
    }

    return result;
}

// Request a server-generated liveness challenge
export async function requestFaceChallenge(purpose) {

    // Restrict to development testing
    if (!import.meta.env.DEV) {

        throw new Error(
            "Facial challenge testing is disabled."
        );
    }


    // Validate challenge purpose
    if (
        purpose !== "registration" &&
        purpose !== "verification"
    ) {

        throw new Error(
            "Invalid facial challenge purpose."
        );
    }


    // Request challenge from backend
    const result = await api(
        "face/challenge",
        { purpose: purpose }
    );


    // Validate server response
    if (
        result.ok !== true ||
        result.testMode !== true ||
        result.purpose !== purpose ||

        typeof result.challengeId !== "string" ||
        result.challengeId.length === 0 ||

        !Array.isArray(result.challenges) ||
        result.challenges.length !== 3 ||

        [...result.challenges].sort().join(",")
            !== "blink,left,right" ||

        !Number.isSafeInteger(result.issuedAt) ||
        !Number.isSafeInteger(result.expiresAt) ||
        result.expiresAt <= result.issuedAt ||

        !Number.isInteger(result.durationSeconds) ||
        result.durationSeconds <= 0 ||

        result.durationSeconds * 1000 >
            result.expiresAt - result.issuedAt
    ) {

        throw new Error(
            "Invalid liveness challenge response."
        );
    }


    return result;
}

// Submit recorded liveness video for controlled testing
async function requestLiveFaceTest(
    videoBlob,
    challengeId,
    mode
) {

    // Restrict to development testing
    if (
        !import.meta.env.DEV ||
        import.meta.env.VITE_FACE_LIVE_TEST_MODE !== "true"
    ) {

        throw new Error(
            "Live facial recognition testing is disabled."
        );
    }


    // Validate recorded video
    if (
        !(videoBlob instanceof Blob) ||
        videoBlob.type.split(";")[0] !== "video/webm" ||
        videoBlob.size === 0
    ) {

        throw new Error(
            "A valid WebM video is required."
        );
    }


    // Validate video size
    if (videoBlob.size > 5 * 1024 * 1024) {

        throw new Error(
            "Liveness video exceeds the 5 MB limit."
        );
    }


    // Validate challenge ID
    if (
        typeof challengeId !== "string" ||
        challengeId.trim() === ""
    ) {

        throw new Error(
            "A valid liveness challenge is required."
        );
    }


    let endpoint;

    let consentVersion;


    // Configure registration extraction testing
    if (mode === "extract-test") {

        endpoint = "face/live/register";

        consentVersion = "test-live-v1";

    } else if (mode === "write-test") {

        // Restrict facial profile storage
        if (
            import.meta.env.VITE_FACE_STORAGE_TEST_MODE
                !== "true"
        ) {

            throw new Error(
                "Facial storage testing is disabled."
            );
        }


        endpoint = "face/live/register";

        consentVersion = "test-live-storage-v1";

    } else if (mode === "verification") {

        // Restrict facial verification testing
        if (
            import.meta.env.VITE_FACE_VERIFICATION_TEST_MODE
                !== "true"
        ) {

            throw new Error(
                "Facial verification testing is disabled."
            );
        }


        endpoint = "face/live/verify";

        consentVersion = "test-live-verify-v1";

    } else {

        throw new Error(
            "Invalid live facial recognition mode."
        );
    }


    // Include server-issued challenge ID
    const params = new URLSearchParams({

        challengeId: challengeId,

        consentVersion: consentVersion

    });


    if (mode !== "verification") {

        params.set("mode", mode);
    }


    // Submit video to Node.js backend
    const response = await apiFetch(

        `${endpoint}?${params}`,

        {

            method: "POST",

            headers: {

                "Content-Type": "video/webm",

                "X-UniAttend": "1"

            },

            body: videoBlob

        }

    );


    // Parse backend response
    let result;


    try {

        result = await response.json();

    } catch {

        throw new Error(
            `Invalid response from live facial recognition API (HTTP ${response.status}).`
        );
    }


    // Handle unsuccessful API requests
    if (!response.ok) {

        const error = new Error(

            result.error ||
            "Live facial recognition request failed."

        );

        error.status = response.status;

        error.reasonCode =
            result.reasonCode || null;

        throw error;
    }


    // Validate general response structure
    if (
        !result ||
        result.ok !== true ||
        result.testMode !== true ||
        typeof result.passed !== "boolean" ||
        Object.hasOwn(result, "embedding")
    ) {

        throw new Error(
            "Invalid live facial recognition response."
        );
    }


    // Return failed liveness or facial verification result
    if (!result.passed) {

        return result;
    }


    // Require successful liveness and identity consistency
    if (
        result.livenessPassed !== true ||
        result.identityConsistent !== true
    ) {

        throw new Error(
            "Invalid liveness verification result."
        );
    }


    // Validate extraction result
    if (mode === "extract-test") {

        if (
            result.embeddingExtracted !== true ||
            result.registered !== false ||
            result.embeddingSize !== 512 ||
            result.model !== "buffalo_l"
        ) {

            throw new Error(
                "Invalid live facial extraction result."
            );
        }
    }


    // Validate storage result
    if (mode === "write-test") {

        if (
            response.status !== 201 ||
            result.registered !== true ||
            result.embeddingSize !== 512 ||
            result.model !== "buffalo_l"
        ) {

            throw new Error(
                "Invalid live facial registration result."
            );
        }
    }


    // Validate verification result
    if (mode === "verification") {

        if (
            result.verified !== true ||
            !Number.isFinite(result.similarity) ||
            result.similarity < -1 ||
            result.similarity > 1
        ) {

            throw new Error(
                "Invalid live facial verification result."
            );
        }
    }


    return result;
}


// Test live facial embedding extraction
export async function testLiveFaceExtraction(
    videoBlob,
    challengeId
) {

    return requestLiveFaceTest(
        videoBlob,
        challengeId,
        "extract-test"
    );
}


// Test live facial profile storage
export async function testLiveFaceStorage(
    videoBlob,
    challengeId
) {

    return requestLiveFaceTest(
        videoBlob,
        challengeId,
        "write-test"
    );
}


// Test live facial identity verification
export async function testLiveFaceVerification(
    videoBlob,
    challengeId
) {

    return requestLiveFaceTest(
        videoBlob,
        challengeId,
        "verification"
    );
}

export const FACE_ENROLLMENT_CONSENT_VERSION =
    "face-enrollment-v1";


// Request application facial enrollment challenge
export async function requestApplicationFaceChallenge() {

    const result = await api(
        "face/enroll/challenge",
        {}
    );


    if (
        result.ok !== true ||
        result.testMode !== false ||
        result.purpose !== "enrollment" ||
        typeof result.challengeId !== "string" ||
        !result.challengeId ||
        !Array.isArray(result.challenges) ||
        result.challenges.length !== 3 ||
        new Set(result.challenges).size !== 3 ||
        !result.challenges.every(
            step => ["blink", "left", "right"].includes(step)
        ) ||
        !Number.isFinite(result.issuedAt) ||
        !Number.isFinite(result.expiresAt) ||
        result.expiresAt <= result.issuedAt ||
        result.durationSeconds !== 30
    ) {

        throw new Error(
            "Invalid facial enrollment challenge."
        );
    }


    return result;
}


// Register facial profile using liveness video
export async function registerApplicationFace(
    videoBlob,
    challengeId,
    consentVersion
) {

    if (
        !(videoBlob instanceof Blob) ||
        videoBlob.type.split(";")[0] !== "video/webm" ||
        videoBlob.size === 0 ||
        videoBlob.size > 5 * 1024 * 1024
    ) {

        throw new Error("Invalid liveness recording.");
    }


    if (
        typeof challengeId !== "string" ||
        !challengeId.trim()
    ) {

        throw new Error("Invalid liveness challenge.");
    }


    if (
        consentVersion !== FACE_ENROLLMENT_CONSENT_VERSION
    ) {

        throw new Error("Facial enrollment consent is required.");
    }


    const params = new URLSearchParams({

        challengeId,

        consentVersion

    });


    const response = await apiFetch(

        `face/enroll?${params}`,

        {

            method: "POST",

            headers: {

                "Content-Type": "video/webm",

                "X-UniAttend": "1"

            },

            body: videoBlob

        }

    );


    let result;


    try {

        result = await response.json();

    } catch {

        throw new Error(
            "Invalid response from facial enrollment service."
        );
    }


    if (!response.ok) {

        const error = new Error(

            result?.error || "Facial enrollment failed."

        );

        error.status = response.status;

        error.reasonCode = result?.reasonCode;

        throw error;
    }


    if (
        !result ||
        result.ok !== true ||
        result.testMode !== false ||
        typeof result.passed !== "boolean" ||
        Object.hasOwn(result, "embedding")
    ) {

        throw new Error("Invalid facial enrollment result.");
    }


    if (
        result.passed === true &&
        (
            response.status !== 201 ||
            result.registered !== true ||
            result.livenessPassed !== true ||
            result.identityConsistent !== true ||
            result.embeddingSize !== 512 ||
            result.model !== "buffalo_l"
        )
    ) {

        throw new Error("Invalid facial registration result.");
    }


    return result;
}


// Delete own facial profile
export async function deleteApplicationFaceProfile(confirm) {

    if (confirm !== true) {

        throw new Error(
            "Facial profile deletion must be confirmed."
        );
    }


    const result = await api(

        "face/profile/delete",

        { confirm: true }

    );


    if (
        result.ok !== true ||
        result.registered !== false ||
        result.testMode !== false
    ) {

        throw new Error(
            "Invalid facial profile deletion response."
        );
    }


    return result;
}

export const FACE_ATTENDANCE_CONSENT_VERSION =
    "face-attendance-v1";


// Prepare attendance before facial verification
export async function prepareFaceAttendance(
    sessionId,
    { password, token, location } = {}
) {

    const result = await api(
        "checkin-prepare",
        {
            id: sessionId,
            password,
            token,
            location
        }
    );

    if (
        result.ok !== true ||
        result.prepared !== true ||
        result.faceRequired !== true ||
        typeof result.attemptId !== "string" ||
        !result.attemptId ||
        !Number.isFinite(result.expiresAt)
    ) {

        throw new Error("Invalid preliminary attendance result.");
    }

    return result;
}

// Request session-bound facial attendance challenge
export async function requestAttendanceFaceChallenge(
    sessionId,
    attemptId
) {

    const result = await api(
        "face/attendance/challenge",
        {
            sessionId,
            attemptId
        }
    );

    if (
        result.ok !== true ||
        result.testMode !== false ||
        result.purpose !== "attendance" ||
        result.sessionId !== sessionId ||
        result.attemptId !== attemptId ||
        typeof result.challengeId !== "string" ||
        !result.challengeId ||
        !Array.isArray(result.challenges) ||
        result.challenges.length !== 3 ||
        new Set(result.challenges).size !== 3 ||
        !result.challenges.every(
            step => ["blink", "left", "right"].includes(step)
        ) ||
        !Number.isFinite(result.issuedAt) ||
        !Number.isFinite(result.expiresAt) ||
        result.expiresAt <= result.issuedAt ||
        result.durationSeconds !== 30
    ) {

        throw new Error("Invalid facial attendance challenge.");
    }

    return result;
}

// Verify facial identity and record attendance
export async function verifyApplicationAttendance(
    videoBlob,
    challengeId,
    sessionId,
    attemptId,
    consentVersion
) {

    if (
        !(videoBlob instanceof Blob) ||
        videoBlob.type.split(";")[0] !== "video/webm" ||
        videoBlob.size === 0 ||
        videoBlob.size > 5 * 1024 * 1024
    ) {

        throw new Error("Invalid liveness recording.");
    }

    if (
        ![challengeId, sessionId, attemptId].every(
            value =>
                typeof value === "string" &&
                value.trim().length > 0
        )
    ) {

        throw new Error("Invalid facial attendance attempt.");
    }

    if (
        consentVersion !== FACE_ATTENDANCE_CONSENT_VERSION
    ) {

        throw new Error("Facial attendance consent is required.");
    }

    const params = new URLSearchParams({

        challengeId,

        sessionId,

        attemptId,

        consentVersion

    });

    const response = await apiFetch(
        `face/attendance/verify?${params}`,
        {
            method: "POST",

            headers: {
                "Content-Type": "video/webm",
                "X-UniAttend": "1"
            },

            body: videoBlob
        }
    );

    let result;

    try {

        result = await response.json();

    } catch {

        throw new Error(
            "Invalid response from facial attendance service."
        );
    }

    if (!response.ok) {

        const error = new Error(
            result?.error || "Facial attendance verification failed."
        );

        error.status = response.status;

        error.reasonCode = result?.reasonCode;

        throw error;
    }

    if (
        !result ||
        result.ok !== true ||
        result.testMode !== false ||
        typeof result.passed !== "boolean" ||
        Object.hasOwn(result, "embedding")
    ) {

        throw new Error("Invalid facial attendance result.");
    }

    if (
        result.passed === true &&
        (
            result.verified !== true ||
            result.attendanceRecorded !== true ||
            result.livenessPassed !== true ||
            result.identityConsistent !== true
        )
    ) {

        throw new Error(
            "Attendance recording could not be confirmed."
        );
    }

    if (
        result.passed === false &&
        (
            result.verified !== false ||
            result.attendanceRecorded === true
        )
    ) {

        throw new Error("Invalid facial verification result.");
    }

    return result;
}