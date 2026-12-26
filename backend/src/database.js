
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// ======================================
// DATABASE DIRECTORY SETUP
// ======================================

// Database directory: project-root/data
const dbDir = path.join(__dirname, "../../data");

// Automatically create directory if missing
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

// Connect database
const dbPath = path.join(dbDir, "twiggy.db");
const db = new Database(dbPath);

db.pragma("foreign_keys = ON");

console.log("Database location:", dbPath);

// ======================================
// DATABASE MIGRATION HELPER
// ======================================

function addColumnIfMissing(table, column, definition) {
    const columns = db.prepare(
        `PRAGMA table_info(${table})`
    ).all();

    const exists = columns.some(
        col => col.name === column
    );

    if (!exists) {
        db.exec(
            `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`
        );

        console.log(`Added ${column} to ${table}`);
    }
}

// ======================================
// 1. USERS TABLE
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        food_preference TEXT DEFAULT 'any',
        budget_limit REAL DEFAULT NULL,
        allergens TEXT NOT NULL DEFAULT '[]',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
`);

addColumnIfMissing(
    "users",
    "budget_limit",
    "REAL DEFAULT NULL"
);

addColumnIfMissing(
    "users",
    "allergens",
    "TEXT NOT NULL DEFAULT '[]'"
);

// ======================================
// 2. RESTAURANTS TABLE
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS restaurants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        cuisine TEXT NOT NULL,
        location TEXT NOT NULL,
        rating REAL DEFAULT 0,
        is_open INTEGER DEFAULT 1
    );
`);

// ======================================
// 3. MENU ITEMS TABLE
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS menu_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        restaurant_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        category TEXT,
        is_vegetarian INTEGER DEFAULT 0,
        is_jain INTEGER DEFAULT 0,
        is_available INTEGER DEFAULT 1,
        allergens TEXT NOT NULL DEFAULT '[]',
        allergen_info_verified INTEGER DEFAULT 0,
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
    );
`);

addColumnIfMissing(
    "menu_items",
    "allergens",
    "TEXT NOT NULL DEFAULT '[]'"
);

addColumnIfMissing(
    "menu_items",
    "allergen_info_verified",
    "INTEGER DEFAULT 0"
);

// ======================================
// 4. CARTS TABLE
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS carts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    );
`);

// ======================================
// 5. CART ITEMS TABLE
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS cart_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cart_id INTEGER NOT NULL,
        menu_item_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (cart_id) REFERENCES carts(id),
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
    );
`);

// ======================================
// 6. ORDERS TABLE
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        total_amount REAL NOT NULL DEFAULT 0,
        status TEXT DEFAULT 'pending',
        delivery_address TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    );
`);

// ======================================
// 7. ORDER ITEMS TABLE
// ======================================

db.exec(`
    CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        menu_item_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        price REAL NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders(id),
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
    );
`);

// ======================================
// SAMPLE RESTAURANTS
// ======================================

const restaurants = [
    {
        name: "Spice Garden",
        cuisine: "North Indian",
        location: "Dhanbad",
        rating: 4.5,
        is_open: 1
    },
    {
        name: "Green Bowl",
        cuisine: "Healthy Food",
        location: "Dhanbad",
        rating: 4.3,
        is_open: 1
    },
    {
        name: "Pizza Corner",
        cuisine: "Italian",
        location: "Dhanbad",
        rating: 4.2,
        is_open: 1
    }
];

const insertRestaurant = db.prepare(`
    INSERT INTO restaurants
    (name, cuisine, location, rating, is_open)
    SELECT ?, ?, ?, ?, ?
    WHERE NOT EXISTS (
        SELECT 1 FROM restaurants
        WHERE name = ? AND location = ?
    )
`);

const seedRestaurants = db.transaction(() => {
    for (const restaurant of restaurants) {
        insertRestaurant.run(
            restaurant.name,
            restaurant.cuisine,
            restaurant.location,
            restaurant.rating,
            restaurant.is_open,
            restaurant.name,
            restaurant.location
        );
    }
});

seedRestaurants();

// ======================================
// SAMPLE MENU ITEMS
// DEMO ALLERGEN DATA
// ======================================

