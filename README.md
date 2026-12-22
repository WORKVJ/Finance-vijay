# Paisa Planner

A personal money app: salary, EMIs, payments to people, savings, bank accounts,
important documents, and a daily spending limit that the app works out for you.
Python (FastAPI) backend, React frontend, installable on a phone as a PWA. Runs on
your own computer (data in a SQLite file) or online on Render or Vercel (data in a
Postgres database). White theme by default; a dark theme is in Settings.

| Section | What it does |
|---|---|
| Dashboard | Today's spending limit, alerts, payments due, your monthly plan, bank balance check, category budgets |
| Spending | Add expenses; see them by day and against each category's budget |
| Bills & EMIs | Every fixed payment, marked debited / sent / paid each month, with EMIs left |
| Plan & savings | How much to save and spend (per month, week, day), category split, income, savings goals |
| Bank accounts | Bank, holder, account number (hidden until tapped), IFSC, branch, UPI ID, balance |
| Documents | Upload PDFs, photos, Word or Excel files (15 MB max, 4 MB on Vercel); expiry reminders |
| Settings | Change password, log out, light or dark theme, tracking start date |

## Run it

Needs Python 3.11+ and Node 18+.

```powershell
.\start.ps1
```

Then open http://localhost:8000. The first run sets everything up and adds the
starting data below. If Windows blocks the script, run
`powershell -ExecutionPolicy Bypass -File .\start.ps1`.

**Login:** username `vijay`, password `vijay123`. Change the password in the
app under **Settings → Change password**, which also logs out every other device.
A login lasts 30 days per device. After 8 wrong passwords in 15 minutes, that
device is blocked for a while. If you forget the password, run this on the PC:

```powershell
cd backend
.venv\Scripts\python -m app.reset_password vijay NEW_PASSWORD
```

To change the code with live reload, run `.\dev.ps1` and open http://localhost:5173.
API docs are at http://localhost:8000/docs.

## Starting data

Added once on the first run; change or delete any of it in the app.

| What | Amount | When | How |
|---|---|---|---|
| Salary | ₹40,000 | 1st | (set the actual credit day in Plan → Income) |
| Bike EMI | ₹5,375 | 5th | Auto-debit, HDFC Bank |
| Scooter EMI | ₹8,025 | 3rd | Auto-debit, Kotak Bank |
| Phone | ₹3,500 | 1st | Send to Nidhin |
| Slice | ₹2,000 | 5th | Send to Amaljith |

## How the app plans your money

1. **Money after fixed payments** = income − all EMIs, bills and payments active this month.
2. **Savings**: either you set the amount, or the app sets it: by default 20% of
   income, never more than half of the money left after fixed payments, rounded
   down to ₹100. With the starting data: ₹8,000.
3. **For daily spending** = money after fixed payments − savings (₹13,100).
4. **Daily plan** = spending money ÷ days in the month (₹423 in a 31-day month),
   or ×7 for the weekly figure.
5. **Category budgets**: spending money split by percentage (Food 25%, Groceries 20%,
   Fuel 15%, …). Change the split in Plan; the amounts follow your income and bills.
6. **Today's limit** = what is left for the month ÷ days left (including today).
   It is recalculated every day: spend less today and tomorrow's limit rises;
   overspend and the rest of the month adjusts, so the month still ends on plan.

**First month:** the budget counts only from the day you started (the tracking start
date in Settings), so the days before don't inflate the daily limit.

**Payments:** a bank auto-debit whose date has passed asks you to *confirm* it was
debited; money you send to a person shows as *overdue* until you mark it sent. An
EMI with a **Last month** set stops counting after that month and shows how many
payments are left.

**Bank balance check:** add a balance to an account, and the app warns you if it
is short for an auto-debit due in the rest of the month or the next 14 days.

**Emergency fund:** the Plan page suggests 3 months of EMIs, bills and spending
as a first savings goal.

## Use it on your phone

- **Same Wi-Fi:** run `start.ps1`, then open `http://<your PC's IP>:8000` on the
  phone (find the IP with `ipconfig`). Allow Python through Windows Firewall if asked.
  This works as a website, but phones only allow *installing* a PWA from
  `https://` or `localhost`.
