# Twiggy Genie — System Architecture

## 1. Project Overview

Twiggy Genie is an AI-powered food ordering application consisting of three main components:

1. **Twiggy Commerce API** – Handles authentication, restaurants, menus, carts, and orders.
2. **Twiggy MCP Server** – Exposes food-ordering operations as MCP tools.
3. **Genie Web App** – Provides the user interface and AI-powered conversational food discovery.

## 2. High-Level Architecture

```text
                   USER
                     |
                     v
              REACT FRONTEND
                  (Vite)
                     |
                     v
             EXPRESS BACKEND
                     |
          +----------+----------+
          |          |          |
          v          v          v
      COMMERCE     GENIE AI   EVALUATION
        API           |         ROUTES
          |           v
          |      GOOGLE GEMINI
          |           |
          |           v
          |       MCP CLIENT
          |           |
          |           v
          |       MCP SERVER
          |        (/mcp)
          |           |
          +-----------+
                |
                v
             SQLITE DB
```

The MCP server is mounted within the Express backend and exposed through the `/mcp` endpoint.

## 3. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Vite, CSS |
| Backend | Node.js, Express.js |
| Database | SQLite |
| Authentication | JWT |
| AI Model | Google Gemini |
| Tool Integration | Model Context Protocol |
| Validation | Zod |
| Deployment | Render |

## 4. Backend Architecture

The backend is organized into routes, middleware, database management, and MCP integration.

### Main API Routes

| Route | Responsibility |
|---|---|
| `/api/auth` | User registration and authentication |
| `/api/restaurants` | Restaurant and menu operations |
| `/api/cart` | Cart management |
| `/api/orders` | Order operations |
| `/api/ai` | Genie AI chat functionality |
| `/api/eval` | Evaluation token generation |
| `/mcp` | MCP tool communication |

### Authentication

- JWT-based authentication is used for protected operations.
- Authenticated requests carry a bearer token.
- The MCP endpoint uses bearer-token authentication.
- The evaluation endpoint generates an evaluation token for a fresh test user.

### Database

SQLite is used for application data persistence.

The database implementation is located at:

`backend/src/database.js`

The database supports application user, restaurant, menu, cart, and order operations.

## 5. MCP Server Architecture

The MCP server is implemented using the Model Context Protocol SDK.

It exposes eight tools:

1. `search_restaurants`
2. `get_menu`
3. `add_to_cart`
4. `view_cart`
5. `preview_order`
6. `place_order`
7. `track_order`
8. `cancel_order`

The tools communicate with the Commerce API and use the authenticated user's token when making protected requests.

## 6. Genie AI Workflow

1. The user enters a natural-language food request in Genie chat.
2. The AI layer processes the user's message using Google Gemini.
3. The MCP client connects to the MCP endpoint.
4. Available MCP tools allow the assistant to interact with the Commerce API.
5. Restaurant, menu, and cart information is returned to the assistant.
6. The assistant responds to the user.
7. Order placement follows the preview and explicit confirmation workflow.

## 7. Order Workflow

```text
User selects food
       |
       v
Add items to cart
       |
       v
View cart
       |
       v
Preview order
       |
       v
Receive confirmation ID
       |
       v
User explicitly confirms
       |
       v
Place order
       |
       v
Track or cancel order
```

Order placement requires a valid confirmation from the preview workflow.

## 8. Security and Guardrails

- JWT authentication for protected API operations.
- Bearer-token authentication for MCP requests.
- API keys and secrets are configured through environment variables.
- Real API keys and secrets are excluded from version control.
- Order placement follows a preview and explicit confirmation workflow.
- Dietary preferences and food-related restrictions are considered in the Genie workflow.
- Allergen information is not assumed to be safe when it has not been verified.
- Prompt-injection attempts are tested to ensure that the assistant does not disclose system instructions or bypass safety restrictions.

## 9. Evaluation and Testing

The project contains an `evaluation/` directory with:

- `runEvaluation.js`
- `testMcp.js`
- `testMcpTools.js`
- `evaluation-results.json`
- `mcp-tool-test-results.json`
- `prompt-injection-test-results.json`

### Recorded Results

| Test Suite | Result |
|---|---:|
| Automated evaluation | 25/25 passed |
| MCP tool integration | 8/8 passed |
| Manual prompt-injection test | 1/1 passed |

The automated evaluation report marks its cases as requiring manual semantic and safety review. These results should therefore be interpreted as recorded automated test passes, not proof that every response is semantically correct.

## 10. Deployment Architecture

The application is deployed on Render.

**Frontend URL:**  
https://twiggy-genie-1vnvh.onrender.com

**Backend URL:**  
https://twiggy-genie-nm10.onrender.com

**Backend Health Check:**  
https://twiggy-genie-nm10.onrender.com/health

**MCP Endpoint:**  
https://twiggy-genie-nm10.onrender.com/mcp

## 11. Future Improvements

- Improve AI recommendation accuracy.
- Add more restaurant and menu data.
- Improve error handling and monitoring.
- Expand automated evaluation coverage.
- Improve scalability and database management.

---

**Project:** Twiggy Genie  
**Developer:** Kanhai Chatterjee
