
import React, { useEffect, useState } from "react";

const API = "https://twiggy-genie-nm10.onrender.com/api";

function RestaurantMenu({ restaurant, onBack, onAddToCart, token }) {
    const [menu, setMenu] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        async function fetchMenu() {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `${API}/restaurants/${restaurant.id}/menu`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.message || "Unable to load menu"
                    );
                }

                setMenu(data.menu || []);
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        }

        if (restaurant?.id && token) {
            fetchMenu();
        }
    }, [restaurant?.id, token]);

    return (
        <section className="menu-section">

            <button className="back-button" onClick={onBack}>
                ← Back to Restaurants
            </button>

            <h2>{restaurant.name} - Menu</h2>

            <p>
                {restaurant.cuisine} · {restaurant.location}
            </p>

            {loading && <p>Loading menu...</p>}

            {error && (
                <div>
                    <p>{error}</p>
                    <button onClick={() => window.location.reload()}>
                        Reload Page
                    </button>
                </div>
            )}

            {!loading && !error && menu.length === 0 && (
                <p>No menu items available.</p>
            )}

            {!loading && !error && (
                <div className="restaurant-grid">

                    {menu.map(item => (
                        <div className="restaurant-card" key={item.id}>

                            <div className="restaurant-icon">
                                🍽️
                            </div>

                            <h3>{item.name}</h3>

                            <p>{item.description}</p>

                            <h3>₹{item.price}</h3>

                            <p>
                                {item.is_vegetarian
                                    ? "🟢 Vegetarian"
                                    : "🔴 Non-vegetarian"}
                            </p>

                            {item.is_jain === 1 && (
                                <p>🌱 Jain-friendly</p>
                            )}

                            {item.allergen_warning && (
                                <p>
                                    ⚠️ {item.allergen_warning}
                                </p>
                            )}

                            <button
                                disabled={!item.is_available}
                                onClick={() => onAddToCart(item)}
                            >
                                {item.is_available
                                    ? "Add to Cart"
                                    : "Unavailable"}
                            </button>

                        </div>
                    ))}

                </div>
            )}

        </section>
    );
}

export default RestaurantMenu;
