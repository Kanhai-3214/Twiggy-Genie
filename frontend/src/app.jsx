import React, { useEffect, useState } from "react";
import Auth from "./components/Auth";
import RestaurantMenu from "./components/RestaurantMenu";

const API = "https://twiggy-genie-nm10.onrender.com/api";

function App() {
    const [restaurants, setRestaurants] = useState([]);
    const [selectedRestaurant, setSelectedRestaurant] = useState(null);
    const [user, setUser] = useState(null);
    const [token, setToken] = useState("");
    const [cart, setCart] = useState([]);
    const [showCart, setShowCart] = useState(false);
    const [showOrders, setShowOrders] = useState(false);

    // Budget settings
    const [budgetInput, setBudgetInput] = useState("");
    const [budgetSaving, setBudgetSaving] = useState(false);
    const [budgetMessage, setBudgetMessage] = useState("");

    // Food preference settings
    const [foodPreference, setFoodPreference] = useState("any");
    const [preferenceSaving, setPreferenceSaving] = useState(false);
    const [preferenceMessage, setPreferenceMessage] = useState("");

    const [orders, setOrders] = useState([]);
    const [ordersLoading, setOrdersLoading] = useState(false);
    const [ordersError, setOrdersError] = useState("");

    const [message, setMessage] = useState(
        "Hello! I'm Twiggy Genie. What would you like to eat today?"
    );

    const [loading, setLoading] = useState(true);

    // AI Chatbot states
    const [chatInput, setChatInput] = useState("");
    const [chatMessages, setChatMessages] = useState([]);
    const [chatLoading, setChatLoading] = useState(false);

    // Checkout states
    const [deliveryAddress, setDeliveryAddress] = useState("");
    const [orderPreview, setOrderPreview] = useState(null);
    const [orderResult, setOrderResult] = useState(null);
    const [checkoutLoading, setCheckoutLoading] = useState(false);

    // Load restaurants
    useEffect(() => {
        fetch(`${API}/restaurants`)
            .then(response => response.json())
            .then(data => {
                setRestaurants(data.restaurants || []);
                setLoading(false);
            })
            .catch(() => {
                setMessage("Unable to connect to Twiggy Genie server.");
                setLoading(false);
            });
    }, []);

    // Login
    async function handleLogin(newToken, newUser) {
        setToken(newToken);
        setUser(newUser);

        setBudgetInput(
            newUser.budget_limit === null ||
            newUser.budget_limit === undefined
                ? ""
                : String(newUser.budget_limit)
        );

        setBudgetMessage("");
        setFoodPreference(newUser.food_preference || "any");
        setPreferenceMessage("");
        setMessage(`Welcome, ${newUser.name}! What would you like to eat?`);

        await loadCart(newToken);
    }

    // Save the user's budget preference
    async function handleSaveBudget() {
        if (!token) {
            setBudgetMessage("Please log in first.");
            return;
        }

        const trimmedBudget = budgetInput.trim();
        let budgetLimit = null;

        if (trimmedBudget !== "") {
            budgetLimit = Number(trimmedBudget);

            if (!Number.isFinite(budgetLimit) || budgetLimit < 0) {
                setBudgetMessage(
                    "Please enter a valid non-negative budget."
                );
                return;
            }
        }

        setBudgetSaving(true);
        setBudgetMessage("");

        try {
            const response = await fetch(`${API}/auth/preferences`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    budget_limit: budgetLimit
                })
            });

            const data = await response.json();

            if (!response.ok || data.success === false) {
                throw new Error(
                    data.message || "Unable to save budget."
                );
            }

            const updatedUser = data.user || data;

            setUser(previous => ({
                ...previous,
                ...updatedUser
            }));

            setBudgetInput(
                updatedUser.budget_limit === null ||
                updatedUser.budget_limit === undefined
                    ? ""
                    : String(updatedUser.budget_limit)
            );

            setBudgetMessage(
                budgetLimit === null
                    ? "Budget limit removed successfully."
                    : `Budget saved successfully: ₹${budgetLimit}.`
            );

        } catch (error) {
            setBudgetMessage(error.message);
        } finally {
            setBudgetSaving(false);
        }
    }

    // Save the user's food preference
    async function handleSaveFoodPreference() {
        if (!token) {
            setPreferenceMessage("Please log in first.");
            return;
        }

        setPreferenceSaving(true);
        setPreferenceMessage("");

        try {
            const response = await fetch(`${API}/auth/preferences`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    food_preference: foodPreference
                })
            });

            const data = await response.json();

            if (!response.ok || data.success === false) {
                throw new Error(
                    data.message || "Unable to save food preference."
                );
            }

            const updatedUser = data.user || data;
            setUser(previous => ({
                ...previous,
                ...updatedUser
            }));
            setFoodPreference(
                updatedUser.food_preference || foodPreference
            );
            setPreferenceMessage("Food preference saved successfully.");
        } catch (error) {
            setPreferenceMessage(error.message);
        } finally {
            setPreferenceSaving(false);
        }
    }

    // AI Chatbot function
    async function handleSendChat() {
        const userMessage = chatInput.trim();

        if (!userMessage || chatLoading) return;

        if (!token) {
            setMessage("Please log in before chatting with Twiggy.");
            return;
        }

        setChatInput("");

        setChatMessages(previous => [
            ...previous,
            { role: "user", text: userMessage }
        ]);

        setChatLoading(true);

        try {
            const response = await fetch(`${API}/ai/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    message: userMessage
                })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "AI response failed.");
            }

            setChatMessages(previous => [
                ...previous,
                {
                    role: "assistant",
                    text: data.reply ||
                        "Sorry, I couldn't generate a response."
                }
            ]);

            // Refresh cart after AI uses an MCP cart tool.
            await loadCart();

        } catch (error) {
            setChatMessages(previous => [
                ...previous,
                {
                    role: "assistant",
                    text: `Sorry, something went wrong: ${error.message}`
                }
            ]);
        } finally {
            setChatLoading(false);
        }
    }

    // Load user's cart
    async function loadCart(authToken = token) {
        if (!authToken) return;

        try {
            const response = await fetch(`${API}/cart`, {
                headers: {
                    Authorization: `Bearer ${authToken}`
                }
            });

            const data = await response.json();

            if (response.ok) {
                setCart(data.items || []);
            }
        } catch (error) {
            console.error("Cart loading error:", error);
        }
    }

    // Load user's order history
    async function loadOrders(authToken = token) {
        if (!authToken) return;

        setOrdersLoading(true);
        setOrdersError("");

        try {
            const response = await fetch(`${API}/orders`, {
                headers: {
                    Authorization: `Bearer ${authToken}`
                }
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || "Unable to load your orders."
                );
            }

            setOrders(data.orders || []);

        } catch (error) {
            setOrdersError(error.message);
        } finally {
            setOrdersLoading(false);
        }
    }

    // Cancel an order
    async function handleCancelOrder(orderId) {
        const confirmed = window.confirm(
            `Are you sure you want to cancel order #${orderId}?`
        );

        if (!confirmed) return;

        try {
            const response = await fetch(
                `${API}/orders/${orderId}/cancel`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || "Unable to cancel this order."
                );
            }

            setMessage(`Order #${orderId} cancelled successfully.`);
            await loadOrders();

        } catch (error) {
            setOrdersError(error.message);
        }
    }

    // Add item to cart
    async function addToCart(item) {
        if (!token) {
            setMessage(
                "Please log in before adding food to your cart."
            );
            return;
        }

        try {
            const response = await fetch(`${API}/cart/items`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    menu_item_id: item.id,
                    quantity: 1
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Could not add item");
            }

            await loadCart();
            setMessage(`${item.name} added to your cart!`);

        } catch (error) {
            setMessage(error.message);
        }
    }

    // Update cart quantity
    async function updateQuantity(itemId, quantity) {
        try {
            const response = await fetch(
                `${API}/cart/items/${itemId}`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({ quantity })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || "Could not update quantity"
                );
            }

            await loadCart();

        } catch (error) {
            setMessage(error.message);
        }
    }

    // Remove item from cart
    async function removeFromCart(itemId) {
        try {
            const response = await fetch(
                `${API}/cart/items/${itemId}`,
                {
                    method: "DELETE",
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || "Could not remove item"
                );
            }

            await loadCart();
            setMessage("Item removed from cart.");

        } catch (error) {
            setMessage(error.message);
        }
    }

    // Step 1: Preview the order
    async function handlePreviewOrder() {
        if (cart.length === 0) {
            setMessage("Your cart is empty.");
            return;
        }

        if (!deliveryAddress.trim()) {
            setMessage("Please enter your delivery address.");
            return;
        }

        setCheckoutLoading(true);
        setOrderPreview(null);
        setOrderResult(null);

        try {
            const response = await fetch(`${API}/orders/preview`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    delivery_address: deliveryAddress.trim()
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || "Unable to preview order."
                );
            }

            setOrderPreview(data);
            setMessage(
                "Your order preview is ready. Please review it."
            );

        } catch (error) {
            setMessage(error.message);
        } finally {
            setCheckoutLoading(false);
        }
    }

    // Step 2: Confirm and place the order
    async function handlePlaceOrder() {
        if (!orderPreview?.confirmation_id) {
            setMessage("Please preview your order again.");
            return;
        }

        const confirmed = window.confirm(
            "Are you sure you want to place this order?"
        );

        if (!confirmed) return;

        setCheckoutLoading(true);

        try {
            const response = await fetch(`${API}/orders`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    confirmation_id: orderPreview.confirmation_id
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || "Unable to place order."
                );
            }

            setOrderResult(data);
            setOrderPreview(null);
            setCart([]);
            setMessage(
                "Congratulations! Your order has been placed."
            );

            await loadCart();

        } catch (error) {
            setMessage(error.message);
        } finally {
            setCheckoutLoading(false);
        }
    }

    function resetCheckout() {
        setOrderPreview(null);
        setOrderResult(null);
        setDeliveryAddress("");
    }

    const cartTotal = cart.reduce(
        (sum, item) => sum + Number(item.subtotal || 0),
        0
    );

    const cartCount = cart.reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0
    );

    return (
        <div className="app">

            {/* NAVBAR */}
            <header className="navbar">
                <h1>🍃 Twiggy Genie</h1>
                <span>AI-powered food ordering</span>

                {user && (
                    <div>
                        <span>Hi, {user.name}</span>

                        <button onClick={() => {
                            setShowCart(!showCart);
                            setShowOrders(false);
                            resetCheckout();
                        }}>
                            🛒 Cart ({cartCount})
                        </button>

                        <button onClick={async () => {
                            setShowOrders(true);
                            setShowCart(false);
                            setSelectedRestaurant(null);
                            resetCheckout();
                            await loadOrders();
                        }}>
                            📦 My Orders
                        </button>

                        <button onClick={() => {
                            setUser(null);
                            setToken("");
                            setCart([]);
                            setSelectedRestaurant(null);
                            setShowCart(false);
                            setShowOrders(false);
                            setOrders([]);
                            setOrdersError("");
                            setChatMessages([]);
                            setBudgetInput("");
                            setBudgetMessage("");
                            setFoodPreference("any");
                            setPreferenceMessage("");
                            resetCheckout();
                            setMessage("You have been logged out.");
                        }}>
                            Logout
                        </button>
                    </div>
                )}
            </header>

            <main className="container">

                {/* HERO */}
                <section className="hero">
                    <p className="tagline">
                        YOUR PERSONAL FOOD ASSISTANT
                    </p>

                    <h2>
                        Cravings? We've got a Genie for that.
                    </h2>

                    <p>
                        Discover restaurants and order your favourite food using AI.
                    </p>
                </section>

                {/* AI CHATBOT */}
                <section className="chat-card">
                    <h2>💬 Talk to Twiggy</h2>

                    <div
                        style={{
                            height: "280px",
                            overflowY: "auto",
                            padding: "12px",
                            background: "#f7faf7",
                            borderRadius: "10px",
                            marginBottom: "15px"
                        }}
                    >
                        {chatMessages.length === 0 && (
                            <div className="chat-message">
                                Hello! I'm Twiggy Genie. What would you like to eat today?
                            </div>
                        )}

                        {chatMessages.map((chat, index) => (
                            <div
                                key={index}
                                style={{
                                    textAlign: chat.role === "user"
                                        ? "right"
                                        : "left",
                                    margin: "12px 0"
                                }}
                            >
                                <div
                                    style={{
                                        display: "inline-block",
                                        padding: "12px",
                                        borderRadius: "12px",
                                        maxWidth: "85%",
                                        background: chat.role === "user"
                                            ? "#d9f5df"
                                            : "#ffffff",
                                        textAlign: "left",
                                        whiteSpace: "pre-wrap"
                                    }}
                                >
                                    <strong>
                                        {chat.role === "user"
                                            ? "You"
                                            : "Twiggy Genie"}
                                    </strong>

                                    <p>{chat.text}</p>
                                </div>
                            </div>
                        ))}

                        {chatLoading && (
                            <p>🤖 Twiggy is thinking...</p>
                        )}
                    </div>

                    {!user ? (
                        <p>
                            Please log in to start chatting with Twiggy.
                        </p>
                    ) : (
                        <div style={{ display: "flex", gap: "8px" }}>
                            <input
                                type="text"
                                value={chatInput}
                                placeholder="Ask Twiggy what you want to eat..."
                                onChange={event =>
                                    setChatInput(event.target.value)
                                }
                                onKeyDown={event => {
                                    if (event.key === "Enter") {
                                        handleSendChat();
                                    }
                                }}
                                disabled={chatLoading}
                                style={{
                                    flex: 1,
                                    padding: "12px",
                                    borderRadius: "8px",
                                    border: "1px solid #ccc"
                                }}
                            />

                            <button
                                onClick={handleSendChat}
                                disabled={
                                    chatLoading || !chatInput.trim()
                                }
                            >
                                {chatLoading ? "..." : "Send"}
                            </button>
                        </div>
                    )}

                    <p className="hint">
                        Try asking: "Find vegetarian restaurants in Dhanbad"
                    </p>
                </section>

                {/* MAIN CONTENT */}
                {!user ? (

                    <Auth onLogin={handleLogin} />

                ) : showOrders ? (

                    /* MY ORDERS PAGE */
                    <section className="restaurants">
                        <h2>📦 My Orders</h2>

                        {ordersLoading ? (
                            <p>Loading your orders...</p>
                        ) : ordersError ? (
                            <div className="restaurant-card">
                                <p>{ordersError}</p>

                                <button onClick={() => loadOrders()}>
                                    Try Again
                                </button>
                            </div>
                        ) : orders.length === 0 ? (
                            <div className="restaurant-card">
                                <p>You haven't placed any orders yet.</p>
                            </div>
                        ) : (
                            orders.map(order => (
                                <div
                                    className="restaurant-card"
                                    key={order.id}
                                >
                                    <h3>Order #{order.id}</h3>

                                    <p>
                                        Status: <strong>{order.status}</strong>
                                    </p>

                                    <p>
                                        Delivery address: {order.delivery_address}
                                    </p>

                                    {order.created_at && (
                                        <p>
                                            Placed on: {
                                                new Date(
                                                    order.created_at
                                                ).toLocaleString()
                                            }
                                        </p>
                                    )}

                                    <h4>Items</h4>

                                    {order.items?.length ? (
                                        order.items.map((item, index) => (
                                            <p key={
                                                item.id ||
                                                item.menu_item_id ||
                                                index
                                            }>
                                                {item.name || item.item_name || "Food item"}
                                                {" × "}
                                                {item.quantity}

                                                {item.price != null && (
                                                    <>
                                                        {" — ₹"}
                                                        {Number(item.price) *
                                                            Number(item.quantity || 1)}
                                                    </>
                                                )}
                                            </p>
                                        ))
                                    ) : (
                                        <p>Item details are unavailable.</p>
                                    )}

                                    <h3>
                                        Total: ₹{
                                            order.total_amount ??
                                            order.total ??
                                            "—"
                                        }
                                    </h3>

                                    {String(order.status).toLowerCase() === "placed" && (
                                        <button
                                            onClick={() =>
                                                handleCancelOrder(order.id)
                                            }
                                        >
                                            Cancel Order
                                        </button>
                                    )}
                                </div>
                            ))
                        )}

                        <button onClick={() => setShowOrders(false)}>
                            Continue Shopping
                        </button>
                    </section>

                ) : showCart ? (

                    /* SHOPPING CART */
                    <section className="restaurants">

                        {orderResult ? (

                            <div className="restaurant-card">
                                <h2>🎉 Order Placed Successfully!</h2>

                                <p>Your order has been confirmed.</p>

                                <h3>Order ID: {orderResult.order_id}</h3>

                                <h3>Total: ₹{orderResult.total}</h3>

                                <p>Status: {orderResult.status}</p>

                                <button onClick={() => {
                                    resetCheckout();
                                    setShowCart(false);
                                }}>
                                    Continue Shopping
                                </button>
                            </div>

                        ) : (

                            <>
                                <h2>Your Shopping Cart</h2>

                                {/* BUDGET SETTINGS */}
                                <div className="restaurant-card">
                                    <h3>💰 Budget Settings</h3>

                                    <p>
                                        Set a maximum budget for your food orders.
                                    </p>

                                    <input
                                        type="number"
                                        min="0"
                                        step="1"
                                        placeholder="Enter budget in ₹ (leave blank for no limit)"
                                        value={budgetInput}
                                        onChange={event => {
                                            setBudgetInput(event.target.value);
                                            setBudgetMessage("");
                                        }}
                                        style={{
                                            width: "100%",
                                            padding: "12px",
                                            margin: "10px 0",
                                            boxSizing: "border-box"
                                        }}
                                    />

                                    <button
                                        onClick={handleSaveBudget}
                                        disabled={budgetSaving}
                                    >
                                        {budgetSaving
                                            ? "Saving..."
                                            : "Save Budget"}
                                    </button>

                                    {budgetMessage && (
                                        <p>{budgetMessage}</p>
                                    )}

                                    <p className="hint">
                                        Leave the field empty and save to remove your budget limit.
                                    </p>
                                </div>

                                {/* FOOD PREFERENCE SETTINGS */}
                                <div className="restaurant-card">
                                    <h3>🥗 Food Preferences</h3>
                                    <p>
                                        Choose your food preference. Twiggy will use it when checking items before adding them to your cart.
                                    </p>

                                    <select
                                        value={foodPreference}
                                        onChange={event => {
                                            setFoodPreference(event.target.value);
                                            setPreferenceMessage("");
                                        }}
                                        style={{
                                            width: "100%",
                                            padding: "12px",
                                            margin: "10px 0",
                                            boxSizing: "border-box"
                                        }}
                                    >
                                        <option value="any">Any</option>
                                        <option value="vegetarian">Vegetarian</option>
                                        <option value="non-vegetarian">Non-Vegetarian</option>
                                    </select>

                                    <button
                                        onClick={handleSaveFoodPreference}
                                        disabled={preferenceSaving}
                                    >
                                        {preferenceSaving
                                            ? "Saving..."
                                            : "Save Food Preference"}
                                    </button>

                                    {preferenceMessage && (
                                        <p>{preferenceMessage}</p>
                                    )}
                                </div>

                                {cart.length === 0 ? (

                                    <p>Your cart is empty.</p>

                                ) : (

                                    <>
                                        {cart.map(item => (
                                            <div
                                                className="restaurant-card"
                                                key={item.cart_item_id}
                                            >
                                                <h3>{item.name}</h3>

                                                <p>
                                                    Restaurant: {item.restaurant_name}
                                                </p>

                                                <p>Price: ₹{item.price}</p>

                                                <div>
                                                    <button
                                                        disabled={item.quantity <= 1}
                                                        onClick={() =>
                                                            updateQuantity(
                                                                item.cart_item_id,
                                                                item.quantity - 1
                                                            )
                                                        }
                                                    >
                                                        -
                                                    </button>

                                                    <span>
                                                        Quantity: {item.quantity}
                                                    </span>

                                                    <button
                                                        onClick={() =>
                                                            updateQuantity(
                                                                item.cart_item_id,
                                                                item.quantity + 1
                                                            )
                                                        }
                                                    >
                                                        +
                                                    </button>
                                                </div>

                                                <p>Subtotal: ₹{item.subtotal}</p>

                                                <button
                                                    onClick={() =>
                                                        removeFromCart(item.cart_item_id)
                                                    }
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        ))}

                                        <h2>Total: ₹{cartTotal}</h2>

                                        <div className="restaurant-card">
                                            <h2>Delivery Details</h2>

                                            <input
                                                type="text"
                                                placeholder="Enter your delivery address"
                                                value={deliveryAddress}
                                                onChange={event => {
                                                    setDeliveryAddress(event.target.value);
                                                    setOrderPreview(null);
                                                }}
                                                style={{
                                                    width: "100%",
                                                    padding: "12px",
                                                    margin: "10px 0",
                                                    boxSizing: "border-box"
                                                }}
                                            />

                                            <button
                                                onClick={handlePreviewOrder}
                                                disabled={checkoutLoading}
                                            >
                                                {checkoutLoading
                                                    ? "Please wait..."
                                                    : "Preview Order"}
                                            </button>
                                        </div>
                                    </>

                                )}

                                {orderPreview && (
                                    <div className="restaurant-card">
                                        <h2>📋 Review Your Order</h2>

                                        <p>
                                            Delivery address: {orderPreview.delivery_address}
                                        </p>

                                        {orderPreview.items?.map((item, index) => (
                                            <p key={item.menu_item_id || index}>
                                                {item.name} × {item.quantity}
                                                {" — "}₹{item.price * item.quantity}
                                            </p>
                                        ))}

                                        <h2>Total: ₹{orderPreview.total}</h2>

                                        <p>
                                            Please confirm your order to place it.
                                        </p>

                                        <button
                                            onClick={handlePlaceOrder}
                                            disabled={checkoutLoading}
                                        >
                                            {checkoutLoading
                                                ? "Placing order..."
                                                : "Confirm & Place Order"}
                                        </button>

                                        <button
                                            onClick={() => setOrderPreview(null)}
                                            disabled={checkoutLoading}
                                        >
                                            Back to Cart
                                        </button>
                                    </div>
                                )}

                            </>

                        )}

                        <button onClick={() => {
                            setShowCart(false);
                            resetCheckout();
                        }}>
                            Continue Shopping
                        </button>

                    </section>

                ) : selectedRestaurant ? (

                    /* RESTAURANT MENU */
                    <RestaurantMenu
                        restaurant={selectedRestaurant}
                        onBack={() => setSelectedRestaurant(null)}
                        onAddToCart={addToCart}
                        token={token}
                    />

                ) : (

                    /* RESTAURANT LIST */
                    <section className="restaurants">
                        <h2>Explore Restaurants</h2>

                        {loading ? (
                            <p>Loading restaurants...</p>
                        ) : (
                            <div className="restaurant-grid">
                                {restaurants.map(restaurant => (
                                    <div
                                        className="restaurant-card"
                                        key={restaurant.id}
                                    >
                                        <div className="restaurant-icon">
                                            🍽️
                                        </div>

                                        <h3>{restaurant.name}</h3>

                                        <p>{restaurant.cuisine}</p>

                                        <p>📍 {restaurant.location}</p>

                                        <p>⭐ {restaurant.rating}</p>

                                        <button
                                            onClick={() =>
                                                setSelectedRestaurant(restaurant)
                                            }
                                        >
                                            Explore Menu
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                )}

            </main>

            <footer>Made with 💚 by Twiggy Genie</footer>

        </div>
    );
}

export default App;