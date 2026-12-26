
const express = require("express");
const { GoogleGenAI } = require("@google/genai");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
    StreamableHTTPClientTransport
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();
router.use(authenticateToken);

// ======================================
// CONFIGURATION
// ======================================

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const MCP_URL = process.env.MCP_URL || "http://localhost:5001/mcp";

const conversations = new Map();
const pendingActions = new Map();

const MAX_HISTORY_MESSAGES = 20;
const MAX_TOOL_ITERATIONS = 5;
const ACTION_EXPIRY = 10 * 60 * 1000;

// ======================================
// GEMINI RETRY HANDLER
// ======================================

async function generateWithRetry(options, maxRetries = 2) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await ai.models.generateContent(options);
        } catch (error) {
            const status = Number(
                error.status ||
                error.statusCode ||
                error.response?.status ||
                error.code
            );

            const message = String(error.message || "");

            const isTemporary =
                status === 503 ||
                message.includes("UNAVAILABLE") ||
                message.toLowerCase().includes("high demand");

            if (!isTemporary || attempt === maxRetries) {
                throw error;
            }

            const waitTime = 1500 * Math.pow(2, attempt);

            console.warn(
                `Gemini temporarily unavailable. Retry ${attempt + 1}/${maxRetries} in ${waitTime}ms.`
            );

            await new Promise(resolve =>
                setTimeout(resolve, waitTime)
            );
        }
    }

    throw new Error("Gemini request could not be completed.");
}

// ======================================
// SYSTEM INSTRUCTIONS
// ======================================

const SYSTEM_INSTRUCTION = `
You are Twiggy Genie, a friendly AI food ordering assistant.

GENERAL RULES:
1. Use MCP tools for real restaurant, menu, cart and order information.
2. Never invent restaurant names, menu items, prices or order statuses.
3. Respect vegetarian, non-vegetarian and Jain preferences.
4. Respect budget and allergen restrictions.
5. Never claim an item is allergen-safe if its information is unverified.
6. Remember the current conversation and understand follow-up messages.
7. Be friendly, concise and helpful.
8. Respond naturally in Hinglish when the user speaks Hinglish.
9. If the cart is empty, explain that honestly.
10. When the user asks to view their cart, use view_cart.

ORDER SAFETY:
1. Always call preview_order before placing an order.
2. Show actual items, quantities, delivery address and total.
3. Ask for explicit confirmation after showing the preview.
4. Never call place_order yourself. The server handles confirmation.
5. Never claim an order was placed unless the server confirms success.
6. For cancellation, identify the order and ask for explicit confirmation.
7. Never claim an order was cancelled unless the server confirms success.
8. A question or expression of interest is not confirmation.
9. Explain tool errors honestly.
10. Never invent a confirmation ID.
`;

// ======================================
// CONFIRMATION HELPERS
// ======================================

