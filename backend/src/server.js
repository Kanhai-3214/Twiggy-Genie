
const express = require("express");
const cors = require("cors");
const path = require("path");

require("dotenv").config({
    path: path.resolve(__dirname, "../../.env")
});

// Connect database
require("./database");

// Import routes
const authRoutes = require("./routes/auth");
const restaurantRoutes = require("./routes/restaurants");
const cartRoutes = require("./routes/cart");
const orderRoutes = require("./routes/orders");
const aiRoutes = require("./routes/ai");

// Initialize Express
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/ai", aiRoutes);

// Home route
app.get("/", (req, res) => {
    res.json({
        message: "Welcome to TwiggyGennie API!",
        status: "Running"
    });
});

// Health check
app.get("/health", (req, res) => {
    res.json({
        success: true,
        message: "Twiggy Genie server is healthy"
    });
});

// Render provides the PORT environment variable
const PORT = process.env.PORT || 5000;

// Listen on all network interfaces
app.listen(PORT, "0.0.0.0", () => {
    console.log("--------------------------------");
    console.log("TwiggyGennie server running!");
    console.log(`Port: ${PORT}`);
    console.log("AI route enabled!");
    console.log("--------------------------------");
});
