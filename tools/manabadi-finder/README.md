# Intermediate Result by Name (Local GUI)

This is a standalone local tool that fetches all paginated records from:

- `https://www.results.manabadi.co.in/2026/TS/Inter/1st-year/name/NameSearchI1.aspx?name=<query>&pageno=<n>`
- `https://www.results.manabadi.co.in/2026/TS/Inter/2nd-year/Name/NameSearchI2.aspx?name=<query>&pageno=<n>`

Then it lets you search instantly in one table.

## Run

From project root:

```powershell
node tools/manabadi-finder/server.js
```

Open:

- `http://127.0.0.1:8787`

## How to use

1. Select year (1st Year or 2nd Year).
2. Enter source query name.
3. Set max pages (example: `300`).
4. Click **Load All Pages**.
5. Use the two search boxes to filter by student name or hall ticket.

## Notes

- This tool keeps data in memory only (no file/database storage).
- It deduplicates rows by `hallTicket + name`.
- It stops when a page has no rows or only repeated rows.
