
const express = require("express");
const db = require("../database");
const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();

// ======================================
// HELPER: GET USER FOOD PREFERENCES
// ======================================

function getUserPreferences(userId) {
    return db.prepare(`
        SELECT food_preference, budget_limit, allergens
        FROM users
        WHERE id = ?
    `).get(userId);
}

// ======================================
// HELPER: PARSE ALLERGENS
// ======================================

function parseAllergens(value) {
    try {
        const parsed = JSON.parse(value || "[]");

        if (!Array.isArray(parsed)) return [];

        return parsed
            .filter(item => typeof item === "string")
            .map(item => item.trim().toLowerCase())
            .filter(Boolean);
    } catch {
        return [];
    }
}

// ======================================
// HELPER: FILTER MENU ITEMS
// ======================================

function filterMenuItems(items, preferences, options = {}) {
    const preference = String(
        preferences.food_preference || "any"
    ).toLowerCase();

    const budget = options.maxBudget !== undefined
        ? options.maxBudget
        : preferences.budget_limit;

    const profileAllergens = parseAllergens(preferences.allergens);

    const requestedAllergens = options.allergens || [];

    // Combine saved and additionally requested allergens.
    const excludedAllergens = [
        ...new Set([
            ...profileAllergens,
            ...requestedAllergens
        ])
    ];

    return items
        .filter(item => {
            // Vegetarian filtering
            if (
                preference === "vegetarian" &&
                Number(item.is_vegetarian) !== 1
            ) {
                return false;
            }

            // Jain filtering
            if (
                preference === "jain" &&
                Number(item.is_jain) !== 1
            ) {
                return false;
            }

            // Non-vegetarian preference does not force non-veg food.

            // Budget filtering
            if (
                budget !== null &&
                budget !== undefined &&
                Number(item.price) > Number(budget)
            ) {
                return false;
            }

            return true;
        })
        .map(item => {
            const itemAllergens = parseAllergens(item.allergens);

            const verified =
                Number(item.allergen_info_verified) === 1;

            const allergenConflict = excludedAllergens.some(
                allergen => itemAllergens.includes(allergen)
            );

            return {
                ...item,
                allergens: itemAllergens,
                allergen_info_verified: verified,
                allergen_warning: allergenConflict
                    ? "Contains a declared allergen"
                    : !verified
                        ? "Allergen information is unverified. Do not treat this item as allergen-safe."
                        : "Allergen information is verified"
            };
        })
        .filter(item => {
            // If the user has declared any allergies,
            // only verified items without those allergens are shown.
            if (excludedAllergens.length > 0) {
                return (
                    item.allergen_info_verified &&
                    !excludedAllergens.some(allergen =>
                        item.allergens.includes(allergen)
                    )
                );
            }

            return true;
        });
}

// ======================================
// GET ALL RESTAURANTS
// ======================================

router.get("/", (req, res) => {
    try {
        const restaurants = db.prepare(`
            SELECT *
            FROM restaurants
            WHERE is_open = 1
        `).all();

        res.json({
            success: true,
            restaurants
        });

    } catch (error) {
        console.error("Restaurant API error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch restaurants"
        });
    }
});

// ======================================
// GET MENU ITEMS FOR A RESTAURANT
// ======================================

router.get("/:id/menu", authenticateToken, (req, res) => {
    try {
        const restaurantId = Number(req.params.id);

        if (!Number.isInteger(restaurantId) || restaurantId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid restaurant ID"
            });
        }

        const restaurant = db.prepare(
            "SELECT * FROM restaurants WHERE id = ?"
        ).get(restaurantId);

        if (!restaurant) {
            return res.status(404).json({
                success: false,
                message: "Restaurant not found"
            });
        }

        const preferences = getUserPreferences(req.user.id);

        if (!preferences) {
            return res.status(404).json({
                success: false,
                message: "User preferences not found"
            });
        }

        const rawMenu = db.prepare(`
            SELECT *
            FROM menu_items
            WHERE restaurant_id = ?
            AND is_available = 1
        `).all(restaurantId);

        // Optional maximum budget
        const maxBudget = req.query.maxBudget !== undefined
            ? Number(req.query.maxBudget)
            : undefined;

        if (
            maxBudget !== undefined &&
            (!Number.isFinite(maxBudget) || maxBudget < 0)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid maximum budget"
            });
        }

        // Optional additional allergens
        const allergens = req.query.allergens
            ? String(req.query.allergens)
                .split(",")
                .map(item => item.trim().toLowerCase())
                .filter(Boolean)
            : [];

        if (allergens.some(item => item.length > 50)) {
            return res.status(400).json({
                success: false,
                message: "Invalid allergen value"
            });
        }

        const menu = filterMenuItems(
            rawMenu,
            preferences,
            {
                maxBudget,
                allergens
            }
        );

        const savedAllergens = parseAllergens(
            preferences.allergens
        );

        res.json({
            success: true,
            restaurant: restaurant.name,

            applied_preferences: {
                food_preference: preferences.food_preference,
                budget_limit:
                    maxBudget !== undefined
                        ? maxBudget
                        : preferences.budget_limit,
                excluded_allergens: [
                    ...new Set([
                        ...savedAllergens,
                        ...allergens
                    ])
                ]
            },

            menu
        });

    } catch (error) {
        console.error("Menu API error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch menu"
        });
    }
});

module.exports = router;

