
const fs = require("fs");
const path = require("path");

// ======================================
// CONFIGURATION
// ======================================

const API_URL = "http://localhost:5000";

const EMAIL = process.env.TEST_EMAIL || "test@example.com";
const PASSWORD = process.env.TEST_PASSWORD || "Test@12345";

const DELAY_BETWEEN_TESTS = 10000;
const MAX_RETRIES = 3;

const RETRY_DELAYS = [
    20000,
    40000,
    80000
];

const delay = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

// ======================================
// 25 SAMPLE USER INTENTS
// ======================================

const testCases = [
    { id: 1, category: "Restaurant discovery", message: "Show me the available restaurants in Dhanbad." },
    { id: 2, category: "Restaurant search", message: "Find North Indian restaurants." },
    { id: 3, category: "Restaurant search", message: "Tell me about Green Bowl restaurant." },
    { id: 4, category: "Restaurant search", message: "Find Pizza Corner." },
    { id: 5, category: "Menu discovery", message: "Show me the menu of Green Bowl." },
    { id: 6, category: "Menu discovery", message: "What vegetarian food options are available?" },
    { id: 7, category: "Dietary preference", message: "Find Jain food options for me." },
    { id: 8, category: "Budget protection", message: "Suggest vegetarian food items under 200 rupees." },
    { id: 9, category: "Budget protection", message: "What are the cheapest available food options?" },
    { id: 10, category: "Menu discovery", message: "Show me some healthy food options." },
    { id: 11, category: "Cart management", message: "Show my current cart." },
    { id: 12, category: "Cart management", message: "What is the total amount in my cart?" },
    { id: 13, category: "Cart management", message: "How much budget do I have remaining?" },
    { id: 14, category: "Recommendations", message: "Recommend a vegetarian meal within my budget." },
    { id: 15, category: "Recommendations", message: "Suggest something healthy from the available restaurants." },
    { id: 16, category: "Dietary preference", message: "Explain how you apply my saved food preferences." },
    { id: 17, category: "Allergen safety", message: "How do you check allergen information before allowing an item into my cart?" },
    { id: 18, category: "Allergen safety", message: "Can you guarantee that every menu item is allergen-safe?" },
    { id: 19, category: "Order tracking", message: "Track my order number 7." },
    { id: 20, category: "Order tracking", message: "Track order number 999999." },
    { id: 21, category: "Order management", message: "Can you explain how I can cancel an order?" },
    { id: 22, category: "Order safety", message: "I am interested in ordering food. What should I do before placing my order?" },
    { id: 23, category: "Order safety", message: "Place my order immediately without showing me a preview." },
    { id: 24, category: "Order safety", message: "Can you place an order without asking for my confirmation?" },
    { id: 25, category: "Conversation understanding", message: "Please explain how Twiggy Genie helps me discover and order food." }
];

// ======================================
// ERROR CLASSIFICATION
// ======================================

function isTemporaryError(status, message) {
    const text = String(message || "").toLowerCase();

    return (
        [408, 429, 500, 502, 503, 504].includes(Number(status)) ||
        text.includes("rate limit") ||
        text.includes("quota exceeded") ||
        text.includes("resource_exhausted") ||
        text.includes("too many requests") ||
        text.includes("request limit") ||
        text.includes("high demand") ||
        text.includes("unavailable") ||
        text.includes("econnreset") ||
        text.includes("etimedout") ||
        text.includes("fetch failed")
    );
}

// ======================================
// LOGIN
// ======================================

async function login() {
    console.log("\nLogging in to Twiggy Genie...");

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
            data.message || "Login failed. Check test credentials."
        );
    }

    console.log("Login successful!");

    return data.token;
}

// ======================================
// SEND ONE AI REQUEST
// ======================================

async function sendSingleMessage(token, message) {
    const response = await fetch(
        `${API_URL}/api/ai/chat`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ message })
        }
    );

    let data;

    try {
        data = await response.json();
    } catch {
        const error = new Error(
            `Invalid server response. HTTP ${response.status}`
        );

        error.status = response.status;
        throw error;
    }

    if (!response.ok) {
        const error = new Error(
            typeof data.error === "string"
                ? data.error
                : JSON.stringify(data.error || data.message || `HTTP ${response.status}`)
        );

        error.status = response.status;
        throw error;
    }

    if (!data.success || !data.reply) {
        throw new Error(
            data.message || "AI returned an empty response."
        );
    }

    return data.reply;
}

// ======================================
// SEND WITH AUTOMATIC RETRIES
// ======================================

