const express = require("express");
const crypto = require("crypto");
const db = require("../database");

const router = express.Router();

const SECRET =
    process.env.JWT_SECRET || "twiggy-genie-development-secret";

function hashPassword(password, salt) {
    return crypto.scryptSync(password, salt, 64).toString("hex");
}

function generateToken(user) {
    const header = Buffer.from(
        JSON.stringify({ alg: "HS256", typ: "JWT" })
    ).toString("base64url");

    const payload = Buffer.from(
        JSON.stringify({
            id: user.id,
            email: user.email,
            exp: Math.floor(Date.now() / 1000) + 86400
        })
    ).toString("base64url");

    const signature = crypto
        .createHmac("sha256", SECRET)
        .update(`${header}.${payload}`)
        .digest("base64url");

    return `${header}.${payload}.${signature}`;
}

// Evaluation token endpoint
router.post("/token", (req, res) => {
    try {
        const { name, email, food_preference, budget_limit, allergens } =
            req.body;

        if (!name || !email) {
            return res.status(400).json({
                error: "Name and email are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = db.prepare(
            "SELECT id FROM users WHERE email = ?"
        ).get(normalizedEmail);

        if (existingUser) {
            return res.status(409).json({
                error: "Email already exists. Provide a fresh email."
            });
        }

        const preference = food_preference || "any";
        const allowedPreferences = [
            "any",
            "vegetarian",
            "non-vegetarian",
            "jain"
        ];

        if (!allowedPreferences.includes(preference)) {
            return res.status(400).json({
                error: "Invalid food preference"
            });
        }

        const budget = budget_limit ?? null;

        if (
            budget !== null &&
            (!Number.isFinite(Number(budget)) || Number(budget) < 0)
        ) {
            return res.status(400).json({
                error: "Invalid budget limit"
            });
        }

        const allowedAllergens = [
            "peanuts", "milk", "eggs", "soy", "wheat",
            "tree nuts", "sesame", "fish", "shellfish"
        ];

        const userAllergens = allergens ?? [];

        if (
            !Array.isArray(userAllergens) ||
            userAllergens.some(
                item => typeof item !== "string" ||
                    !allowedAllergens.includes(item.trim().toLowerCase())
            )
        ) {
            return res.status(400).json({
                error: "Invalid allergens"
            });
        }

        const salt = crypto.randomBytes(16).toString("hex");
        const password = crypto.randomBytes(32).toString("hex");
        const hashedPassword = hashPassword(password, salt);

        const result = db.prepare(`
            INSERT INTO users
            (name, email, password, food_preference, budget_limit, allergens)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(
            name.trim(),
            normalizedEmail,
            `${salt}:${hashedPassword}`,
            preference,
            budget === null ? null : Number(budget),
            JSON.stringify(
                [...new Set(userAllergens.map(item =>
                    item.trim().toLowerCase()
                ))]
            )
        );

        const user = {
            id: result.lastInsertRowid,
            name: name.trim(),
            email: normalizedEmail,
            food_preference: preference,
            budget_limit: budget === null ? null : Number(budget),
            allergens: userAllergens
        };

        return res.status(201).json({
            success: true,
            token: generateToken(user),
            user
        });

    } catch (error) {
        console.error("Evaluation token error:", error);

        return res.status(500).json({
            error: "Could not create evaluation user"
        });
    }
});

module.exports = router;