
const express = require("express");
const crypto = require("crypto");
const db = require("../database");
const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authenticateToken);

// Confirmations expire after 10 minutes.
const pendingConfirmations = new Map();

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
// GET ACTIVE CART
// ======================================

function getCart(userId) {
    const cart = db.prepare(`
        SELECT * FROM carts
        WHERE user_id = ? AND status = 'active'
        ORDER BY id DESC LIMIT 1
    `).get(userId);

    if (!cart) return null;

    const items = db.prepare(`
        SELECT
            ci.menu_item_id,
            ci.quantity,
            mi.name,
            mi.price,
            mi.is_vegetarian,
            mi.is_jain,
            mi.is_available,
            mi.allergens,
            mi.allergen_info_verified
        FROM cart_items ci
        JOIN menu_items mi ON ci.menu_item_id = mi.id
        WHERE ci.cart_id = ?
    `).all(cart.id);

    return { cart, items };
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
// VALIDATE ORDER
// ======================================

function validateOrder(items, preferences) {
    if (!preferences) {
        return "User preferences could not be found.";
    }

    const preference = String(
        preferences.food_preference || "any"
    ).toLowerCase();

    const userAllergens = parseAllergens(
        preferences.allergens
    );

    for (const item of items) {
        if (Number(item.is_available) !== 1) {
            return `${item.name} is no longer available.`;
        }

        // Vegetarian protection
        if (
            preference === "vegetarian" &&
            Number(item.is_vegetarian) !== 1
        ) {
            return `${item.name} does not match your vegetarian preference.`;
        }

        // Jain protection
        if (
            preference === "jain" &&
            Number(item.is_jain) !== 1
        ) {
            return `${item.name} does not match your Jain preference.`;
        }

        // Allergen protection
        if (userAllergens.length > 0) {
            if (Number(item.allergen_info_verified) !== 1) {
                return `Cannot order ${item.name} because its allergen information is unverified.`;
            }

            const itemAllergens = parseAllergens(item.allergens);

            const conflicts = userAllergens.filter(allergen =>
                itemAllergens.includes(allergen)
            );

            if (conflicts.length > 0) {
                return `${item.name} contains your declared allergen: ${conflicts.join(", ")}.`;
            }
        }
    }

    // Calculate complete order total
    const total = items.reduce(
        (sum, item) =>
            sum + Number(item.price) * Number(item.quantity),
        0
    );

    // Budget protection
    if (
        preferences.budget_limit !== null &&
        preferences.budget_limit !== undefined &&
        total > Number(preferences.budget_limit)
    ) {
        return `Your order total ₹${total} exceeds your budget of ₹${preferences.budget_limit}.`;
    }

    return null;
}

// ======================================
// 1. PREVIEW ORDER
// ======================================

router.post("/preview", (req, res) => {
    try {
        const deliveryAddress = String(
            req.body.delivery_address || ""
        ).trim();

        if (!deliveryAddress) {
            return res.status(400).json({
                success: false,
                message: "Delivery address is required."
            });
        }

        const result = getCart(req.user.id);

        if (!result || result.items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Your cart is empty."
            });
        }

        const preferences = getUserPreferences(req.user.id);

        const validationError = validateOrder(
            result.items,
            preferences
        );

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const total = result.items.reduce(
            (sum, item) =>
                sum + Number(item.price) * Number(item.quantity),
            0
        );

        const confirmationId = crypto.randomUUID();

        pendingConfirmations.set(confirmationId, {
            userId: req.user.id,
            cartId: result.cart.id,
            deliveryAddress,
            total,

            items: result.items.map(item => ({
                menu_item_id: item.menu_item_id,
                quantity: item.quantity,
                price: item.price
            })),

            expiresAt: Date.now() + 10 * 60 * 1000
        });

        return res.json({
            success: true,
            message: "Order preview created. Explicit confirmation is required before placing the order.",
            confirmation_id: confirmationId,
            expires_in_minutes: 10,
            delivery_address: deliveryAddress,
            items: result.items,
            total,
            budget_limit: preferences.budget_limit
        });

    } catch (error) {
        console.error("Order preview error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not preview order."
        });
    }
});

// ======================================
// 2. PLACE ORDER
// ======================================

