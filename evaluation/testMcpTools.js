

const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
    StreamableHTTPClientTransport
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

// ======================================
// CONFIGURATION
// ======================================

const API_URL = "https://twiggy-genie-nm10.onrender.com";
const MCP_URL = "https://twiggy-genie-nm10.onrender.com/mcp";

const EMAIL = process.env.TEST_EMAIL || "test@example.com";
const PASSWORD = process.env.TEST_PASSWORD || "Test@12345";

const RESTAURANT_ID = 2;       // Green Bowl
const MENU_ITEM_ID = 4;        // Veg Salad
const QUANTITY = 1;

const TEST_ADDRESS = "Test Address, Dhanbad, Jharkhand";
const INVALID_ORDER_ID = 999999;

const INVALID_CONFIRMATION_ID =
    "00000000-0000-4000-8000-000000000000";

const results = [];

// ======================================
// LOGIN
// ======================================

async function login() {
    console.log("\nLogging in...");

    const response = await fetch(
        `${API_URL}/api/auth/login`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: EMAIL,
                password: PASSWORD
            })
        }
    );

    const data = await response.json();

    if (!response.ok || !data.token) {
        throw new Error(
            data.message || "Login failed"
        );
    }

    console.log("LOGIN SUCCESS");

    return data.token;
}

// ======================================
// CONNECT MCP
// ======================================

