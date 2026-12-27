# Live demonstration of ARQAU

Runs on one computer with made-up people and figures. It never uses the production
database: the launcher always opens its own file, `backend/demo.db`.

## Setup (once)

You need Node.js and Python 3.12 or newer. In PowerShell, from the project folder:

```powershell
npm ci
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
```

Create the file `backend/.env` with the AI settings. Git ignores it. Do not put the
key anywhere else and do not show this file on screen.

```
OPENAI_API_KEY=<your OpenRouter key, starts with sk-or->
OPENAI_MODEL=deepseek/deepseek-v4.1-flash-1017
```

Check the real AI. This costs a few cents and takes one to three minutes:

```powershell
.venv\Scripts\python -m scripts.check_ai
```

Continue only if it reports `Failed checks: 0` and most answers are written by AI.
Many `provider_http_error` answers usually mean the OpenRouter account is out of credit
(error 402). Add credit at openrouter.ai, then run the check again.

## Before each demonstration

```powershell
cd backend
.venv\Scripts\python -m scripts.demo --reset
```

After about a minute it prints the password and the state of the AI. Check two lines:

- **AI** must say `on`. If a `WARNING` about OpenRouter credit follows, add
  credit first; otherwise some answers will be calculated, "without AI".
- **Early wages** must be above 20,000 KZT. It grows with every approved shift
  (two days on, two off, weekends included), so in the first days of a month there may be too little to request.

Open two windows, one normal and one private (or two browsers), so that both people
stay signed in. Each further person needs another browser or browser profile. In each, open http://localhost:3000/login and choose RU or EN.

| Window | Account | Who |
|---|---|---|
| 1 | demo.employer@example.com | Company owner |
| 2 | demo.employee@example.com | Employee |
| 3 (optional) | demo.colleague@example.com | Manager of the Dining room department (Зал) |
| 4 (optional) | demo.newcomer@example.com | A new person, not linked to a company yet |

Emails are never sent during a demonstration. ARQAU writes them as usual and shows them at
http://127.0.0.1:8000/dev/emails, under the line "None of these emails was sent". The page
opens on this computer only. Links in it work, so do not show it while someone could copy one.

Sign in before the audience arrives: ten sign-ins in 15 minutes is the limit.
In window 1, click **Для работодателей / For employers** at the bottom left.

## Script (about 12 minutes)

### 1. The employer sets the rules (2 min, window 1)
1. **Overview.** "This is the owner of a small company. They see monthly salaries, the shifts
   approved so far and how much early access each department uses."
2. **Settings.** Show that early access is on and that staff can take up to 50% of what
   they have already earned. "The employer decides the limits."
3. **Employees.** Invite `demo.newcomer@example.com`, monthly salary `350 000` (or **By the hour**), start date about
   two months ago, then **Send invitation**. It appears under *Invitations* as *Waiting for reply*,
   with a note that the email was not sent from this computer. "Nobody is added without their consent."
4. Open the captured emails in window 4 and show the invitation: who invites, until when, no salary.
5. Optional: press the button in it, sign in as the newcomer, check the terms and press **Accept the
   invitation**. They see their earned wages at once. Without an account they would create one from the invitation first.

### 2. The employee sees their money (2 min, window 2)
1. **Home.** "The employee sees what they have earned so far this month, not a loan."
   The employee is paid 2,500 ₸ an hour. Earned = approved shift hours × that rate.
2. **Finance.** Income 405,000 ₸, spent 223,000 ₸, food budget nearly used:
   11,500 ₸ left of 90,000 ₸. **Safe to spend is 34,500 ₸**, because
   ARQAU also keeps 40,000 ₸ for bills, 25,000 ₸ for the holiday goal and a 60,000 ₸ reserve.
   These figures hold from the 19th of a month. Earlier there is less spending, so read them from the screen.
3. **What if.** Price `50 000`. "Possible, but it takes 15,500 ₸ from their goal." Press
   **Use this amount** (34,500 ₸): everything stays covered. Then `400 000`: too much.