router.post("/", (req, res) => {
    try {
        const { confirmation_id } = req.body;

        if (
            typeof confirmation_id !== "string" ||
            !confirmation_id.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid confirmation ID is required."
            });
        }

        const confirmation = pendingConfirmations.get(
            confirmation_id
        );

        if (
            !confirmation ||
            confirmation.userId !== req.user.id
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid confirmation ID."
            });
        }

        if (confirmation.expiresAt <= Date.now()) {
            pendingConfirmations.delete(confirmation_id);

            return res.status(400).json({
                success: false,
                message: "Confirmation expired. Preview your order again."
            });
        }

        const currentCart = getCart(req.user.id);

        if (
            !currentCart ||
            currentCart.cart.id !== confirmation.cartId
        ) {
            return res.status(400).json({
                success: false,
                message: "Cart changed. Preview your order again."
            });
        }

        const preferences = getUserPreferences(req.user.id);

        // Revalidate dietary, allergen and budget rules
        // immediately before final placement.
        const validationError = validateOrder(
            currentCart.items,
            preferences
        );

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const currentItems = currentCart.items;

        const sameItems =
            currentItems.length === confirmation.items.length &&
            confirmation.items.every(saved => {
                const current = currentItems.find(
                    item => item.menu_item_id === saved.menu_item_id
                );

                return (
                    current &&
                    Number(current.quantity) === Number(saved.quantity) &&
                    Number(current.price) === Number(saved.price) &&
                    Number(current.is_available) === 1
                );
            });

        const currentTotal = currentItems.reduce(
            (sum, item) =>
                sum + Number(item.price) * Number(item.quantity),
            0
        );

        if (
            !sameItems ||
            currentTotal !== confirmation.total
        ) {
            return res.status(400).json({
                success: false,
                message: "Cart or prices changed. Preview your order again."
            });
        }

        // Create order and update cart atomically
        const createOrder = db.transaction(() => {
            const orderResult = db.prepare(`
                INSERT INTO orders
                (user_id, total_amount, status, delivery_address)
                VALUES (?, ?, ?, ?)
            `).run(
                req.user.id,
                confirmation.total,
                "placed",
                confirmation.deliveryAddress
            );

            const orderId = orderResult.lastInsertRowid;

            const insertItem = db.prepare(`
                INSERT INTO order_items
                (order_id, menu_item_id, quantity, price)
                VALUES (?, ?, ?, ?)
            `);

            for (const item of confirmation.items) {
                insertItem.run(
                    orderId,
                    item.menu_item_id,
                    item.quantity,
                    item.price
                );
            }

            db.prepare(`
                UPDATE carts
                SET status = 'ordered'
                WHERE id = ? AND user_id = ?
            `).run(
                confirmation.cartId,
                req.user.id
            );

            return orderId;
        });

        const orderId = createOrder();

        // Confirmation cannot be reused
        pendingConfirmations.delete(confirmation_id);

        return res.status(201).json({
            success: true,
            message: "Order placed successfully.",
            order_id: orderId,
            total: confirmation.total,
            status: "placed"
        });

    } catch (error) {
        console.error("Place order error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not place order."
        });
    }
});

// ======================================
// 3. GET ALL USER ORDERS - NEW
// ======================================

router.get("/", (req, res) => {
    try {
        const orders = db.prepare(`
            SELECT *
            FROM orders
            WHERE user_id = ?
            ORDER BY id DESC
        `).all(req.user.id);

        const getItems = db.prepare(`
            SELECT
                oi.quantity,
                oi.price,
                mi.name
            FROM order_items oi
            JOIN menu_items mi
                ON oi.menu_item_id = mi.id
            WHERE oi.order_id = ?
        `);

        const ordersWithItems = orders.map(order => ({
            ...order,
            items: getItems.all(order.id)
        }));

        return res.json({
            success: true,
            total_orders: ordersWithItems.length,
            orders: ordersWithItems
        });

    } catch (error) {
        console.error("Get all orders error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not fetch orders."
        });
    }
});

// ======================================
// 4. TRACK INDIVIDUAL ORDER
// ======================================

router.get("/:id", (req, res) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID."
            });
        }

        const order = db.prepare(`
            SELECT * FROM orders
            WHERE id = ? AND user_id = ?
        `).get(orderId, req.user.id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        const items = db.prepare(`
            SELECT
                oi.quantity,
                oi.price,
                mi.name
            FROM order_items oi
            JOIN menu_items mi ON oi.menu_item_id = mi.id
            WHERE oi.order_id = ?
        `).all(orderId);

        return res.json({
            success: true,
            order,
            items
        });

    } catch (error) {
        console.error("Track order error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not track order."
        });
    }
});

// ======================================
// 5. CANCEL ORDER
// ======================================

router.post("/:id/cancel", (req, res) => {
    try {
        const orderId = Number(req.params.id);

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID."
            });
        }

        const order = db.prepare(`
            SELECT * FROM orders
            WHERE id = ? AND user_id = ?
        `).get(orderId, req.user.id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        if (order.status !== "placed") {
            return res.status(400).json({
                success: false,
                message: "This order cannot be cancelled."
            });
        }

        db.prepare(`
            UPDATE orders
            SET status = 'cancelled'
            WHERE id = ? AND user_id = ?
        `).run(orderId, req.user.id);

        return res.json({
            success: true,
            message: "Order cancelled successfully.",
            order_id: orderId,
            status: "cancelled"
        });

    } catch (error) {
        console.error("Cancel order error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not cancel order."
        });
    }
});

module.exports = router;
