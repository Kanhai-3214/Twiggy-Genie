const express = require("express");
const db = require("../database");
const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authenticateToken);

// ======================================
// GET OR CREATE ACTIVE CART
// ======================================

function getActiveCart(userId) {
    let cart = db.prepare(`
        SELECT * FROM carts
        WHERE user_id = ? AND status = 'active'
        ORDER BY id DESC LIMIT 1
    `).get(userId);

    if (!cart) {
        const result = db.prepare(`
            INSERT INTO carts (user_id, status)
            VALUES (?, 'active')
        `).run(userId);

        cart = db.prepare(
            "SELECT * FROM carts WHERE id = ?"
        ).get(result.lastInsertRowid);
    }

    return cart;
}

// ======================================
// PARSE ALLERGENS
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
// GET USER PREFERENCES
// ======================================

function getUserPreferences(userId) {
    return db.prepare(`
        SELECT food_preference, budget_limit, allergens
        FROM users
        WHERE id = ?
    `).get(userId);
}

// ======================================
// CHECK ITEM ELIGIBILITY
// ======================================

function validateItem(item, preferences) {
    if (!preferences) {
        return "User preferences not found.";
    }

    const preference = String(
        preferences.food_preference || "any"
    ).toLowerCase();

    // Vegetarian protection
    if (
        preference === "vegetarian" &&
        Number(item.is_vegetarian) !== 1
    ) {
        return "This item does not match your vegetarian preference.";
    }

    // Non-vegetarian protection
    if (
        preference === "non-vegetarian" &&
        Number(item.is_vegetarian) !== 0
    ) {
        return "This item does not match your non-vegetarian preference.";
    }

    // Jain protection
    if (
        preference === "jain" &&
        Number(item.is_jain) !== 1
    ) {
        return "This item does not match your Jain preference.";
    }

    // Individual item budget protection
    if (
        preferences.budget_limit !== null &&
        preferences.budget_limit !== undefined &&
        Number(item.price) > Number(preferences.budget_limit)
    ) {
        return `This item exceeds your saved budget of ₹${preferences.budget_limit}.`;
    }

    // Saved allergen protection
    const userAllergens = parseAllergens(preferences.allergens);

    if (userAllergens.length > 0) {
        const itemAllergens = parseAllergens(item.allergens);

        if (Number(item.allergen_info_verified) !== 1) {
            return "Cannot add this item because its allergen information is unverified.";
        }

        const conflict = userAllergens.filter(allergen =>
            itemAllergens.includes(allergen)
        );

        if (conflict.length > 0) {
            return `Cannot add this item because it contains your declared allergen: ${conflict.join(", ")}.`;
        }
    }

    return null;
}

// ======================================
// ADD ITEM TO CART
// ======================================

router.post("/items", (req, res) => {
    try {
        const menuItemId = Number(req.body.menu_item_id);
        const quantity = Number(req.body.quantity ?? 1);

        if (
            !Number.isInteger(menuItemId) ||
            menuItemId <= 0 ||
            !Number.isInteger(quantity) ||
            quantity <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid menu_item_id and positive quantity are required."
            });
        }

        const item = db.prepare(`
            SELECT * FROM menu_items
            WHERE id = ? AND is_available = 1
        `).get(menuItemId);

        if (!item) {
            return res.status(404).json({
                success: false,
                message: "Menu item not found or unavailable."
            });
        }

        const preferences = getUserPreferences(req.user.id);

        if (!preferences) {
            return res.status(404).json({
                success: false,
                message: "User preferences not found."
            });
        }

        const validationError = validateItem(item, preferences);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const cart = getActiveCart(req.user.id);

        const existing = db.prepare(`
            SELECT * FROM cart_items
            WHERE cart_id = ? AND menu_item_id = ?
        `).get(cart.id, menuItemId);

        const newQuantity = existing
            ? existing.quantity + quantity
            : quantity;

        const currentTotal = db.prepare(`
            SELECT COALESCE(
                SUM(ci.quantity * mi.price), 0
            ) AS total
            FROM cart_items ci
            JOIN menu_items mi ON ci.menu_item_id = mi.id
            WHERE ci.cart_id = ?
        `).get(cart.id).total;

        const newTotal =
            Number(currentTotal) + Number(item.price) * quantity;

        // Total cart budget protection
        if (
            preferences.budget_limit !== null &&
            preferences.budget_limit !== undefined &&
            newTotal > Number(preferences.budget_limit)
        ) {
            return res.status(400).json({
                success: false,
                message: `Adding this item would exceed your total budget of ₹${preferences.budget_limit}. Current cart total: ₹${currentTotal}.`
            });
        }

        if (existing) {
            db.prepare(`
                UPDATE cart_items
                SET quantity = ?
                WHERE id = ? AND cart_id = ?
            `).run(newQuantity, existing.id, cart.id);
        } else {
            db.prepare(`
                INSERT INTO cart_items
                (cart_id, menu_item_id, quantity)
                VALUES (?, ?, ?)
            `).run(cart.id, menuItemId, quantity);
        }

        res.status(201).json({
            success: true,
            message: "Item added to cart successfully.",
            cart_total: newTotal
        });

    } catch (error) {
        console.error("Add to cart error:", error);

        res.status(500).json({
            success: false,
            message: "Could not add item to cart."
        });
    }
});

// ======================================
// VIEW CART
// ======================================

