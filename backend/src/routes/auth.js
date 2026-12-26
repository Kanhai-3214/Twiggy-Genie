
const express = require("express");
const crypto = require("crypto");
const db = require("../database");
const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();

const SECRET =
    process.env.JWT_SECRET || "twiggy-genie-development-secret";

const ALLOWED_PREFERENCES = [
    "any",
    "vegetarian",
    "non-vegetarian",
    "jain"
];

const ALLOWED_ALLERGENS = [
    "peanuts",
    "milk",
    "eggs",
    "soy",
    "wheat",
    "tree nuts",
    "sesame",
    "fish",
    "shellfish"
];

function normalizePreference(value) {
    if (typeof value !== "string") return null;

    const normalized = value.trim().toLowerCase();

    return ALLOWED_PREFERENCES.includes(normalized)
        ? normalized
        : null;
}

function normalizeAllergens(value) {
    if (!Array.isArray(value)) return null;

    const normalized = value.map(item =>
        typeof item === "string" ? item.trim().toLowerCase() : ""
    );

    if (
        normalized.some(item => !item) ||
        normalized.some(item => !ALLOWED_ALLERGENS.includes(item))
    ) {
        return null;
    }

    return [...new Set(normalized)];
}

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

function safeUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        food_preference: user.food_preference,
        budget_limit: user.budget_limit ?? null,
        allergens: JSON.parse(user.allergens || "[]")
    };
}

// SIGNUP API
router.post("/signup", (req, res) => {
    try {
        const { name, email, password } = req.body;

        const preference = req.body.food_preference === undefined
            ? "any"
            : normalizePreference(req.body.food_preference);

        const budget = req.body.budget_limit ?? null;

        const allergens = req.body.allergens === undefined
            ? []
            : normalizeAllergens(req.body.allergens);

        if (!name || !email || !password) {
            return res.status(400).json({
                error: "Name, email and password are required"
            });
        }

        if (typeof password !== "string" || password.length < 8) {
            return res.status(400).json({
                error: "Password must contain at least 8 characters"
            });
        }

        if (preference === null) {
            return res.status(400).json({
                error: "Invalid food preference"
            });
        }

        if (
            budget !== null &&
            (!Number.isFinite(Number(budget)) || Number(budget) < 0)
        ) {
            return res.status(400).json({
                error: "Budget must be a non-negative number or null"
            });
        }

        if (allergens === null) {
            return res.status(400).json({
                error: "Invalid allergens. Allowed values: " +
                    ALLOWED_ALLERGENS.join(", ")
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = db.prepare(
            "SELECT id FROM users WHERE email = ?"
        ).get(normalizedEmail);

        if (existingUser) {
            return res.status(409).json({
                error: "Email already registered"
            });
        }

        const salt = crypto.randomBytes(16).toString("hex");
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
            JSON.stringify(allergens)
        );

        const user = {
            id: result.lastInsertRowid,
            name: name.trim(),
            email: normalizedEmail,
            food_preference: preference,
            budget_limit: budget === null ? null : Number(budget),
            allergens: JSON.stringify(allergens)
        };

        res.status(201).json({
            message: "Account created successfully",
            token: generateToken(user),
            user: safeUser(user)
        });

    } catch (error) {
        console.error("Signup error:", error);
        res.status(500).json({ error: "Signup failed" });
    }
});

// LOGIN API
router.post("/login", (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: "Email and password are required"
            });
        }

        const user = db.prepare(
            "SELECT * FROM users WHERE email = ?"
        ).get(email.trim().toLowerCase());

        if (!user) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        const [salt, storedHash] = user.password.split(":");
        const suppliedHash = hashPassword(password, salt);

        const storedBuffer = Buffer.from(storedHash, "hex");
        const suppliedBuffer = Buffer.from(suppliedHash, "hex");

        const valid =
            storedBuffer.length === suppliedBuffer.length &&
            crypto.timingSafeEqual(storedBuffer, suppliedBuffer);

        if (!valid) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        res.json({
            message: "Login successful",
            token: generateToken(user),
            user: safeUser(user)
        });

    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({ error: "Login failed" });
    }
});

// UPDATE USER FOOD PREFERENCES AND BUDGET
router.patch("/preferences", authenticateToken, (req, res) => {
    try {
        const userId = req.user.id;

        const updates = [];
        const values = [];

        if (req.body.food_preference !== undefined) {
            const preference = normalizePreference(
                req.body.food_preference
            );

            if (preference === null) {
                return res.status(400).json({
                    error: "Invalid food preference. Choose any, vegetarian, non-vegetarian or jain."
                });
            }

            updates.push("food_preference = ?");
            values.push(preference);
        }

        // UPDATE BUDGET LIMIT
        if (req.body.budget_limit !== undefined) {
            const budget = req.body.budget_limit;

            if (
                budget !== null &&
                (
                    budget === "" ||
                    !Number.isFinite(Number(budget)) ||
                    Number(budget) < 0
                )
            ) {
                return res.status(400).json({
                    error: "Budget must be a non-negative number or null"
                });
            }

            updates.push("budget_limit = ?");
            values.push(
                budget === null ? null : Number(budget)
            );
        }

        if (req.body.allergens !== undefined) {
            const allergens = normalizeAllergens(req.body.allergens);

            if (allergens === null) {
                return res.status(400).json({
                    error: "Invalid allergens. Allowed values: " +
                        ALLOWED_ALLERGENS.join(", ")
                });
            }

            updates.push("allergens = ?");
            values.push(JSON.stringify(allergens));
        }

        if (updates.length === 0) {
            return res.status(400).json({
                error: "Provide at least one preference to update"
            });
        }

        values.push(userId);

        db.prepare(`
            UPDATE users
            SET ${updates.join(", ")}
            WHERE id = ?
        `).run(...values);

        const updatedUser = db.prepare(
            "SELECT * FROM users WHERE id = ?"
        ).get(userId);

        res.json({
            message: "Preferences updated successfully",
            user: safeUser(updatedUser)
        });

    } catch (error) {
        console.error("Preference update error:", error);
        res.status(500).json({
            error: "Could not update preferences"
        });
    }
});

module.exports = router;
