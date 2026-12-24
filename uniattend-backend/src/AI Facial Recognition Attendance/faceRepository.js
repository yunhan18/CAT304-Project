
const COLLECTION_NAME = "uniattendFaceProfiles";
const MODEL_NAME = "buffalo_l";
const EMBEDDING_SIZE = 512;


// Validate the student's Firebase UID
function validateStudentId(studentId) {

    if (
        typeof studentId !== "string" ||
        studentId.trim() === "" ||
        studentId.includes("/")
    ) {
        throw new Error("Invalid student ID.");
    }
}


// Validate the facial embedding
function validateEmbedding(embedding) {

    if (
        !Array.isArray(embedding) ||
        embedding.length !== EMBEDDING_SIZE ||
        !embedding.every(Number.isFinite)
    ) {
        throw new Error("Invalid facial embedding.");
    }

    const norm = Math.sqrt(
        embedding.reduce(
            (sum, value) => sum + value * value,
            0
        )
    );

    if (Math.abs(norm - 1) > 0.01) {
        throw new Error("Embedding is not normalized.");
    }
}


// Create facial profile repository
export function createFaceRepository(db) {

    const collection = db.collection(COLLECTION_NAME);


    // Store a new facial profile
    async function saveFaceProfile(
        studentId,
        embedding,
        consentVersion
    ) {

        validateStudentId(studentId);
        validateEmbedding(embedding);

        if (
            typeof consentVersion !== "string" ||
            consentVersion.trim() === ""
        ) {
            throw new Error("Consent is required.");
        }

        const profile = {
            embedding: embedding,
            model: MODEL_NAME,
            embeddingSize: EMBEDDING_SIZE,
            consentVersion: consentVersion,
            createdAt: new Date()
        };

        await collection.doc(studentId).create(profile);

        return {
            success: true,
            message: "Facial profile registered successfully."
        };
    }


    // Retrieve the student's facial profile document reference
    function getFaceProfileReference(studentId) {

        validateStudentId(studentId);

        return collection.doc(studentId);
    }


    // Validate a retrieved facial profile document
    function readFaceProfileDocument(document) {

        if (!document.exists) {

            return null;
        }

        const profile = document.data();

        validateEmbedding(profile.embedding);

        if (profile.model !== MODEL_NAME) {

            throw new Error(
                "Incompatible facial recognition model."
            );
        }

        return profile;
    }


    // Retrieve a registered facial profile
    async function getFaceProfile(studentId) {

        const document = await getFaceProfileReference(
            studentId
        ).get();

        return readFaceProfileDocument(document);
    }


    // Check whether a facial profile exists
    async function hasFaceProfile(studentId) {

        validateStudentId(studentId);

        const document = await collection
            .doc(studentId)
            .get();

        return document.exists;
    }


    // Delete registered facial information
    async function deleteFaceProfile(studentId) {

        validateStudentId(studentId);

        await collection.doc(studentId).delete();

        return {
            success: true,
            message: "Facial profile deleted successfully."
        };
    }

    // Retrieve facial profile status without exposing its embedding
    async function getFaceProfileStatus(studentId) {

        validateStudentId(studentId);


        const document = await collection
            .doc(studentId)
            .get();


        if (!document.exists) {

            return {

                registered: false,

                consentVersion: null

            };
        }


        return {

            registered: true,

            consentVersion: document.get("consentVersion") || null

        };
    }

    // Retrieve facial registration metadata without loading embeddings
    async function listFaceProfileStatuses() {

        const snapshot = await collection
            .select("consentVersion")
            .get();

        return new Map(

            snapshot.docs.map(document => [

                document.id,

                document.get("consentVersion") ?? null

            ])

        );
    }


    return {

        saveFaceProfile,

        getFaceProfile,

        hasFaceProfile,

        deleteFaceProfile,

        getFaceProfileStatus,

        getFaceProfileReference,

        readFaceProfileDocument,

        listFaceProfileStatuses

    };
}
