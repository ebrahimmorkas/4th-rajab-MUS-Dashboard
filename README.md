# 4th Rajab MUS Follow-up Dashboard

Shows which jamaats have submitted the Google Form, grouped by jamiat, so each
jamiat coordinator only calls the jamaats that are still missing.

## Run locally
```
npm run install:all
npm run dev            # API on :5000, dashboard on http://localhost:5173
```

## Production
```
npm run build          # builds the React app into client/dist
npm start              # Express serves the API and the dashboard on PORT
```

Settings live in `server/.env` (copy from `server/.env.example`).
Only the jamiat, jamaat and timestamp columns are sent to the browser.

## Follow-up page (`/follow-up`)
- **Not filled yet**: every jamaat in `server/src/jamaat-list.js` with no submission.
  That list was copied from the form's "Jamaat (<JAMIAT>)" dropdowns. Update it if the form's jamaats change.
- **Filled, no pictures**: no picture in any submission (picture questions are the columns holding
  Google Drive links). Jamaats whose latest submission answered No to every Yes/No question are left out.
