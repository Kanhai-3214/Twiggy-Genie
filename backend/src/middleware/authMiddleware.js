
const crypto = require("crypto");

const SECRET = process.env.JWT_SECRET || "twiggy-genie-development-secret";

function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Authentication token required"
        });
    }

    try {
        const token = authHeader.split(" ")[1];
        const parts = token.split(".");

        if (parts.length !== 3) {
            throw new Error("Invalid token");
        }

        const [header, payload, signature] = parts;

        const expectedSignature = crypto
            .createHmac("sha256", SECRET)
            .update(`${header}.${payload}`)
            .digest();

        const actualSignature = Buffer.from(signature, "base64url");

        if (
            actualSignature.length !== expectedSignature.length ||
            !crypto.timingSafeEqual(actualSignature, expectedSignature)
        ) {
            throw new Error("Invalid signature");
        }

        const user = JSON.parse(
            Buffer.from(payload, "base64url").toString("utf8")
        );

        if (
            !Number.isInteger(user.id) ||
            !user.exp ||
            user.exp <= Math.floor(Date.now() / 1000)
        ) {
            throw new Error("Expired or invalid token");
        }

        req.user = user;
        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }
}

module.exports = authenticateToken;
