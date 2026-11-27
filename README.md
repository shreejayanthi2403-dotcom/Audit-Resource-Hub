# Audit Resource Hub

A web app for an audit firm that replaces the audit allocation Excel tracker. It shows:

- **Partner Dashboard**: audit counts, who is free today, who frees up in 7, 15 or 30 days, audits nearing their end date, utilisation, and charts by Leader, Article and industry
- **Audit Allocation Register**: every audit with its team, dates, staffing (required vs allocated), extensions, planned vs actual dates and full change history
- **Leaders and Articles**: availability worked out from each person's audits, leave and training, with the expected release date and the actual release date (once one is recorded)
- **Availability & Calendar**: pick any date to see which Leaders and Articles are free, plus a Gantt view
- **Future Planning**: enter a new audit's dates, see who fits, and reserve people tentatively, then confirm later
- **Daily Activity**: every Leader and Article records their daily work, with several entries a day allowed. The Partner sees all of it.
- **Partner Reports**: Leader-wise, Article-wise, daily consolidated, and weekly or monthly reports, with filters and Excel/PDF download
- **Users & Logins**: logins for Partner, Leader and Article roles, plus **View as** to show a Leader's or Article's screen during a demo
- **Import & Data**: import the existing Excel tracker, back up and restore the data, and see the audit trail of every change

It is a static web app, so it needs no server and runs free on **GitHub Pages**. All data is saved in the browser, so it stays after you refresh or close the page.

---

## Put it on GitHub Pages (no coding needed)

1. Sign in to GitHub and click **New repository**. Name it `audit-resource-hub` and choose **Public**. GitHub Pages is free for public repos. Your client data is **not** stored in the repo; see "Where is the data?" below.
2. On the new repo page, click **uploading an existing file**. Drag **everything inside this folder** onto the page (`docs`, `src`, `index.html`, `package.json` and so on), then click **Commit changes**.
   - Make sure the `docs` folder is uploaded. It contains the ready-to-run app.
3. Go to **Settings → Pages**. Under *Build and deployment*, set **Source** to *Deploy from a branch*, **Branch** to `main`, and the folder to **`/docs`**. Click **Save**.
4. After about a minute, the page shows your link: `https://<your-username>.github.io/audit-resource-hub/`

## First use

1. Open the link and sign in with **partner / partner123**. Change this password under **Users & Logins**.
2. Go to **Import & Data**, choose your allocation `.xlsx` file, check the preview, and click **Import**.
   - Rows the app could not fully understand are listed in the preview. Their text is still kept on the audit page, under "Article note from Excel".
3. Open the **Partner Dashboard**.
4. Optional: in **Users & Logins**, click **Create logins for N people** to give every Leader and Article a login.
   During a demo, use **View as** to show what a Leader or Article sees.

## Where is the data?

- In the **browser** (localStorage) on the computer where you use the app. It is not stored on GitHub, so the Excel and client names never go into the repo.
- Each browser has its own copy. To move the data to another computer, use **Import & Data → Download backup**, then **Restore backup** on the other computer.
- Clearing the browser's site data deletes it, so download a backup now and then.

> For real multi-user use, where everyone in the office shares the same data, the data layer (`src/lib/store.js`) can be connected to a shared database such as Supabase or Firebase. The screens stay the same.

## Excel format it reads

The first sheet must have a header row with these columns. They can be in any order, and the names are matched loosely:

| Audits | Listed/ unlisted | Industry | Leaders | Ongoing/New Audit | Start Date | End date | No of Articles | Articles required | Remarks |

- Names are split on `,` `&` `and` and new lines. A name listed twice is added once.
- "Ongoing" sets the status to Ongoing. Text like "To be planned in Dec" sets it to Planned, and the original text is kept as a status note.
- "Monthly" in the date columns marks the audit as recurring. A person on a recurring audit is shown as **Partially Available**.
- Importing again updates audits with the same name and adds any new people. It never deletes anything.

## Availability rules

| Situation | Status |
|---|---|
| On leave or training that day | On Leave |
| On a dated audit that day | Allocated (a person can be on more than one audit) |
| Only on recurring work (e.g. monthly) | Partially Available |
| Only tentatively reserved for an audit on that day | Reserved for Upcoming Audit |
| Otherwise | Available |

- Planned end dates give the **expected release** date. The **actual release** date is set only when you click *Release* or *Mark completed*.
- Extending an audit moves the end date for everyone on it. A person can also be given their own from/to dates.
- Audits On Hold, and audits with no dates yet, do not block anyone. Audits with no dates are listed as upcoming commitments.

## Change the code (optional, for developers)

```bash
npm install
npm run dev      # local development at http://localhost:5173
npm run build    # rebuilds the app into /docs; commit /docs to update GitHub Pages
```

Built with React and Vite. It uses ExcelJS for Excel import and export, and jsPDF for PDFs.

| Folder | What's inside |
|---|---|
| `src/pages` | One file per screen |
| `src/lib/store.js` | Data storage, every change and the audit trail |
| `src/lib/availability.js` | Availability calculation |
| `src/lib/importExcel.js` | Excel import |
| `src/lib/exporters.js` | Excel and PDF downloads |