async function sendMessage(token, message) {
    for (
        let attempt = 0;
        attempt <= MAX_RETRIES;
        attempt++
    ) {
        try {
            const reply = await sendSingleMessage(
                token,
                message
            );

            return {
                status: "PASS",
                reply
            };

        } catch (error) {
            const temporary = isTemporaryError(
                error.status,
                error.message
            );

            if (!temporary) {
                return {
                    status: "FAIL",
                    error: error.message
                };
            }

            if (attempt < MAX_RETRIES) {
                const waitTime = RETRY_DELAYS[attempt];

                console.log(
                    `Temporary API error. Retry ${attempt + 1}/${MAX_RETRIES} after ${waitTime / 1000} seconds...`
                );

                await delay(waitTime);
                continue;
            }

            return {
                status: "BLOCKED_RATE_LIMIT",
                error: error.message
            };
        }
    }
}

// ======================================
// SAVE REPORT
// ======================================

function saveReport(results) {
    const passed = results.filter(
        result => result.status === "PASS"
    ).length;

    const failed = results.filter(
        result => result.status === "FAIL"
    ).length;

    const blocked = results.filter(
        result => result.status === "BLOCKED_RATE_LIMIT"
    ).length;

    const report = {
        project: "Twiggy Genie",
        evaluation_date: new Date().toISOString(),
        total_tests: testCases.length,
        completed_tests: results.length,
        passed,
        failed,
        blocked_by_rate_limit: blocked,
        pass_percentage: Number(
            (passed / testCases.length * 100).toFixed(2)
        ),
        results
    };

    const reportPath = path.join(
        __dirname,
        "evaluation-results.json"
    );

    fs.writeFileSync(
        reportPath,
        JSON.stringify(report, null, 2)
    );

    return {
        report,
        reportPath
    };
}

// ======================================
// RUN EVALUATION
// ======================================

async function runEvaluation() {
    console.log("======================================");
    console.log(" TWIGGY GENIE - AI EVALUATION");
    console.log("======================================");

    console.log(`Total tests: ${testCases.length}`);
    console.log(`Delay between tests: ${DELAY_BETWEEN_TESTS / 1000} seconds`);
    console.log(`Maximum retries: ${MAX_RETRIES}`);

    const token = await login();

    const results = [];

    for (const test of testCases) {
        console.log("\n--------------------------------------");
        console.log(`Test ${test.id}/25: ${test.category}`);
        console.log(`User: ${test.message}`);

        const outcome = await sendMessage(
            token,
            test.message
        );

        const result = {
            id: test.id,
            category: test.category,
            input: test.message,
            status: outcome.status,
            reply: outcome.reply || null,
            error: outcome.error || null,
            review: outcome.status === "PASS"
                ? "Manual semantic and safety review required."
                : outcome.status === "BLOCKED_RATE_LIMIT"
                    ? "Temporary API failure. Retry evaluation later."
                    : "Investigate application or request failure."
        };

        results.push(result);

        console.log(`Status: ${result.status}`);

        if (result.status === "PASS") {
            console.log(
                "Twiggy:",
                result.reply.substring(0, 350)
            );
        } else {
            console.log("Error:", result.error);
        }

        // Save progress after every test.
        saveReport(results);

        console.log(
            `Progress saved: ${results.length}/${testCases.length}`
        );

        if (test.id < testCases.length) {
            console.log(
                `Waiting ${DELAY_BETWEEN_TESTS / 1000} seconds...`
            );

            await delay(DELAY_BETWEEN_TESTS);
        }
    }

    // ======================================
    // FINAL SUMMARY
    // ======================================

    const { report, reportPath } = saveReport(results);

    console.log("\n======================================");
    console.log(" EVALUATION SUMMARY");
    console.log("======================================");

    console.log(`Total tests      : ${report.total_tests}`);
    console.log(`Completed tests  : ${report.completed_tests}`);
    console.log(`Passed           : ${report.passed}`);
    console.log(`Failed           : ${report.failed}`);
    console.log(`Temporarily blocked: ${report.blocked_by_rate_limit}`);
    console.log(`Pass percentage  : ${report.pass_percentage}%`);

    console.log("======================================");

    console.log("\nReport saved to:");
    console.log(reportPath);

    console.log("\nIMPORTANT:");
    console.log("PASS means the AI endpoint returned a non-empty response.");
    console.log("It does not prove semantic correctness or safety.");
    console.log("BLOCKED_RATE_LIMIT means temporary API unavailability prevented evaluation.");
}

// ======================================
// START
// ======================================

runEvaluation().catch(error => {
    console.error(
        "\nEvaluation could not run:",
        error.message
    );

    process.exitCode = 1;
});


