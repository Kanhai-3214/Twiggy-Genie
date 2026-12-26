# Twiggy Genie 🍔

**AI-Powered Food Ordering Application**

Twiggy Genie is an AI-powered food ordering platform that allows users to discover restaurants, explore menus, manage their carts, and place orders using a web interface and an AI assistant called Genie.

## 🌐 Live Application

- **Frontend:** https://twiggy-genie-1vnvh.onrender.com
- **Backend API:** https://twiggy-genie-nm10.onrender.com
- **GitHub Repository:** https://github.com/Kanhai-3214/Twiggy-Genie

## 🚀 Key Features

- User registration and login with authentication.
- Restaurant discovery and menu browsing.
- Cart management and order placement.
- Order tracking and cancellation.
- Dietary preferences.
- AI-powered food discovery through Genie.
- MCP integration with eight food-ordering tools.
- Order preview and confirmation workflow.
- SQLite database for persistent application data.

## 🛠️ Technology Stack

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

## 📁 Project Structure

```text
TwiggyGennie/
│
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
│       │   └── restaurants.js
│       ├── database.js
│       └── server.js
│
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── App.jsx
│       └── main.jsx
│
├── evaluation/
│   ├── evaluation-results.json
│   ├── runEvaluation.js
│   ├── testMcp.js
│   └── testMcpTools.js
│
├── index.js
├── package.json
├── README.md
└── ARCHITECTURE.md
```

## ⚙️ Local Setup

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

Create a `.env` file in the project root.

```env
PORT=5000
JWT_SECRET=your_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
MCP_URL=http://localhost:5000/mcp
```

Never commit real API keys or secrets.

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

## 🔌 MCP Tools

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

The MCP endpoint requires bearer-token authentication.

## 🧪 Testing and Evaluation

The project includes evaluation and MCP testing scripts in the `evaluation/` directory.

- `runEvaluation.js`
- `testMcp.js`
- `testMcpTools.js`
- `evaluation-results.json`

Evaluation results and test coverage should be updated with the actual test execution results.

## 🚀 Deployment

The application is deployed using Render.

- Frontend: Render Static Site
- Backend: Render Web Service
- Database: SQLite

## 👨‍💻 Project

**Project Name:** Twiggy Genie

**Developer:** Kanhai Chatterjee

**Description:** An AI-powered food ordering application integrating a commerce backend, MCP tools, and a conversational AI assistant to simplify restaurant discovery and food ordering.

