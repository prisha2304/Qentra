# Qentra

Multi-tenant queue and appointment management platform for clinics, salons, banks, and diagnostic centres.

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, React Router, Axios, Lucide React
- **Backend:** Node.js, Express.js (ES Modules), Mongoose
- **Database:** MongoDB Atlas

## Project Structure

```
Qentra/
├── client/                 # React + Vite frontend
│   ├── src/
│   │   ├── api/            # Axios client configuration
│   │   ├── pages/          # Route page components
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── server/                 # Node.js + Express backend
│   ├── config/
│   │   └── db.js           # MongoDB connection setup
│   ├── controllers/        # Route controllers
│   ├── middleware/         # Express middleware (404, error handling)
│   ├── models/             # Mongoose schemas
│   ├── routes/             # Express route definitions
│   ├── services/           # Business logic layer
│   ├── utils/              # Shared utilities
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   └── server.js
├── .gitignore
└── README.md
```

## Local Setup

### Prerequisites

- Node.js (v20+ recommended)
- npm
- MongoDB Atlas connection string (optional for initial health-check verification)

### 1. Backend Setup

```bash
cd server
npm install
```

Create a `.env` file from `.env.example`:

```bash
cp .env.example .env
```

Update `server/.env` with your values:

| Variable | Description | Default / Example |
| --- | --- | --- |
| `PORT` | Backend HTTP port | `5000` |
| `NODE_ENV` | Runtime environment | `development` |
| `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/qentra?retryWrites=true&w=majority` |
| `CLIENT_URL` | Allowed CORS origin for frontend | `http://localhost:5173` |

Run the backend:

```bash
# Development (auto-reloads on file changes)
npm run dev

# Production
npm start
```

Verify the health endpoint:

```bash
curl http://localhost:5000/api/health
```

### 2. Frontend Setup

In a separate terminal:

```bash
cd client
npm install
```

Optional: create `client/.env` from `client/.env.example` if overriding the API URL:

| Variable | Description | Default |
| --- | --- | --- |
| `VITE_API_URL` | Backend API base URL | `http://localhost:5000/api` |

Run the frontend:

```bash
# Development
npm run dev

# Production build & preview
npm run build
npm run preview
```

The frontend runs at `http://localhost:5173` and communicates with the backend at `http://localhost:5000/api`.