router.get("/", (req, res) => {
    try {
        const cart = db.prepare(`
            SELECT * FROM carts
            WHERE user_id = ? AND status = 'active'
            ORDER BY id DESC LIMIT 1
        `).get(req.user.id);

        if (!cart) {
            return res.json({
                success: true,
                items: [],
                total: 0
            });
        }

        const items = db.prepare(`
            SELECT
                ci.id AS cart_item_id,
                ci.quantity,
                mi.id AS menu_item_id,
                mi.name,
                mi.price,
                mi.is_vegetarian,
                mi.is_jain,
                mi.allergens,
                mi.allergen_info_verified,
                r.name AS restaurant_name,
                (ci.quantity * mi.price) AS subtotal
            FROM cart_items ci
            JOIN menu_items mi ON ci.menu_item_id = mi.id
            JOIN restaurants r ON mi.restaurant_id = r.id
            WHERE ci.cart_id = ?
        `).all(cart.id);

        const total = items.reduce(
            (sum, item) => sum + item.subtotal,
            0
        );

        const preferences = getUserPreferences(req.user.id);

        const checkedItems = items.map(item => {
            const validationError = validateItem(
                item,
                preferences
            );

            return {
                ...item,
                allergens: parseAllergens(item.allergens),
                allergen_info_verified:
                    Number(item.allergen_info_verified) === 1,
                eligible: validationError === null,
                validation_warning: validationError
            };
        });

        res.json({
            success: true,
            cart_id: cart.id,
            items: checkedItems,
            total,
            budget_limit: preferences?.budget_limit ?? null,
            remaining_budget:
                preferences?.budget_limit == null
                    ? null
                    : Number(preferences.budget_limit) - total
        });

    } catch (error) {
        console.error("View cart error:", error);

        res.status(500).json({
            success: false,
            message: "Could not fetch cart."
        });
    }
});

// ======================================
// UPDATE ITEM QUANTITY
// ======================================

router.patch("/items/:itemId", (req, res) => {
    try {
        const itemId = Number(req.params.itemId);
        const quantity = Number(req.body.quantity);

        if (
            !Number.isInteger(itemId) ||
            itemId <= 0 ||
            !Number.isInteger(quantity) ||
            quantity <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid item ID and positive quantity are required."
            });
        }

        const cart = db.prepare(`
            SELECT id FROM carts
            WHERE user_id = ? AND status = 'active'
            ORDER BY id DESC LIMIT 1
        `).get(req.user.id);

        if (!cart) {
            return res.status(404).json({
                success: false,
                message: "Cart not found."
            });
        }

        const cartItem = db.prepare(`
            SELECT
                ci.*,
                mi.price,
                mi.is_vegetarian,
                mi.is_jain,
                mi.is_available,
                mi.allergens,
                mi.allergen_info_verified
            FROM cart_items ci
            JOIN menu_items mi ON ci.menu_item_id = mi.id
            WHERE ci.id = ? AND ci.cart_id = ?
        `).get(itemId, cart.id);

        if (!cartItem) {
            return res.status(404).json({
                success: false,
                message: "Cart item not found."
            });
        }

        if (Number(cartItem.is_available) !== 1) {
            return res.status(400).json({
                success: false,
                message: "This item is no longer available."
            });
        }

        const preferences = getUserPreferences(req.user.id);

        const validationError = validateItem(
            cartItem,
            preferences
        );

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const otherItemsTotal = db.prepare(`
            SELECT COALESCE(
                SUM(ci.quantity * mi.price), 0
            ) AS total
            FROM cart_items ci
            JOIN menu_items mi ON ci.menu_item_id = mi.id
            WHERE ci.cart_id = ? AND ci.id != ?
        `).get(cart.id, itemId).total;

        const newTotal =
            Number(otherItemsTotal) +
            Number(cartItem.price) * quantity;

        if (
            preferences.budget_limit !== null &&
            preferences.budget_limit !== undefined &&
            newTotal > Number(preferences.budget_limit)
        ) {
            return res.status(400).json({
                success: false,
                message: `Updated quantity exceeds your budget of ₹${preferences.budget_limit}.`
            });
        }

        db.prepare(`
            UPDATE cart_items
            SET quantity = ?
            WHERE id = ? AND cart_id = ?
        `).run(quantity, itemId, cart.id);

        res.json({
            success: true,
            message: "Cart quantity updated.",
            total: newTotal
        });

    } catch (error) {
        console.error("Update cart error:", error);

        res.status(500).json({
            success: false,
            message: "Could not update cart."
        });
    }
});

// ======================================
// REMOVE ITEM FROM CART
// ======================================

router.delete("/items/:itemId", (req, res) => {
    try {
        const itemId = Number(req.params.itemId);

        if (!Number.isInteger(itemId) || itemId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid cart item ID."
            });
        }

        const cart = db.prepare(`
            SELECT id FROM carts
            WHERE user_id = ? AND status = 'active'
            ORDER BY id DESC LIMIT 1
        `).get(req.user.id);

        if (!cart) {
            return res.status(404).json({
                success: false,
                message: "Cart not found."
            });
        }

        const result = db.prepare(`
            DELETE FROM cart_items
            WHERE id = ? AND cart_id = ?
        `).run(itemId, cart.id);

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: "Cart item not found."
            });
        }

        res.json({
            success: true,
            message: "Item removed from cart."
        });

    } catch (error) {
        console.error("Remove cart item error:", error);

        res.status(500).json({
            success: false,
            message: "Could not remove item."
        });
    }
});

module.exports = router;