- **To install it:** put it online (next section), which gives you an `https://`
  link. Open the link in Chrome and choose **Install app** / **Add to Home screen**. Once installed it opens full
  screen, has an "Add expense" shortcut on long-press, and shows the last loaded
  numbers when offline. Saving needs a connection to the server.

## Put it online (Render or Vercel)

Both hosts wipe their own disk on every update, so the online app keeps its data
in a Postgres database instead of the local file.

1. **Make a free database.** Sign up at [neon.tech](https://neon.tech), create a
   project, and copy its connection string (`postgresql://…`). Check the
   provider's current free-plan limits.
2. **Put the project on GitHub**, in a **private** repository. Your local data is
   not uploaded: `backend/data/` is listed in `.gitignore`.
3. **Deploy**, on either host:
   - **Render:** New → **Blueprint** → pick the repository. Render reads
     `render.yaml`, builds the `Dockerfile`, and asks for `DATABASE_URL` (the
     link from step 1) and `APP_PASSWORD` (pick a strong one). On the free plan
     the app sleeps after a while without visits, and the next visit takes about
     a minute to wake it.
   - **Vercel:** Add New → **Project** → import the repository. Keep the root
     folder as it is (`vercel.json` sets up the build). Under **Environment
     Variables** add `DATABASE_URL`, `APP_USERNAME` (`vijay`) and
     `APP_PASSWORD`, then **Deploy**. Vercel limits uploads to 4 MB a file.
4. **Copy your data up** (optional): to move what you've already entered on this
   computer into the online database, run this from the `backend` folder:

   ```powershell
   .venv\Scripts\python -m app.transfer "postgresql://…your link…" --replace
   ```

   `--replace` overwrites the starting data the online app put there. Then log in
   online with the same username and password you use here.
5. **Check the password.** If the app says you're still on the starting
   password, change it in **Settings** straight away: the site is public.

Settings the server reads:

| Name | What it does |
|---|---|
| `DATABASE_URL` | Postgres link. Without it, the app uses `backend/data/finance.db` (and warns online that data will be lost). |
| `APP_USERNAME`, `APP_PASSWORD` | The login created on the very first start. Later changes happen in the app. |
| `MAX_UPLOAD_MB` | Largest document upload. Default 15, or 4 on Vercel. |
| `FINANCE_DB_PATH` | Where the SQLite file goes when there is no `DATABASE_URL` (for example a Render disk). |

## Your data

On this computer everything is in `backend/data/finance.db`, uploaded documents
included (files saved by older versions in `documents/` are copied in
automatically). Stop the server, then copy the file to back it up. Because this
project is in OneDrive, OneDrive also keeps a copy of it, including your bank
details and documents, in your Microsoft account. Online, everything is in your
Postgres database.

Document files are only served to a logged-in user, and are never kept in the
phone's offline cache. Never store PINs, passwords, OTPs or CVV numbers.

The database upgrades itself when a new version starts: new tables and columns
are added, nothing is removed.

## Project layout

```
requirements.txt     Python packages (also used by Render and Vercel)
Dockerfile           one container: builds the app, runs the server (Render)
render.yaml          Render blueprint
vercel.json          Vercel build, /api routing and caching
api/index.py         Vercel entry point for the API
backend/
  app/budget.py      money rules (savings, budgets, daily limit, dues, alerts)
  app/auth.py        login: password hashing, sessions, wrong-password blocking
  app/models.py      database tables
  app/migrate.py     adds new tables/columns to an existing database
  app/routes/        API: summary, accounts, incomes, recurring, expenses,
                     goals, settings, budgets, documents, auth
  app/seed.py        starting data
  app/database.py    SQLite here, Postgres when DATABASE_URL is set
  app/transfer.py    copies local data into an online database
  tests/             pytest: .venv\Scripts\python -m pytest
frontend/
  src/pages/         Home, Spend, Bills, Plan, Accounts, Documents, Settings, More
  src/components/    sidebar, top bar, forms, sheets, payment rows, stat tiles, charts
  src/styles.css     the design: colours, type, layout (light and dark)
  vite.config.js     PWA manifest + service worker
```

To run the tests: `cd backend; .venv\Scripts\python -m pip install -r requirements-dev.txt; .venv\Scripts\python -m pytest`.
