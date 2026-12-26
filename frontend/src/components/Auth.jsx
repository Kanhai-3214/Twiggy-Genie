
import React, { useState } from "react";

// Use the same deployed backend as app.jsx
const API = "https://twiggy-genie-nm10.onrender.com/api";

function Auth({ onLogin }) {
    const [mode, setMode] = useState("login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [preference, setPreference] = useState("any");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const endpoint =
                mode === "login" ? "login" : "signup";

            const body =
                mode === "login"
                    ? {
                        email: email.trim(),
                        password
                    }
                    : {
                        name: name.trim(),
                        email: email.trim(),
                        password,
                        food_preference: preference
                    };

            const response = await fetch(
                `${API}/auth/${endpoint}`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(body)
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Authentication failed"
                );
            }

            if (!data.token || !data.user) {
                throw new Error(
                    "Login response is missing token or user information."
                );
            }

            // Pass authenticated user and token to App.jsx
            onLogin(data.token, data.user);

        } catch (err) {
            console.error("Authentication error:", err);
            setError(err.message || "Something went wrong.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="auth-card">

            <h2>
                {mode === "login"
                    ? "Login to Twiggy Genie"
                    : "Create your account"}
            </h2>

            <form onSubmit={handleSubmit}>

                {mode === "signup" && (
                    <>
                        <input
                            type="text"
                            placeholder="Your name"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            required
                        />

                        <select
                            value={preference}
                            onChange={e =>
                                setPreference(e.target.value)
                            }
                        >
                            <option value="any">
                                Any food preference
                            </option>

                            <option value="vegetarian">
                                Vegetarian
                            </option>

                            <option value="non-vegetarian">
                                Non-vegetarian
                            </option>

                            <option value="jain">
                                Jain
                            </option>
                        </select>
                    </>
                )}

                <input
                    type="email"
                    placeholder="Email address"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                />

                <input
                    type="password"
                    placeholder="Password (minimum 8 characters)"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    minLength={8}
                    required
                />

                {error && (
                    <p className="error-message">
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={loading}
                >
                    {loading
                        ? "Please wait..."
                        : mode === "login"
                            ? "Login"
                            : "Sign Up"}
                </button>

            </form>

            <p>
                {mode === "login"
                    ? "New here? "
                    : "Already registered? "}

                <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                        setMode(
                            mode === "login"
                                ? "signup"
                                : "login"
                        );

                        setError("");
                    }}
                >
                    {mode === "login"
                        ? "Create account"
                        : "Login"}
                </button>
            </p>

        </section>
    );
}

export default Auth;
