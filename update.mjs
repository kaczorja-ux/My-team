// Runs on GitHub every 30 minutes (no Claude, no cost).
// Reads feeds-list.json, fetches each RSS/Atom feed, and writes:
//   data/feeds.json  - newest headlines from each feed
//   data/scores.json - a backup copy of scores, used if live scores can't load
// Needs Node 20 or newer (the job uses 22) (GitHub provides it). No packages to install.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Sports = require('./sports.js');

const MAX_ITEMS = 12;           // headlines kept per feed
const MAX_AGE_DAYS = 10;        // drop items older than this
// A normal browser name; some sites (ESPN) send an empty reply to unknown ones.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function decode(s) {
  if (!s) return '';
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  s = s.replace(/<[^>]*>/g, ' ');
  s = s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
       .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
       .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'")
       .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  return s.replace(/\s+/g, ' ').trim();
}

function tag(block, name) {
  const re = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function atomLink(block) {
  const links = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map(m => m[1]);
  for (const attrs of links) {
    const rel = (attrs.match(/\brel=["']([^"']+)["']/i) || [])[1] || 'alternate';
    const href = (attrs.match(/\bhref=["']([^"']+)["']/i) || [])[1];
    if (href && rel === 'alternate') return href;
  }
  return '';
}

function cleanLink(raw) {
  let link = decode(raw).trim();
  try {
    const u = new URL(link);
    // Bing News wraps links; use the publisher's own address.
    if (/(^|\.)bing\.com$/i.test(u.hostname) && u.searchParams.get('url')) link = u.searchParams.get('url');
  } catch { return null; }
  return /^https?:\/\//i.test(link) ? link.replace(/^http:\/\//i, 'https://') : null;
}

export function parseFeed(xml) {
  const items = [];
  const isAtom = /<feed\b[^>]*xmlns=["']http:\/\/www\.w3\.org\/2005\/Atom/i.test(xml) && !/<rss\b/i.test(xml);
  const blocks = isAtom ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) : xml.match(/<item\b[\s\S]*?<\/item>/gi);
  const head = xml.split(/<item\b|<entry\b/i)[0];
  const feedLink = cleanLink(isAtom ? atomLink(head) : tag(head, 'link'));
  for (const b of blocks || []) {
    const title = decode(tag(b, 'title'));
    // Podcasts often have no item link: use the audio file, then the show's page.
    const enclosure = (b.match(/<enclosure\b[^>]*\burl=["']([^"']+)["']/i) || [])[1];
    const link = cleanLink(isAtom ? atomLink(b) : (tag(b, 'link') || tag(b, 'guid'))) || cleanLink(enclosure || '') || feedLink;
    const when = decode(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const date = when && !isNaN(Date.parse(when)) ? new Date(when).toISOString() : null;
    const source = decode(tag(b, 'News:Source') || tag(b, 'source'));
    if (title && link) items.push({ title, link, date, source: source || undefined });
  }
  return items;
}

async function fetchText(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' }, signal: ctl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } finally { clearTimeout(timer); }
}

// ESPN sends GitHub's servers an empty RSS reply, so ESPN feeds fall back to
// ESPN's own league news data (the same service the live scores use).
async function espnNews(paths) {
  const lists = await Promise.all(paths.map(async p => {
    const res = await fetch('https://site.api.espn.com/apis/site/v2/sports/' + p + '/news?limit=15', { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ESPN ' + p + ' news');
    const data = await res.json();
    return (data.articles || []).map(a => ({
      title: decode(a.headline || a.title || ''),
      link: cleanLink((a.links && a.links.web && a.links.web.href) || ''),
      date: a.published && !isNaN(Date.parse(a.published)) ? new Date(a.published).toISOString() : null
    })).filter(i => i.title && i.link);
  }));
  const seen = new Set();
  return lists.flat().filter(i => (seen.has(i.link) ? false : seen.add(i.link)));
}

async function buildFeeds() {
  const list = JSON.parse(await readFile(new URL('./feeds-list.json', import.meta.url), 'utf8')).feeds || [];
  const cutoff = Date.now() - MAX_AGE_DAYS * 86400000;
  const feeds = await Promise.all(list.map(async f => {
    try {
      let text = '', all = [];
      try { text = await fetchText(f.url); all = parseFeed(text); }
      catch (e) { if (!f.espn) throw e; }
      if (!all.length && f.espn) all = await espnNews([].concat(f.espn));
      all.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
      let items = all.filter(i => !i.date || Date.parse(i.date) >= cutoff).slice(0, MAX_ITEMS);
      // A quiet feed (like a podcast between seasons) still shows its newest 3.
      if (!items.length) items = all.slice(0, 3);
      console.log('ok   ', items.length, f.name);
      if (!all.length) console.log('      (no items found; start of reply: ' + JSON.stringify(text.slice(0, 300)) + ')');
      return { name: f.name, teams: f.teams || [], pinned: !!f.pinned, ok: true, items };
    } catch (e) {
      console.log('FAIL ', f.name, '-', e.message);
      return { name: f.name, teams: f.teams || [], pinned: !!f.pinned, ok: false, error: e.message, items: [] };
    }
  }));
  return { updated: new Date().toISOString(), feeds };
}

async function main() {
  await mkdir(new URL('./data/', import.meta.url), { recursive: true });
  const [feeds, teams] = await Promise.all([buildFeeds(), Sports.loadAll(fetch)]);
  await writeFile(new URL('./data/feeds.json', import.meta.url), JSON.stringify(feeds, null, 1));
  await writeFile(new URL('./data/scores.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), teams }, null, 1));
  teams.forEach(t => console.log('team ', t.status.padEnd(8), t.name, t.error ? '- ' + t.error : ''));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  main().catch(e => { console.error(e); process.exit(1); });
}
