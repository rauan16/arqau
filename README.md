# ARQAU

**Can you use your salary before payday without hurting next month?**

ARQAU is an early-stage earned wage access (EWA) and personal finance product. It shows employees what they have already earned and what taking some of it early would do to their bills and savings.

[Live site](https://arqau.vercel.app) · [Demo](https://arqau.vercel.app/demo)

![ARQAU landing page](docs/landing.jpg)

## What it does

**For employees**
- See salary, earned income, expenses and savings goals in one place
- Compare withdrawal amounts in the what-if simulator before asking for money
- Ask the AI copilot about a purchase or a budget decision

**For employers**
- Register a business and add employees
- Manage pay data and employee requests

The interface is available in English and Russian.

## How it is built

| Part | Technology |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Backend | FastAPI, SQLAlchemy, Alembic |
| Database | SQLite for development, PostgreSQL supported |
| AI | OpenAI Python SDK |
| Checks | pytest, Vitest, GitHub Actions |

## Run it locally

Backend (Python 3.12):

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

Copy `backend/.env.example` to `backend/.env` and fill in the values. Then:

```bash
python -m alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Frontend (Node.js 22), from the project root:

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Tests

```bash
npm test                      # frontend
```

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest -q           # backend
```

GitHub Actions runs both suites. The [backend workflow](.github/workflows/backend-tests.yml) shows the environment variables the backend tests need.

## Status

ARQAU is an MVP. It does not move real money and has no live payroll or bank integration. Figures in the public demo are fictional. EWA is switched off in the demo because no employer policy is configured, so the available amount is 0 ₸.
