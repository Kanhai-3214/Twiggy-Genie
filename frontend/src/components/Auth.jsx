
import React, { useState } from "react";

const API = "http://localhost:5000/api";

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
            const endpoint = mode === "login" ? "login" : "signup";

            const body = mode === "login"
                ? { email, password }
                : {
                    name,
                    email,
                    password,
                    food_preference: preference
                };

            const response = await fetch(`${API}/auth/${endpoint}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body)
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || data.message || "Authentication failed");
            }

            onLogin(data.token, data.user);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="auth-card">
            <h2>{mode === "login" ? "Login to Twiggy Genie" : "Create your account"}</h2>

            <form onSubmit={handleSubmit}>
                {mode === "signup" && (
                    <>
                        <input
                            placeholder="Your name"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            required
                        />

                        <select
                            value={preference}
                            onChange={e => setPreference(e.target.value)}
                        >
                            <option value="any">Any food preference</option>
                            <option value="vegetarian">Vegetarian</option>
                            <option value="non-vegetarian">Non-vegetarian</option>
                            <option value="jain">Jain</option>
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

                {error && <p className="error-message">{error}</p>}

                <button type="submit" disabled={loading}>
                    {loading ? "Please wait..." : mode === "login" ? "Login" : "Sign Up"}
                </button>
            </form>

            <p>
                {mode === "login" ? "New here? " : "Already registered? "}
                <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                        setMode(mode === "login" ? "signup" : "login");
                        setError("");
                    }}
                >
                    {mode === "login" ? "Create account" : "Login"}
                </button>
            </p>
        </section>
    );
}

export default Auth;