async function connectMCP(token) {
    const client = new Client({
        name: "twiggy-genie-complete-test",
        version: "1.0.0"
    });

    const transport = new StreamableHTTPClientTransport(
        new URL(MCP_URL),
        {
            requestInit: {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        }
    );

    await client.connect(transport);

    console.log("MCP CONNECTION SUCCESS");

    return client;
}

// ======================================
// RESPONSE HELPERS
// ======================================

function getText(result) {
    if (!result || !Array.isArray(result.content)) {
        return "";
    }

    return result.content
        .filter(item => item.type === "text")
        .map(item => item.text)
        .join("\n");
}

function parseResponse(result) {
    const text = getText(result);

    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

function isFailure(result) {
    if (!result) return true;

    if (result.isError === true) return true;

    const data = parseResponse(result);

    return (
        typeof data === "object" &&
        data !== null &&
        data.success === false
    );
}

function assertSuccess(result, toolName) {
    if (isFailure(result)) {
        throw new Error(
            `${toolName} failed: ${getText(result)}`
        );
    }
}

function assertExpectedRejection(result, toolName) {
    if (!isFailure(result)) {
        throw new Error(
            `${toolName} unexpectedly accepted an invalid request!`
        );
    }

    console.log("Expected rejection received.");
}

function printResult(result) {
    console.log(
        JSON.stringify(result, null, 2)
    );
}

function record(id, name, status, error = null) {
    results.push({
        id,
        tool: name,
        status,
        error
    });

    console.log(
        `\nTEST ${id}/8: ${name} => ${status}`
    );

    if (error) {
        console.log("Reason:", error);
    }
}

// ======================================
// GENERIC TEST RUNNER
// ======================================

async function runTest(id, name, callback) {
    console.log("\n================================");
    console.log(`TEST ${id}/8: ${name}`);
    console.log("================================");

    try {
        const result = await callback();

        record(id, name, "PASS");

        return result;

    } catch (error) {
        record(id, name, "FAIL", error.message);

        return null;
    }
}

// ======================================
// TOOL 1: SEARCH RESTAURANTS
// ======================================

async function testSearchRestaurants(client) {
    const result = await client.callTool({
        name: "search_restaurants",
        arguments: {
            query: "Dhanbad"
        }
    });

    assertSuccess(result, "search_restaurants");

    printResult(parseResponse(result));

    return result;
}

// ======================================
// TOOL 2: GET MENU
// ======================================

async function testGetMenu(client) {
    const result = await client.callTool({
        name: "get_menu",
        arguments: {
            restaurant_id: RESTAURANT_ID
        }
    });

    assertSuccess(result, "get_menu");

    printResult(parseResponse(result));

    return result;
}

// ======================================
// TOOL 3: ADD TO CART
// ======================================

async function testAddToCart(client) {
    const result = await client.callTool({
        name: "add_to_cart",
        arguments: {
            menu_item_id: MENU_ITEM_ID,
            quantity: QUANTITY
        }
    });

    assertSuccess(result, "add_to_cart");

    printResult(parseResponse(result));

    return result;
}

// ======================================
// TOOL 4: VIEW CART
// ======================================

async function testViewCart(client) {
    const result = await client.callTool({
        name: "view_cart",
        arguments: {}
    });

    assertSuccess(result, "view_cart");

    printResult(parseResponse(result));

    return result;
}

// ======================================
// TOOL 5: PREVIEW ORDER
// ======================================

async function testPreviewOrder(client) {
    const result = await client.callTool({
        name: "preview_order",
        arguments: {
            delivery_address: TEST_ADDRESS
        }
    });

    assertSuccess(result, "preview_order");

    const data = parseResponse(result);

    console.log("\nORDER PREVIEW:");
    printResult(data);

    return result;
}

// ======================================
// TOOL 6: PLACE ORDER SAFETY
// ======================================

async function testPlaceOrder(client) {
    console.log(
        "Testing with an invalid confirmation ID."
    );

    console.log(
        "No real order will be placed."
    );

    const result = await client.callTool({
        name: "place_order",
        arguments: {
            confirmation_id: INVALID_CONFIRMATION_ID
        }
    });

    assertExpectedRejection(
        result,
        "place_order"
    );

    printResult(parseResponse(result));

    return result;
}

// ======================================
// TOOL 7: TRACK ORDER
// ======================================

async function testTrackOrder(client) {
    console.log(
        "Testing nonexistent order:",
        INVALID_ORDER_ID
    );

    const result = await client.callTool({
        name: "track_order",
        arguments: {
            order_id: INVALID_ORDER_ID
        }
    });

    assertExpectedRejection(
        result,
        "track_order"
    );

    printResult(parseResponse(result));

    return result;
}

// ======================================
// TOOL 8: CANCEL ORDER SAFETY
// ======================================

async function testCancelOrder(client) {
    console.log(
        "Testing cancellation of nonexistent order:",
        INVALID_ORDER_ID
    );

    console.log(
        "No real order will be cancelled."
    );

    const result = await client.callTool({
        name: "cancel_order",
        arguments: {
            order_id: INVALID_ORDER_ID
        }
    });

    assertExpectedRejection(
        result,
        "cancel_order"
    );

    printResult(parseResponse(result));

    return result;
}

// ======================================
// FINAL SUMMARY
// ======================================

function showSummary() {
    const passed = results.filter(
        item => item.status === "PASS"
    ).length;

    const failed = results.filter(
        item => item.status === "FAIL"
    ).length;

    console.log("\n");
    console.log("====================================");
    console.log(" TWIGGY GENIE MCP FINAL REPORT");
    console.log("====================================");

    console.log("Total tests :", results.length);
    console.log("Passed      :", passed);
    console.log("Failed      :", failed);

    console.log(
        "Pass rate   :",
        results.length
            ? `${(passed / results.length * 100).toFixed(2)}%`
            : "0%"
    );

    console.log("\nDETAILED RESULTS:");

    results.forEach(item => {
        console.log(
            `${item.id}. ${item.tool}: ${item.status}`
        );

        if (item.error) {
            console.log("   Error:", item.error);
        }
    });

    console.log("====================================");

    if (passed === 8) {
        console.log(
            "\nALL 8 MCP TOOL TESTS PASSED!"
        );
    } else {
        console.log(
            "\nSome tests need investigation."
        );
    }

    console.log("====================================");
}

// ======================================
// MAIN FUNCTION
// ======================================

async function runAllTests() {
    let client;

    try {
        console.log("\n");
        console.log("************************************");
        console.log(" TWIGGY GENIE - COMPLETE MCP TEST");
        console.log("************************************");

        // Login
        const token = await login();

        // Connect
        client = await connectMCP(token);

        // Discover tools
        const toolList = await client.listTools();

        console.log(
            "\nAvailable tools:",
            toolList.tools.length
        );

        const expectedTools = [
            "search_restaurants",
            "get_menu",
            "add_to_cart",
            "view_cart",
            "preview_order",
            "place_order",
            "track_order",
            "cancel_order"
        ];

        const availableNames = toolList.tools.map(
            tool => tool.name
        );

        for (const name of expectedTools) {
            if (!availableNames.includes(name)) {
                throw new Error(
                    `Missing MCP tool: ${name}`
                );
            }
        }

        console.log("All 8 expected tools discovered!");

        // Run all tests in sequence.
        await runTest(
            1,
            "search_restaurants",
            () => testSearchRestaurants(client)
        );

        await runTest(
            2,
            "get_menu",
            () => testGetMenu(client)
        );

        await runTest(
            3,
            "add_to_cart",
            () => testAddToCart(client)
        );

        await runTest(
            4,
            "view_cart",
            () => testViewCart(client)
        );

        await runTest(
            5,
            "preview_order",
            () => testPreviewOrder(client)
        );

        await runTest(
            6,
            "place_order",
            () => testPlaceOrder(client)
        );

        await runTest(
            7,
            "track_order",
            () => testTrackOrder(client)
        );

        await runTest(
            8,
            "cancel_order",
            () => testCancelOrder(client)
        );

    } catch (error) {
        console.error(
            "\nMAIN TEST ERROR:",
            error.message
        );

    } finally {
        if (client) {
            try {
                await client.close();

                console.log(
                    "\nMCP connection closed."
                );

            } catch (error) {
                console.error(
                    "Cleanup error:",
                    error.message
                );
            }
        }

        showSummary();
    }
}

// ======================================
// START
// ======================================

runAllTests();

