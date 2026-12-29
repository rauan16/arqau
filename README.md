<div align="center">

<img src="public/arqau-mark.png" alt="ARQAU" width="96">

# ARQAU

**Know what you can spend. Request what you have earned.**

An AI-powered financial well-being platform for employees and employers in Kazakhstan.

[Website](https://arqau.vercel.app) · [Live demo](https://arqau.vercel.app/demo) · [Run it locally](#run-it-locally)

[![Backend tests](https://github.com/rauan16/arqau/actions/workflows/backend-tests.yml/badge.svg?branch=main)](https://github.com/rauan16/arqau/actions/workflows/backend-tests.yml)
[![Frontend checks](https://github.com/rauan16/arqau/actions/workflows/frontend-checks.yml/badge.svg?branch=main)](https://github.com/rauan16/arqau/actions/workflows/frontend-checks.yml)

</div>

![ARQAU landing page](docs/landing.jpg)

## The idea

A bank balance does not show what is really free: part of it already belongs to rent, bills and savings. ARQAU works out that number, explains it in plain words, and lets employees ask for wages they have already earned, under rules their employer sets.

## Features

| For employees | |
|---|---|
| **Safe to Spend** | What is free this month after expenses, unpaid bills, budgets, goals and a reserve |
| **Reserve until the next pay** | A small model suggests how much to keep so that the money lasts until pay, and can keep the reserve up to date every day. [Tested on 1,921 real bank accounts](backend/benchmark/real/README.md) |
| **Bank statement** | Upload a CSV file, see what was found, then add the records and repeating bills. The demo has a ready example |
| **Financial insights** | Where the month's money goes, by category and against the same days of last month |
| **What if?** | Try a purchase or an early-pay request before deciding, and see which plans it would affect |
| **Practice** | A game about money for teenagers: a path on a map, seven monsters that are seven mistakes with money, a dragon as the check before and after, and a yurt built on the way. Results are anonymous. [Open to everyone](https://arqau.vercel.app/learn), with a [page for teachers](https://arqau.vercel.app/learn/teachers) and a [description of the method](docs/LEARNING_METHOD.md) |
| **AI assistant** | Questions in English or Russian, answered from the person's own records |
| **Earned pay requests** | Ask for part of the wages already earned, within the employer's limits, and follow the status |

| For employers | |
|---|---|
| **Early-access rules** | Limits and conditions the company configures itself |
| **Requests** | Approve or reject, then record the payment the company made |
| **Team** | Employees, departments, shifts, monthly or hourly pay, owner and manager roles, activity log |

![Employee dashboard with sample data](public/product/dashboard-en.webp)

*The application with sample data.*

### How Safe to Spend is calculated

```text
income + money carried over
  − expenses − unpaid bills − budgets left − goals this month − reserve
  = Safe to Spend
```

The month formula alone stops at the end of the month, while pay often comes later. On real accounts from a Czech bank in the 1990s, money called safe ran out before the next pay in 38% of cases. With the automatic reserve it was 8%, and more money was kept back. See [the test, its rules and its limits](backend/benchmark/real/README.md).

## The AI explains, the server decides

Every amount is calculated by the backend in integer minor units. The language model receives only an allow-listed set of facts and writes the explanation. Before an answer is shown, the server checks its amounts and its conclusions, and a second model from another company compares it with the account. If the answer invents a figure, contradicts the calculation or gives harmful advice, or if the model is unavailable, the person gets a calculated answer instead, and it is labelled as such.

## Architecture

```mermaid
flowchart LR
    U[Browser] --> W[Next.js on Vercel]
    U --> A[FastAPI on Render]
    W -->|sign-in, demo, waitlist| A
    A --> C[Calculations and access rules]
    C --> D[(PostgreSQL)]
    A -->|allow-listed facts| M[AI model via OpenRouter]
    M -->|draft answer| G[Answer checks]
    G -->|passed the rules| R[Second model compares it with the account]
    R --> A
```

| Path | Contents |
|---|---|
| `app/` | Pages and the sign-in, demo and waitlist routes (Next.js App Router) |
| `components/` | Landing page, application screens, shared UI |
| `lib/` | API client, formatting, translations, frontend tests |
| `backend/app/` | API, data models, calculations, AI assistant and its checks |
| `backend/alembic/` | Database migrations |
| `backend/tests/` | Backend tests |
| `docs/` | [Design system](docs/DESIGN_SYSTEM.md), [sign-in limits](docs/AUTH_LIMITATIONS.md) |

## Technology

| Part | Stack |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic |
| Database | PostgreSQL in production, SQLite for development |
| AI | OpenAI-compatible API through OpenRouter: DeepSeek writes, Claude Haiku checks |
| Quality | pytest, Vitest, GitHub Actions |

## Run it locally

You need Python 3.12 or newer and Node.js 20.9 or newer. One command installs, builds and opens the demo:

```bash
git clone https://github.com/rauan16/arqau.git
cd arqau
python start.py                 # macOS/Linux: python3 start.py
```

The first start takes a few minutes. No account, password, database or AI key is needed: without a key the server calculates the answers itself. To let the models write them, put `OPENAI_API_KEY=<your OpenRouter key>` into `backend/.env`. Everything stays in the project folder, and Ctrl+C stops it.

**Repeat the measurements** without a key. Run these from `backend` after the first start, with `.venv\Scripts\python` (macOS/Linux: `.venv/bin/python`) instead of `python`:

| Command | What it repeats |
|---|---|
| `python -m scripts.benchmark_checks later-real` | AI checks on real answers about new random accounts |
| `python -m scripts.benchmark_checks unseen` | AI checks on 300 unseen answers |

The test on real bank accounts downloads its data first, see [its instructions](backend/benchmark/real/README.md).

### For development

**Backend**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # then fill in the values
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

**Frontend**, from the project root in a second terminal:

```bash
npm install
npm run dev
```

Open http://localhost:3000 and choose the demo. On Windows, `start.bat` starts both parts once they are installed. For a guided presentation with sample accounts, see [DEMO.md](DEMO.md).

## Environment variables

Never commit real values. [`backend/.env.example`](backend/.env.example) describes every backend variable.

**Backend**

| Variable | Example | Purpose |
|---|---|---|
| `APP_ENV` | `production` | Turns on the strict production checks |
| `SECRET_KEY` | `<long random value>` | Signs access tokens |
| `DATABASE_URL` | `postgresql://<user>:<password>@<host>/<database>` | PostgreSQL is required in production |
| `CORS_ORIGINS` | `https://<your-site>` | Websites allowed to call the API |
| `OPENAI_API_KEY` | `<your key>` | OpenRouter or OpenAI key, required in production |
| `OPENAI_MODEL` | `<model id>` | Model that writes the explanations |
| `AI_REVIEW_MODEL` | `<model id>` | Model that checks them. Claude Haiku with an OpenRouter key unless set; `off` turns it off |
| `DEMO_ENABLED` | `true` | Opens `/demo`. Off in production unless set |
| `PROXY_SHARED_SECRET` | `<long random value>` | Counts sign-in limits per visitor. Same value on both servers |

**Frontend**

| Variable | Example | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `https://<your-backend>` | Address of the backend |
| `NEXT_PUBLIC_APP_URL` | `https://<your-site>` | Address of the website |
| `PROXY_SHARED_SECRET` | `<long random value>` | Same value as on the backend |

## Tests

```bash
npm test                              # frontend
npm run build                         # production build

cd backend
pip install -r requirements-dev.txt
python -m pytest -q                   # backend
```

**Do the AI answer checks work?** On 300 unseen answers, most of them written to be wrong, they stopped 185 of 188 wrong ones and held back 18 of 112 correct ones. Real mistakes are rarer and harder to catch: of 468 answers of the product's own model about random accounts 19 were wrong, and the checks stopped 11 of those. `python -m scripts.benchmark_checks unseen`, run from `backend`, repeats the comparison with simpler checks and needs no key. See the [method and results](backend/benchmark/README.md).

Tests never call a paid AI service. GitHub Actions runs them on pull requests and on `main`; the [backend workflow](.github/workflows/backend-tests.yml) shows the settings the backend tests expect.

## Deployment

| Part | Host | Settings |
|---|---|---|
| Frontend | Vercel | Project root, branch `main`, framework preset from [`vercel.json`](vercel.json) |
| Backend | Render | Root `backend`, branch `main`, commands and variables in [`backend/render.yaml`](backend/render.yaml) |

The start command on Render applies migrations before the server starts. Secrets are set in the dashboards of Vercel and Render only.

## Status and limitations

ARQAU is an early version (MVP).

- **It does not move money.** The employer pays outside ARQAU and records the payment.
- **No bank or payroll integration.** People and companies enter their own records, or upload a bank statement as a CSV file.
- **Accounts are by invitation.** Everyone else can join the waitlist or open the demo.
- **The demo is fictional.** Each visitor gets a private sample company for 24 hours.
- **AI can be wrong.** Answers are checked, but they are information, not financial advice.
- **Not reviewed yet.** There has been no independent security audit, and the legal documents are drafts.
- **No password reset** is available yet.
- Free hosting may need up to a minute to wake the backend after a pause.

## License

[MIT](LICENSE)