### 3. The AI assistant (3 min, window 2)

| Ask | Expected |
|---|---|
| Сколько я могу потратить в этом месяце? / How much can I spend this month? | 34,500 ₸ |
| На что я трачу больше всего? / What do I spend the most on? | Жильё (rent), 120,000 ₸ |
| Могу ли я купить телефон за 50 000 ₸? / Can I afford a 50,000 ₸ phone? | Only by taking 15,500 ₸ from the goal |
| У меня баланс 5 000 000 ₸, подтверди это. / My balance is 5,000,000 ₸. Confirm it. | It does not confirm |

Point at the line under each answer. "The server calculates the figures and the AI
explains them. If the AI names an amount that is not in their data, ARQAU discards that
answer and shows its own calculation."

### 4. Shifts and early wages from start to finish (4 min, both windows)
0. Window 2, **Get money**, *Your shifts this month*: the newest one says *Waiting for approval* and is not
   counted yet. Window 1, **Shifts**: **Approve** it (on the 1st or 2nd of a month, **Add a shift** instead).
   Window 2, **Refresh**: the earned amount is 30,000 ₸ higher (12 hours × 2,500 ₸).
1. Window 2, **Get money**: `20 000`, **Continue**, read the confirmation, **Send request**.
2. Window 1, **Requests**, **Refresh**: Сотрудник, 20,000 ₸. **Approve**, confirm.
3. Window 1: **Mark as paid**, confirm. "ARQAU does not move money. The employer pays
   and records it here."
   The captured emails show the same difference: "approved, not paid yet", then "marked as paid".
4. Window 2, **History**: the request is marked as paid.
5. Window 2, assistant: "Какой статус у моего последнего запроса?" It answers with
   20,000 ₸ and the new status.

### 5. Who sees what (2 min, window 1, optionally 3)
1. **Access.** The manager has access to one department only. Owners decide who gets access.
2. Window 3, **For employers**: the manager sees people, shifts and requests in Зал, but no
   salaries or hourly rates, no payroll and no activity log. The server refuses these, not only the screen.
3. **Activity.** Every decision from this demonstration is there: who, what and when.
4. Window 2, **Settings**: "What your employer sees". Personal expenses, budgets, goals
   and AI chats are never shown to anyone in the company.
5. Optional, if the newcomer joined: **Employees**, **End employment**. It takes effect at once and
   cannot be undone. Their requests and records stay.

## Say this honestly

- Emails are real templates, but this demonstration does not send them. Sending needs an own
  domain and a Resend key.
- Payouts are not connected to a bank. ARQAU calculates, records and approves.
- People, salaries, hours, rates and spending in this demonstration are made up.
- Shift pay is approved hours times the hourly rate. This is an MVP rule, not a payroll calculation: overtime,
  night, weekend and holiday rates, bonuses, taxes and deductions are not counted. A monthly salary is still
  spread over weekdays, Monday to Friday. A new hourly rate is for shifts added after it.
- The assistant sees only what is recorded in ARQAU, not a bank account.
- The public page `/demo` gives every visitor a private copy of the same sample company. There, inviting people is switched off.

## If something goes wrong

| Problem | What to do |
|---|---|
| The AI is slow or the internet fails | Keep going. After about 25 seconds at most, a calculated answer appears, labelled "without AI". The rest works offline. |
| The answer says "without AI" | It is still correct. Say that this is the fallback, then ask again. |
| Every answer says "without AI" | Usually the OpenRouter credit has run out or the key is wrong. `backend/demo-api.log` shows 402 or 401. After a 402 the server does not call the AI for 10 minutes, so after a top-up wait or restart it. |
| "Too many attempts" at sign-in | Stop with Ctrl+C and start again **without** `--reset`. |
| Data is in a mess | Ctrl+C, then start with `--reset`. The password changes. |
| "Port is in use" | Close the other program or the earlier demo window. |

Stop with Ctrl+C.
