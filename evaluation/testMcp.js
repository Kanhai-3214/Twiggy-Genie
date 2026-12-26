
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");

const {
    StreamableHTTPClientTransport
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

const API_URL = "http://localhost:5000";
const MCP_URL = "http://localhost:5001/mcp";

const EMAIL = process.env.TEST_EMAIL || "test@example.com";
const PASSWORD = process.env.TEST_PASSWORD || "Test@12345";

async function testMCP() {
    let client;

    try {
        console.log("\n=== TWIGGY GENIE MCP TEST ===");

        // STEP 1: Login
        console.log("\n1. Logging in...");

        const loginResponse = await fetch(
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

        const loginData = await loginResponse.json();

        if (!loginResponse.ok || !loginData.token) {
            throw new Error(
                loginData.message || "Login failed"
            );
        }

        console.log("LOGIN: SUCCESS");

        // STEP 2: Connect to MCP
        console.log("\n2. Connecting to MCP...");

        client = new Client({
            name: "twiggy-mcp-test",
            version: "1.0.0"
        });

        const transport = new StreamableHTTPClientTransport(
            new URL(MCP_URL),
            {
                requestInit: {
                    headers: {
                        Authorization: `Bearer ${loginData.token}`
                    }
                }
            }
        );

        await client.connect(transport);

        console.log("MCP CONNECTION: SUCCESS");

        // STEP 3: Discover tools
        console.log("\n3. Discovering MCP tools...");

        const result = await client.listTools();

        console.log("\n=== AVAILABLE MCP TOOLS ===");

        result.tools.forEach((tool, index) => {
            console.log(
                `${index + 1}. ${tool.name}`
            );

            console.log(
                `   ${tool.description}`
            );
        });

        console.log("\n=== MCP TEST SUMMARY ===");

        console.log(
            `Total tools discovered: ${result.tools.length}`
        );

        console.log(
            `Expected tools: 8`
        );

        if (result.tools.length === 8) {
            console.log("RESULT: ALL 8 TOOLS DISCOVERED!");
        } else {
            console.log("RESULT: TOOL COUNT MISMATCH");
        }

    } catch (error) {
        console.error("\nMCP TEST FAILED:");
        console.error(error.message);

    } finally {
        if (client) {
            await client.close().catch(() => {});
        }
    }
}

testMCP();
