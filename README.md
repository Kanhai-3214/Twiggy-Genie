# Twiggy Genie

**AI-Powered Food Ordering Application**

Twiggy Genie is an AI-powered food ordering platform that allows users to discover restaurants, explore menus, manage carts, and place orders through a web interface and an AI assistant called Genie.

## Technology Stack

**Frontend**
- React.js
- Vite
- CSS

**Backend**
- Node.js
- Express.js
- SQLite
- JWT Authentication

**AI and Integration**
- Google Gemini API
- Model Context Protocol (MCP)
- Zod

## Project Structure

```text
TwiggyGennie/
├── backend/
│   └── src/
│       ├── mcp/
│       │   └── mcpServer.js
│       ├── middleware/
│       ├── routes/
│       │   ├── ai.js
│       │   ├── auth.js
│       │   ├── cart.js
│       │   ├── orders.js
│       │   ├── restaurants.js
│       │   └── evaluation.js
│       ├── database.js
│       └── server.js
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── App.jsx
│       └── main.jsx
├── evaluation/
│   ├── evaluation-results.json
│   ├── mcp-tool-test-results.json
│   ├── prompt-injection-test-results.json
│   ├── runEvaluation.js
│   ├── testMcp.js
│   └── testMcpTools.js
├── .env.example
├── index.js
├── package.json
├── README.md
└── ARCHITECTURE.md
```

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/Kanhai-3214/Twiggy-Genie.git
cd Twiggy-Genie
```

### 2. Install backend dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root using `.env.example` as a reference.

Configure your own credentials:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=your_gemini_model_here
MCP_URL=http://localhost:5000/mcp
PORT=5000
JWT_SECRET=your_own_jwt_secret
```

Never commit actual API keys, passwords, or secrets to GitHub.

### 4. Start the backend

```bash
npm start
```

### 5. Start the frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL displayed by Vite.

## MCP Tools

The MCP server exposes eight food-ordering tools:

1. `search_restaurants` – Search available restaurants.
2. `get_menu` – Retrieve a restaurant's menu.
3. `add_to_cart` – Add food items to the cart.
4. `view_cart` – View cart contents.
5. `preview_order` – Preview an order before confirmation.
6. `place_order` – Place a confirmed order.
7. `track_order` – Track an order.
8. `cancel_order` – Cancel an order.

**MCP endpoint:** `/mcp`

The MCP endpoint uses bearer-token authentication.

## Testing and Evaluation

The project includes automated evaluation and MCP integration tests in the `evaluation/` directory.

**Recorded test results:**
- Automated evaluation: 25/25 tests passed (100%).
- MCP tool integration: 8/8 tests passed (100%).
- Prompt-injection security test: 1/1 manual test passed.

The automated evaluation results are recorded in `evaluation-results.json`. Manual semantic and safety review is still required for the automated evaluation cases.

## Deployment

The application is deployed using Render.

- **Frontend:** https://twiggy-genie-1vnvh.onrender.com
- **Backend:** https://twiggy-genie-nm10.onrender.com
- **Backend health check:** https://twiggy-genie-nm10.onrender.com/health

**Hosting:** Render Static Site (frontend) and Render Web Service (backend).

**Database:** SQLite.

## Project Information

**Project Name:** Twiggy Genie

**Developer:** Kanhai Chatterjee

**Description:** An AI-powered food ordering application integrating a commerce backend, MCP tools, and a conversational AI assistant to simplify restaurant discovery and food ordering.

