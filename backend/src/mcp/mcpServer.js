
const express = require("express");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StreamableHTTPServerTransport } = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { z } = require("zod");

const app = express();
app.use(express.json());

const API_URL = "http://localhost:5000";

// Create an MCP server with all 8 food-ordering tools
function createMcpServer(token) {
    const server = new McpServer({
        name: "twiggy-genie",
        version: "1.0.0"
    });

    // Connect MCP tools to the existing Twiggy Commerce API
    async function apiRequest(path, method = "GET", body = null) {
        const options = {
            method,
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            }
        };

        if (body) {
            options.body = JSON.stringify(body);
        }

        const response = await fetch(`${API_URL}${path}`, options);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.message || data.error || "API request failed"
            );
        }

        return data;
    }

    function success(data) {
        return {
            content: [{
                type: "text",
                text: JSON.stringify(data, null, 2)
            }]
        };
    }

    function failure(error) {
        return {
            isError: true,
            content: [{
                type: "text",
                text: error.message || "Something went wrong"
            }]
        };
    }

    // TOOL 1: SEARCH RESTAURANTS
    server.registerTool(
        "search_restaurants",
        {
            description: "Search available restaurants by name, cuisine or location.",
            inputSchema: {
                query: z.string().optional()
            }
        },
        async ({ query }) => {
            try {
                const data = await apiRequest("/api/restaurants");
                let restaurants = data.restaurants || [];

                if (query) {
                    const search = query.toLowerCase();

                    restaurants = restaurants.filter(r =>
                        `${r.name} ${r.cuisine} ${r.location}`
                            .toLowerCase()
                            .includes(search)
                    );
                }

                return success(restaurants);
            } catch (error) {
                return failure(error);
            }
        }
    );

    // TOOL 2: GET MENU
    server.registerTool(
        "get_menu",
        {
            description: "Get the available menu for a restaurant.",
            inputSchema: {
                restaurant_id: z.number().int().positive()
            }
        },
        async ({ restaurant_id }) => {
            try {
                const data = await apiRequest(
                    `/api/restaurants/${restaurant_id}/menu`
                );

                return success(data);
            } catch (error) {
                return failure(error);
            }
        }
    );

    // TOOL 3: ADD TO CART
    server.registerTool(
        "add_to_cart",
        {
            description: "Add a menu item to the authenticated user's food cart.",
            inputSchema: {
                menu_item_id: z.number().int().positive(),
                quantity: z.number().int().positive().default(1)
            }
        },
        async ({ menu_item_id, quantity }) => {
            try {
                const data = await apiRequest(
                    "/api/cart/items",
                    "POST",
                    { menu_item_id, quantity }
                );

                return success(data);
            } catch (error) {
                return failure(error);
            }
        }
    );

    // TOOL 4: VIEW CART
    server.registerTool(
        "view_cart",
        {
            description: "View the authenticated user's current food cart."
        },
        async () => {
            try {
                const data = await apiRequest("/api/cart");
                return success(data);
            } catch (error) {
                return failure(error);
            }
        }
    );

    // TOOL 5: PREVIEW ORDER
    server.registerTool(
        "preview_order",
        {
            description: "Preview the cart and calculate the total before ordering. Requires a delivery address.",
            inputSchema: {
                delivery_address: z.string().min(5)
            }
        },
        async ({ delivery_address }) => {
            try {
                const data = await apiRequest(
                    "/api/orders/preview",
                    "POST",
                    { delivery_address }
                );

                return success(data);
            } catch (error) {
                return failure(error);
            }
        }
    );

    // TOOL 6: PLACE ORDER
    server.registerTool(
        "place_order",
        {
            description: "Place an order using the valid confirmation ID returned by preview_order. Never call without explicit user confirmation.",
            inputSchema: {
                confirmation_id: z.string().uuid()
            }
        },
        async ({ confirmation_id }) => {
            try {
                const data = await apiRequest(
                    "/api/orders",
                    "POST",
                    { confirmation_id }
                );

                return success(data);
            } catch (error) {
                return failure(error);
            }
        }
    );

    // TOOL 7: TRACK ORDER
    server.registerTool(
        "track_order",
        {
            description: "Track an order belonging to the authenticated user.",
            inputSchema: {
                order_id: z.number().int().positive()
            }
        },
        async ({ order_id }) => {
            try {
                const data = await apiRequest(
                    `/api/orders/${order_id}`
                );

                return success(data);
            } catch (error) {
                return failure(error);
            }
        }
    );

    // TOOL 8: CANCEL ORDER
    server.registerTool(
        "cancel_order",
        {
            description: "Cancel an eligible order belonging to the authenticated user.",
            inputSchema: {
                order_id: z.number().int().positive()
            }
        },
        async ({ order_id }) => {
            try {
                const data = await apiRequest(
                    `/api/orders/${order_id}/cancel`,
                    "POST"
                );

                return success(data);
            } catch (error) {
                return failure(error);
            }
        }
    );

    return server;
}

// Streamable HTTP MCP endpoint
app.all("/mcp", async (req, res) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "Authentication token required"
        });
    }

    const token = authHeader.slice(7);

    try {
        const server = createMcpServer(token);

        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined
        });

        await server.connect(transport);

        await transport.handleRequest(req, res, req.body);

    } catch (error) {
        console.error("MCP server error:", error);

        if (!res.headersSent) {
            res.status(500).json({
                error: "MCP request failed"
            });
        }
    }
});

const PORT = 5001;

app.listen(PORT, () => {
    console.log(`Twiggy Genie MCP server running on port ${PORT}`);
    console.log(`MCP endpoint: http://localhost:${PORT}/mcp`);
});