function normalizeMessage(message) {
    return message
        .toLowerCase()
        .trim()
        .replace(/[.!?,;:]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function isNegativeConfirmation(message) {
    const text = normalizeMessage(message);

    return [
        "no",
        "no thanks",
        "no please",
        "nope",
        "nah",
        "don't",
        "do not",
        "stop",
        "not now",
        "nahi",
        "nahin",
        "mat karo",
        "cancel that request",
        "don't place it",
        "don't cancel"
    ].includes(text);
}

function isPositiveConfirmation(message, actionType) {
    const text = normalizeMessage(message);

    const shortConfirmations = [
        "yes",
        "yes please",
        "yeah",
        "yep",
        "sure",
        "confirm",
        "confirmed",
        "proceed",
        "go ahead",
        "do it",
        "haan",
        "ha",
        "bilkul",
        "kar do",
        "okay",
        "ok"
    ];

    if (shortConfirmations.includes(text)) {
        return true;
    }

    if (actionType === "place_order") {
        return /^(yes|yeah|yep|sure|okay|ok|haan|ha|bilkul)\b.*\b(confirm|confirmed|place|proceed|order|go ahead|do it|kar do)\b/.test(text)
            || /^(confirm|confirmed|proceed|go ahead|place|do it)\b.*\b(order|it|my order)\b/.test(text)
            || /^(haan|ha)\b.*\b(order|place|kar do)\b/.test(text);
    }

    if (actionType === "cancel_order") {
        return /^(yes|yeah|yep|sure|okay|ok|haan|ha|bilkul)\b.*\b(confirm|cancel|cancelled|proceed|go ahead|do it|kar do)\b/.test(text)
            || /^(confirm|confirmed|proceed|go ahead|cancel|cancel it|cancel this order)\b/.test(text)
            || /^(haan|ha)\b.*\b(cancel|kar do)\b/.test(text);
    }

    return false;
}

// ======================================
// MCP RESULT HELPERS
// ======================================

function findValue(object, property) {
    if (!object) return null;

    if (typeof object === "string") {
        try {
            return findValue(JSON.parse(object), property);
        } catch {
            return null;
        }
    }

    if (Array.isArray(object)) {
        for (const item of object) {
            const found = findValue(item, property);

            if (found !== null && found !== undefined) {
                return found;
            }
        }

        return null;
    }

    if (typeof object === "object") {
        if (object[property] !== undefined) {
            return object[property];
        }

        for (const value of Object.values(object)) {
            const found = findValue(value, property);

            if (found !== null && found !== undefined) {
                return found;
            }
        }
    }

    return null;
}

function isToolError(result) {
    if (!result || result.isError === true) {
        return true;
    }

    if (findValue(result, "success") === false) {
        return true;
    }

    if (findValue(result, "error") !== null) {
        return true;
    }

    return false;
}

function formatToolResult(result) {
    if (result?.content && Array.isArray(result.content)) {
        return result.content
            .filter(item => item.type === "text")
            .map(item => item.text)
            .join("\n");
    }

    return JSON.stringify(result);
}

// ======================================
// MCP CONNECTION
// ======================================

async function connectMCP(authorization) {
    const client = new Client({
        name: "twiggy-genie-agent",
        version: "1.0.0"
    });

    const transport = new StreamableHTTPClientTransport(
        new URL(MCP_URL),
        {
            requestInit: {
                headers: {
                    Authorization: authorization
                }
            }
        }
    );

    await client.connect(transport);

    return client;
}

// ======================================
// CONVERSATION MEMORY
// ======================================

function saveConversation(userId, contents) {
    const cleanContents = contents
        .filter(item => {
            if (!item || !Array.isArray(item.parts)) {
                return false;
            }

            if (item.role !== "user" && item.role !== "model") {
                return false;
            }

            return item.parts.length > 0 &&
                item.parts.every(part =>
                    typeof part.text === "string"
                );
        })
        .slice(-MAX_HISTORY_MESSAGES);

    conversations.set(userId, cleanContents);
}

function saveTextTurn(userId, userMessage, assistantMessage) {
    const contents = conversations.get(userId) || [];

    contents.push({
        role: "user",
        parts: [{ text: userMessage }]
    });

    contents.push({
        role: "model",
        parts: [{ text: assistantMessage }]
    });

    saveConversation(userId, contents);
}

// ======================================
// EXPIRE PENDING ACTIONS
// ======================================

function cleanExpiredActions() {
    for (const [userId, action] of pendingActions.entries()) {
        if (Date.now() - action.createdAt > ACTION_EXPIRY) {
            pendingActions.delete(userId);
        }
    }
}

// ======================================
// CHAT API
// ======================================

router.post("/chat", async (req, res) => {
    let client;

    try {
        const { message } = req.body;

        if (
            !message ||
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter a message."
            });
        }

        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({
                success: false,
                message: "Gemini API key is not configured."
            });
        }

        const userId = String(req.user.id);
        const userMessage = message.trim();

        cleanExpiredActions();

        // ======================================
        // CONNECT TO MCP
        // ======================================

        client = await connectMCP(req.headers.authorization);

        // ======================================
        // HANDLE PENDING CONFIRMATION
        // ======================================

        const pending = pendingActions.get(userId);

        if (pending) {
            if (isNegativeConfirmation(userMessage)) {
                pendingActions.delete(userId);

                const reply = pending.type === "place_order"
                    ? "No problem! Your order has not been placed."
                    : "No problem! Your order has not been cancelled.";

                saveTextTurn(userId, userMessage, reply);

                return res.json({
                    success: true,
                    reply
                });
            }

            if (isPositiveConfirmation(userMessage, pending.type)) {
                try {
                    let result;

                    if (pending.type === "place_order") {
                        result = await client.callTool({
                            name: "place_order",
                            arguments: {
                                confirmation_id: pending.confirmationId
                            }
                        });
                    } else {
                        result = await client.callTool({
                            name: "cancel_order",
                            arguments: {
                                order_id: pending.orderId
                            }
                        });
                    }

                    pendingActions.delete(userId);

                    if (isToolError(result)) {
                        const reply =
                            "Sorry, the action could not be completed. " +
                            formatToolResult(result);

                        saveTextTurn(userId, userMessage, reply);

                        return res.json({
                            success: true,
                            reply
                        });
                    }

                    const reply = pending.type === "place_order"
                        ? "Your order has been placed successfully! Here are the order details:\n"
                        : "Your order has been cancelled successfully! Here are the details:\n";

                    const finalReply = reply + formatToolResult(result);

                    saveTextTurn(userId, userMessage, finalReply);

                    return res.json({
                        success: true,
                        reply: finalReply
                    });

                } catch (error) {
                    pendingActions.delete(userId);

                    const reply = "Sorry, the action failed: " + error.message;

                    saveTextTurn(userId, userMessage, reply);

                    return res.json({
                        success: true,
                        reply
                    });
                }
            }

            // Unrelated message cancels old pending approval.
            pendingActions.delete(userId);
        }

        // ======================================
        // LOAD CONVERSATION HISTORY
        // ======================================

        const savedHistory = conversations.get(userId) || [];

        const contents = [
            ...savedHistory,
            {
                role: "user",
                parts: [{ text: userMessage }]
            }
        ];

        // ======================================
        // LOAD MCP TOOLS
        // ======================================

        const toolList = await client.listTools();

        const functionDeclarations = toolList.tools.map(tool => ({
            name: tool.name,
            description: tool.description || tool.name,
            parameters: tool.inputSchema
        }));

        const generationConfig = {
            systemInstruction: SYSTEM_INSTRUCTION,
            tools: [{
                functionDeclarations
            }]
        };

        // ======================================
        // FIRST GEMINI REQUEST
        // ======================================

        let response = await generateWithRetry({
            model: MODEL,
            contents,
            config: generationConfig
        });

        let iterations = 0;

        // ======================================
        // PROCESS MCP FUNCTION CALLS
        // ======================================

        while (iterations < MAX_TOOL_ITERATIONS) {
            const calls = response.functionCalls || [];

            if (calls.length === 0) {
                break;
            }

            const functionResponses = [];

            for (const call of calls) {
                let result;

                try {
                    // PLACE ORDER REQUIRES EXPLICIT CONFIRMATION.
                    if (call.name === "place_order") {
                        result = {
                            success: false,
                            confirmation_required: true,
                            message: "A valid preview and explicit confirmation are required. Do not call place_order again."
                        };
                    }

                    // VERIFY ORDER BEFORE CANCELLATION.
                    else if (call.name === "cancel_order") {
                        const orderId = call.args?.order_id;

                        if (!orderId) {
                            result = {
                                success: false,
                                message: "An order ID is required."
                            };
                        } else {
                            const orderDetails = await client.callTool({
                                name: "track_order",
                                arguments: {
                                    order_id: orderId
                                }
                            });

                            if (isToolError(orderDetails)) {
                                result = {
                                    success: false,
                                    message: "Could not verify this order. Cancellation was not requested.",
                                    details: orderDetails
                                };
                            } else {
                                pendingActions.set(userId, {
                                    type: "cancel_order",
                                    orderId,
                                    createdAt: Date.now()
                                });

                                result = {
                                    success: true,
                                    confirmation_required: true,
                                    order_details: orderDetails,
                                    message: `Ask the user to explicitly confirm cancellation of order ${orderId}. Do not cancel it yet.`
                                };
                            }
                        }
                    }

                    // NORMAL MCP TOOLS
                    else {
                        result = await client.callTool({
                            name: call.name,
                            arguments: call.args || {}
                        });

                        // SAVE ORDER PREVIEW CONFIRMATION.
                        if (call.name === "preview_order") {
                            const confirmationId = findValue(
                                result,
                                "confirmation_id"
                            );

                            if (
                                confirmationId &&
                                !isToolError(result)
                            ) {
                                pendingActions.set(userId, {
                                    type: "place_order",
                                    confirmationId,
                                    createdAt: Date.now()
                                });
                            }
                        }
                    }

                } catch (error) {
                    result = {
                        success: false,
                        error: error.message
                    };
                }

                functionResponses.push({
                    functionResponse: {
                        name: call.name,
                        response: {
                            result
                        }
                    }
                });
            }

            // Preserve Gemini's original function-call turn.
            if (response.candidates?.[0]?.content) {
                contents.push(response.candidates[0].content);
            } else {
                throw new Error(
                    "Gemini returned a function call without its conversation turn."
                );
            }

            contents.push({
                role: "user",
                parts: functionResponses
            });

            // INTERPRET MCP RESULTS USING GEMINI.
            response = await generateWithRetry({
                model: MODEL,
                contents,
                config: generationConfig
            });

            iterations++;
        }

        // ======================================
        // FINAL RESPONSE
        // ======================================

        const reply = response.text ||
            "I couldn't generate a response. Please try again.";

        saveTextTurn(userId, userMessage, reply);

        return res.json({
            success: true,
            reply
        });

    } catch (error) {
        console.error("Twiggy Gemini error:", error);

        const isQuotaError =
            error.status === 429 ||
            error.message?.includes("RESOURCE_EXHAUSTED");

        if (isQuotaError) {
            return res.status(429).json({
                success: false,
                message: "Twiggy is temporarily busy because the Gemini request limit has been reached. Please wait a little and try again."
            });
        }

        const errorStatus = Number(
            error.status ||
            error.statusCode ||
            error.response?.status ||
            error.code
        );

        if (
            errorStatus === 503 ||
            error.message?.includes("UNAVAILABLE") ||
            error.message?.toLowerCase().includes("high demand")
        ) {
            return res.status(503).json({
                success: false,
                message: "Twiggy Genie AI is temporarily busy. Please try again in a few seconds."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Twiggy Genie could not process your request.",
            error: error.message
        });

    } finally {
        if (client) {
            try {
                await client.close();
            } catch (error) {
                console.error(
                    "MCP client closing error:",
                    error.message
                );
            }
        }
    }
});

module.exports = router;
