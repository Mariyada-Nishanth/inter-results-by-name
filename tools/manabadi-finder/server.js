const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const HOST = '127.0.0.1';
const PORT = 8787;
const SEARCH_CONFIGS = {
  '1': {
    yearLabel: '1st Year',
    baseUrl: 'https://www.results.manabadi.co.in/2026/TS/Inter/1st-year/name/NameSearchI1.aspx',
    referer: 'https://www.results.manabadi.co.in/2026/TS/Inter/1st-year/name/TS-intermediate-1st-year-reg-exam-results-April-2026-Name.htm'
  },
  '2': {
    yearLabel: '2nd Year',
    baseUrl: 'https://www.results.manabadi.co.in/2026/TS/Inter/2nd-year/Name/NameSearchI2.aspx',
    referer: 'https://www.results.manabadi.co.in/2026/TS/Inter/2nd-year/Name/TS-Intermediate-2nd-Year-Regular-Exam-Results-April-2026-04042026.htm'
  }
};

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function sendFile(res, filePath, contentType) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

function decodeHtmlEntities(input) {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function parseRows(html) {
  const rows = [];
  const rowRegex = /<tr[^>]*>\s*<td[^>]*>(.*?)<\/td>\s*<td[^>]*>(.*?)<\/td>\s*<td[^>]*>.*?getResult\((\d+)\).*?<\/td>\s*<\/tr>/gis;

  let match;
  while ((match = rowRegex.exec(html)) !== null) {
    const name = decodeHtmlEntities(match[1]).replace(/<[^>]*>/g, '').trim().replace(/\s+/g, ' ');
    const hallTicket = decodeHtmlEntities(match[2]).replace(/<[^>]*>/g, '').trim();
    const resultId = match[3].trim();

    if (name && hallTicket) {
      rows.push({
        name,
        hallTicket,
        resultId
      });
    }
  }

  return rows;
}

async function fetchPage(name, pageNo, config) {
  const url = new URL(config.baseUrl);
  url.searchParams.set('name', name);
  url.searchParams.set('pageno', String(pageNo));

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'Accept': '*/*',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36',
      'Referer': config.referer
    }
  });

  const body = await response.text();
  return {
    status: response.status,
    body,
    rows: parseRows(body)
  };
}

async function fetchAllPages(name, maxPages = 200, year = '2') {
  const config = SEARCH_CONFIGS[year] || SEARCH_CONFIGS['2'];
  const all = [];
  const seen = new Set();
  let pagesFetched = 0;

  for (let page = 1; page <= maxPages; page += 1) {
    const pageData = await fetchPage(name, page, config);
    pagesFetched += 1;

    if (pageData.status !== 200) {
      throw new Error(`Request failed at page ${page} with status ${pageData.status}`);
    }

    const rows = pageData.rows;

    if (!rows.length) {
      break;
    }

    let newInPage = 0;
    for (const row of rows) {
      const key = `${row.hallTicket}|${row.name}`;
      if (!seen.has(key)) {
        seen.add(key);
        all.push(row);
        newInPage += 1;
      }
    }

    // Stop if page results are only repeats.
    if (newInPage === 0) {
      break;
    }

    // Small delay to avoid hammering the remote server.
    await new Promise((resolve) => setTimeout(resolve, 120));
  }

  return {
    query: name,
    year,
    yearLabel: config.yearLabel,
    total: all.length,
    pagesFetched,
    data: all
  };
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'GET' && reqUrl.pathname === '/') {
    const filePath = path.join(__dirname, 'public', 'index.html');
    sendFile(res, filePath, 'text/html; charset=utf-8');
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/search') {
    const name = (reqUrl.searchParams.get('name') || '').trim();
    const year = (reqUrl.searchParams.get('year') || '2').trim();
    const maxPagesRaw = reqUrl.searchParams.get('maxPages') || '200';
    const maxPages = Number.isFinite(Number(maxPagesRaw)) ? Math.min(Math.max(Number(maxPagesRaw), 1), 1000) : 200;

    if (!name) {
      sendJson(res, 400, { error: 'name is required' });
      return;
    }

    try {
      const result = await fetchAllPages(name, maxPages, year);
      sendJson(res, 200, result);
      return;
    } catch (err) {
      sendJson(res, 500, {
        error: 'Failed to fetch result pages',
        message: err instanceof Error ? err.message : 'Unknown error'
      });
      return;
    }
  }

  if (req.method === 'GET' && reqUrl.pathname === '/health') {
    sendJson(res, 200, { ok: true });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, HOST, () => {
  console.log(`Manabadi finder running at http://${HOST}:${PORT}`);
});