const menuItems = [
    {
        restaurant: "Spice Garden",
        name: "Paneer Butter Masala",
        description: "Creamy paneer curry",
        price: 220,
        category: "Main Course",
        is_vegetarian: 1,
        is_jain: 0,
        allergens: ["milk"]
    },
    {
        restaurant: "Spice Garden",
        name: "Dal Makhani",
        description: "Slow-cooked black lentils",
        price: 180,
        category: "Main Course",
        is_vegetarian: 1,
        is_jain: 0,
        allergens: ["milk"]
    },
    {
        restaurant: "Spice Garden",
        name: "Jeera Rice",
        description: "Rice cooked with cumin",
        price: 120,
        category: "Rice",
        is_vegetarian: 1,
        is_jain: 1,
        allergens: []
    },
    {
        restaurant: "Green Bowl",
        name: "Veg Salad",
        description: "Fresh vegetable salad",
        price: 130,
        category: "Healthy",
        is_vegetarian: 1,
        is_jain: 1,
        allergens: []
    },
    {
        restaurant: "Green Bowl",
        name: "Fruit Bowl",
        description: "Fresh seasonal fruits",
        price: 150,
        category: "Healthy",
        is_vegetarian: 1,
        is_jain: 1,
        allergens: []
    },
    {
        restaurant: "Green Bowl",
        name: "Paneer Wrap",
        description: "Grilled paneer vegetable wrap",
        price: 170,
        category: "Snacks",
        is_vegetarian: 1,
        is_jain: 0,
        allergens: ["milk", "wheat"]
    },
    {
        restaurant: "Pizza Corner",
        name: "Margherita Pizza",
        description: "Classic cheese pizza",
        price: 199,
        category: "Pizza",
        is_vegetarian: 1,
        is_jain: 0,
        allergens: ["milk", "wheat"]
    },
    {
        restaurant: "Pizza Corner",
        name: "Farmhouse Pizza",
        description: "Pizza with fresh vegetables",
        price: 249,
        category: "Pizza",
        is_vegetarian: 1,
        is_jain: 0,
        allergens: ["milk", "wheat"]
    },
    {
        restaurant: "Pizza Corner",
        name: "Garlic Bread",
        description: "Toasted garlic bread",
        price: 99,
        category: "Snacks",
        is_vegetarian: 1,
        is_jain: 0,
        allergens: ["wheat", "milk"]
    }
];

// ======================================
// INSERT OR UPDATE MENU ITEMS
// ======================================

const insertMenuItem = db.prepare(`
    INSERT INTO menu_items (
        restaurant_id,
        name,
        description,
        price,
        category,
        is_vegetarian,
        is_jain,
        is_available,
        allergens,
        allergen_info_verified
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 0)
    ON CONFLICT DO NOTHING
`);

const updateMenuItem = db.prepare(`
    UPDATE menu_items
    SET
        description = ?,
        price = ?,
        category = ?,
        is_vegetarian = ?,
        is_jain = ?,
        is_available = 1,
        allergens = ?,
        allergen_info_verified = 0
    WHERE restaurant_id = ? AND name = ?
`);

const seedMenu = db.transaction(() => {
    for (const item of menuItems) {
        const restaurant = db.prepare(`
            SELECT id
            FROM restaurants
            WHERE name = ?
            LIMIT 1
        `).get(item.restaurant);

        if (!restaurant) {
            throw new Error(
                "Restaurant not found: " + item.restaurant
            );
        }

        const allergenJSON = JSON.stringify(item.allergens);

        insertMenuItem.run(
            restaurant.id,
            item.name,
            item.description,
            item.price,
            item.category,
            item.is_vegetarian,
            item.is_jain,
            allergenJSON
        );

        updateMenuItem.run(
            item.description,
            item.price,
            item.category,
            item.is_vegetarian,
            item.is_jain,
            allergenJSON,
            restaurant.id,
            item.name
        );
    }
});

seedMenu();

// ======================================
// DATABASE STARTUP MESSAGES
// ======================================

console.log("==================================");
console.log("Twiggy Genie database connected!");
console.log("Database tables initialized!");
console.log("Dietary and allergen fields ready!");
console.log("Demo menu data initialized!");
console.log("==================================");

// ======================================
// EXPORT DATABASE
// ======================================

module.exports = db;
