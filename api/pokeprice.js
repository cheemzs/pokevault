// api/pokeprice.js
// ─────────────────────────────────────────────────────────────────────────
//  Vercel Serverless Function — PokéPrice Pro secure proxy
//
//  Handles two actions via query param:
//    ?action=search&name=<name>&set=<set>   → forward to /api/search
//    ?action=card&id=<id>                   → forward to /api/card/:id
//
//  The POKEPRICE_KEY env var is only ever read here, server-side.
//  It is never sent to the browser.
// ─────────────────────────────────────────────────────────────────────────

export default async function handler(req, res) {
  // Only allow GET requests
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.POKEPRICE_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'Price API is not configured on the server.' });
  }

  const { action, name, set, id } = req.query;

  // ── Route: card search ──────────────────────────────────────────
  if (action === 'search') {
    if (!name) {
      return res.status(400).json({ error: 'Missing required query param: name' });
    }

    const params = new URLSearchParams({ name: name.trim() });
    if (set && set.trim()) params.set('set', set.trim());

    const upstreamUrl = `https://www.pokeprice.io/api/search?${params.toString()}`;

    try {
      const upstream = await fetch(upstreamUrl, {
        headers: {
          'X-Api-Key': apiKey,
          'Accept':    'application/json',
        },
      });

      if (!upstream.ok) {
        const errText = await upstream.text();
        console.error(`[pokeprice] search error ${upstream.status}:`, errText);
        return res.status(upstream.status).json({ error: 'PokéPrice API returned an error' });
      }

      const data = await upstream.json();
      // Cache for 10 minutes at the CDN edge
      res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=120');
      return res.status(200).json(data);
    } catch (err) {
      console.error('[pokeprice] search fetch failed:', err);
      return res.status(500).json({ error: 'Failed to reach the PokéPrice API' });
    }
  }

  // ── Route: single card by ID ────────────────────────────────────
  if (action === 'card') {
    if (!id) {
      return res.status(400).json({ error: 'Missing required query param: id' });
    }

    const upstreamUrl = `https://www.pokeprice.io/api/card/${encodeURIComponent(id.trim())}`;

    try {
      const upstream = await fetch(upstreamUrl, {
        headers: {
          'X-Api-Key': apiKey,
          'Accept':    'application/json',
        },
      });

      if (!upstream.ok) {
        const errText = await upstream.text();
        console.error(`[pokeprice] card error ${upstream.status}:`, errText);
        return res.status(upstream.status).json({ error: 'PokéPrice API returned an error' });
      }

      const data = await upstream.json();
      res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=120');
      return res.status(200).json(data);
    } catch (err) {
      console.error('[pokeprice] card fetch failed:', err);
      return res.status(500).json({ error: 'Failed to reach the PokéPrice API' });
    }
  }

  // ── Unknown action ──────────────────────────────────────────────
  return res.status(400).json({ error: 'Missing or invalid action. Use action=search or action=card.' });
}
