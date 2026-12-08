
import { readFile } from "node:fs/promises";

import {
    checkAIHealth,
    extractEmbedding,
    verifyFace
} from "../src/AI Facial Recognition Attendance/faceService.js";


async function main() {

    // Check connection to FastAPI
    console.log("\n--- AI Service Health ---");

    const health = await checkAIHealth();

    console.log(health);


    // Load local testing images
    const imageDir = new URL(
        "../../uniattend-ai/test_images/",
        import.meta.url
    );

    const image1 = await readFile(
        new URL("person1.jpg", imageDir)
    );

    const image2 = await readFile(
        new URL("person2.jpg", imageDir)
    );

    const image3 = await readFile(
        new URL("person3.jpg", imageDir)
    );


    // Extract registered facial embedding
    console.log("\n--- Extract Facial Embedding ---");

    const registration = await extractEmbedding(image1);

    const embedding = registration.embedding;

    console.log("Embedding size:", embedding.length);


    // Same-person verification
    console.log("\n--- Test 1: Same Person ---");

    const result1 = await verifyFace(
        image2,
        embedding
    );

    console.log("Similarity:", result1.similarity);
    console.log("Matched:", result1.matched);


    // Different-person verification
    console.log("\n--- Test 2: Different Person ---");

    const result2 = await verifyFace(
        image3,
        embedding
    );

    console.log("Similarity:", result2.similarity);
    console.log("Matched:", result2.matched);


    // Display testing results
    console.log("\n--- Test Summary ---");

    console.log(
        "Test 1:",
        result1.matched ? "PASSED" : "FAILED"
    );

    console.log(
        "Test 2:",
        !result2.matched ? "PASSED" : "FAILED"
    );

    if (!result1.matched || result2.matched) {
        process.exitCode = 1;
    }
}


main().catch(error => {
    console.error("Test failed:", error.message);
    process.exitCode = 1;
});
