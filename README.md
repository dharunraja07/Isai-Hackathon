# ArtisanERP

AI-Powered ERP Platform for Village-Level Artisan Clusters.

An integrated enterprise management solution designed to digitize traditional artisan operations, enhance operational efficiency, and strengthen production management. Leveraging artificial intelligence for predictive insights, intelligent resource planning, and data-driven decision-making across the artisan ecosystem.

## Demo Login Accounts

- **Admin**: `admin@artisanerp.com` / `Password@123`
- **Manager**: `manager@artisanerp.com` / `Password@123`
- **Artisan**: `artisan@artisanerp.com` / `Password@123`

## Architecture

- **`frontend/`**: React.js + Vite + Tailwind CSS + Chart.js (mobile-first responsive UI)
- **`backend/`**: Node.js + Express.js (ES Modules) + Mongoose + JWT + Gemini API orchestration
- **`ai-service/`**: Python FastAPI + Pandas + NumPy + Scikit-learn forecasting & recommendations
- **`docs/`**: Database design, REST API documentation, and end-to-end business workflow

## Quick Start (Local Development)

### 1. Backend (`http://localhost:5000`)
```bash
cd backend
npm install
# Configure MONGO_URI in backend/.env (local MongoDB: mongodb://127.0.0.1:27017/artisan_erp)
npm run seed:demo
npm run dev
```

### 2. Python AI Service (`http://127.0.0.1:8000`)
```bash
cd ai-service
python -m venv .venv --system-site-packages
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 3. Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```



## Documentation

- [Database Design](docs/database-design.md)
- [API Documentation](docs/api-documentation.md)
- [End-to-End Business Workflow](docs/workflow.md)
