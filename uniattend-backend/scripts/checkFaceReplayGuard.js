import assert from "node:assert/strict";

import {
    createFaceReplayGuard
} from "../src/AI Facial Recognition Attendance/faceReplayGuard.js";


// Simulated clock for expiration tests
let currentTime = 0;


const guard = createFaceReplayGuard({

    ttlMs: 1000,

    maxEntries: 2,

    now: () => currentTime

});


const video1 = Buffer.from("test-video-one");

const video2 = Buffer.from("test-video-two");

const video3 = Buffer.from("test-video-three");


// Test 1: First video is accepted
assert.equal(

    guard.reserveVideo(video1).allowed,

    true

);

console.log("Test 1: New video PASSED");


// Test 2: Duplicate video is rejected
const duplicate = guard.reserveVideo(video1);

assert.equal(duplicate.allowed, false);

assert.equal(duplicate.reasonCode, "VIDEO_REPLAY");

console.log("Test 2: Duplicate video rejected PASSED");


// Test 3: Separate buffer with identical content
const copiedVideo = Buffer.from(video1);

assert.equal(

    guard.reserveVideo(copiedVideo).reasonCode,

    "VIDEO_REPLAY"

);

console.log("Test 3: Identical video content rejected PASSED");


// Test 4: Different video is accepted
assert.equal(

    guard.reserveVideo(video2).allowed,

    true

);

console.log("Test 4: Different video PASSED");


// Test 5: Maximum storage limit
const fullResult = guard.reserveVideo(video3);

assert.equal(fullResult.allowed, false);

assert.equal(

    fullResult.reasonCode,

    "REPLAY_GUARD_BUSY"

);

console.log("Test 5: Storage capacity protection PASSED");


// Test 6: Duplicate remains rejected at capacity
assert.equal(

    guard.reserveVideo(video1).reasonCode,

    "VIDEO_REPLAY"

);

console.log("Test 6: Duplicate at maximum capacity PASSED");


// Test 7: Expired records are removed
currentTime = 1000;

assert.equal(

    guard.reserveVideo(video3).allowed,

    true

);

console.log("Test 7: Expired records removed PASSED");


// Test 8: Invalid video rejected
assert.throws(() => {

    guard.reserveVideo(Buffer.alloc(0));

});

console.log("Test 8: Invalid video rejected PASSED");


console.log("\nAll replay protection tests PASSED.");