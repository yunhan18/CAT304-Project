
import { Router } from "express";

import {
    db
} from "../User and System Management/firebase.js";

import {
    requireValue
} from "../Location Verification and Attendance Session Management/attendanceRules.js";

import {
    createFaceRepository
} from "./faceRepository.js";


// Initialize router and repository
export const faceRoutes = Router();

const repository = createFaceRepository(db);


// Ensure only active students can access facial functions
function requireStudent(req, res, next) {

    requireValue(
        req.user?.role === "student",
        "Student access required.",
        403
    );

    requireValue(
        req.user.status === "Active",
        "Account is inactive.",
        403
    );

    next();
}


// Endpoint 1: Check facial registration status
faceRoutes.get(
    "/api/face/status",
    requireStudent,
    async (req, res) => {

        const registered =
            await repository.hasFaceProfile(req.uid);

        res.json({
            ok: true,
            registered: registered
        });
    }
);
