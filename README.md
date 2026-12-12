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
