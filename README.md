# Rovers Trip Money

A money tracker for NUS Rovers trips. The organising team (OT) logs trip income and expenses from their phones, the budget updates as entries come in, and the treasurer can see who they need to pay back.

- **Website:** a static site (this repo), hosted on GitHub Pages.
- **Backend:** a Google Apps Script attached to one master Google Sheet. Every trip gets its **own fresh spreadsheet and receipts folder**, created when you press **New trip** on the website.

---

## How the money is counted

Every payment is one entry in the trip's ledger. There are three types:

| Type | Example | "Person" field |
|---|---|---|
| **Income** | A participant's trip fee | Who received the money |
| **Expense** | Flights, hostel, taxi, dinner | Who actually paid (the treasurer if it came from trip funds) |
| **Transfer** | The treasurer reimbursing someone, or someone handing collected fees to the treasurer | From → To |

The site works out:

- **Remaining budget** = income − expenses (whoever paid)
- **Held by the treasurer** = what the treasurer received − what they paid out
- **Owed to each OT member** = what they paid for the trip − money they collected − reimbursements they've already had
- **Holding trip money:** an OT member who collected fees in cash shows up here until they hand the money to the treasurer

Rejected entries don't count. Pending entries count, but are flagged as "awaiting approval".

---

## Try it first (demo mode)

While `API_URL` in `config.js` is empty, the site runs in **demo mode** with sample data saved only in your browser.

- OT passcode: `demo` · Treasurer passcode: `treasurer` · Admin passcode (for New trip): `admin`

You can also add `?demo` to the live site's URL to open the demo at any time.

---

## One-time setup (about 15 minutes)

> **Tip:** Do this from a **Rovers club Google account**, not a personal one. The trip spreadsheets and receipts live in that account's Drive, and the backend runs as that account. A club account means nothing breaks when committee members hand over.

### 1. Create the master sheet and paste in the backend

1. Go to [sheets.new](https://sheets.new) and name the sheet **Rovers Trip Money (master)**.
2. Open **Extensions → Apps Script**.
3. Delete everything in `Code.gs`, then paste in the whole of [`backend/Code.gs`](backend/Code.gs). Press **Save** (the disk icon).
4. *(Optional)* In **Project Settings** (gear icon), tick **Show "appsscript.json" manifest file in editor**, open that file and replace its contents with [`backend/appsscript.json`](backend/appsscript.json). This sets the time zone to Singapore.

### 2. Run first-time setup

1. Go back to the sheet tab and **reload the page**. A **Rovers Money** menu appears next to Help (it can take a few seconds).
2. Click **Rovers Money → First-time setup**.
3. Google asks you to authorise the script. Choose your account. If you see **"Google hasn't verified this app"**, click **Advanced → Go to (project name) (unsafe)**. It's your own script, so this is expected.
4. Run **Rovers Money → First-time setup** again if it stopped for authorisation, then choose an **admin passcode** (6+ characters). You'll need it whenever someone creates a new trip.

This creates a **Rovers Trip Money** folder in Drive (the master sheet moves into it) and a **Trips** tab that lists every trip.

### 3. Deploy the backend as a web app

1. In the Apps Script editor, click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy**, then copy the **Web app URL** (it ends in `/exec`).

"Anyone" only means the website can reach the script. Every action still needs a trip passcode or the admin passcode.

### 4. Connect the website

1. In this repo, edit [`config.js`](config.js) and paste the URL in:
   ```js
   API_URL: 'https://script.google.com/macros/s/AKfy.../exec',
   ```
2. Commit the change.
3. In the repo on GitHub go to **Settings → Pages**, set **Source: Deploy from a branch**, **Branch: `main` / `(root)`**, and save.
4. After a minute the site is live at **https://jeraldlyr.github.io/rovers-trip-money-tracker/**.

---

## For every new trip

1. Open the site and press **New trip**. Fill in the trip name, dates, home currency (SGD), trip currency and rate (e.g. `KRW=1050`), the treasurer's name, the other OT members, and two passcodes: one for the **OT** and a different one for the **treasurer**. Enter the admin passcode.
   - Use **Reuse budget categories from** to copy the category list (and, if you want, the planned amounts) from a past trip.
2. The **treasurer** signs in with the treasurer passcode and opens **Setup** to add:
   - **Participants & fees.** You can paste a list (`Name, fee` per line) or set one fee for everyone.
   - **Budget plan.** Planned amount per category. These are also the categories people pick from.
3. Share the site link and the **OT passcode** with the OT. Each person signs in once on their phone and taps their name.

Each trip has its own Google Sheet (tabs: Summary, Ledger, Members, Participants, Budget, Settings, Audit log) and a Receipts folder inside `Rovers Trip Money/<trip name>/`. The treasurer can open both from **Setup → Records**.

---

## Day to day

- **Paid for something yourself?** Tap **Add → Expense**, enter the amount (KRW is fine, since the SGD amount is filled in from the trip rate and you can change it to match your card statement), pick a category, and attach a photo of the receipt.
- **Collected a fee?** **Add → Income** and pick the participant. If an OT member collected cash, they'll show as *holding trip money* until they log a **Transfer** to the treasurer.
- **Treasurer approvals:** entries logged by OT members start as **Pending** (you can turn this off in Setup). The Overview shows a banner, and **Ledger → Pending → Approve all** clears them.
- **Paying people back:** **Settle up** lists exactly who is owed what. **Record payment** pre-fills the reimbursement transfer.
- **Exports:** **Ledger → CSV** downloads everything, and the Google Sheet is always there for the treasurer.
- **After the trip:** **Setup → Archive trip** hides it from the home page. Nothing is deleted.

Permissions: OT members can edit or delete their own entries until the treasurer approves them. The treasurer can change anything. Every add, edit, delete and approval is written to the trip's **Audit log** tab.

---

## Updating the backend later

If you change `backend/Code.gs`, paste the new version into the Apps Script editor, then go to **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. Editing the existing deployment this way keeps the same URL, so `config.js` doesn't need to change. Creating a *new* deployment gives you a new URL.

## Security notes

- Passcodes are stored as salted hashes. Sign-ins use signed tokens that expire after 45 days, and changing a passcode signs everyone out.
- After 8 wrong passcode attempts, sign-in is locked for 15 minutes.
- Receipt files are shared as "anyone with the link can view" so OT members can open them from the site. If your Google account doesn't allow link sharing, receipts are still saved, but only the account owner can open them.
- The owner of the master Google account can see everything in Drive. That's another reason to use a club account.

## Files

| Path | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | The website (no build step, no dependencies) |
| `config.js` | Where the backend URL goes |
| `demo.js` | In-browser stand-in for the backend, used in demo mode |
| `backend/Code.gs`, `backend/appsscript.json` | The Google Apps Script backend |
| `tests/` | `node tests/backend.test.js` runs the backend against a mock of Google's services. `tests/ui.test.js` clicks through the site in headless Chrome (needs Playwright) |
