/*
  Your teams and the code that reads their scores.
  Used by the page (in your browser) and by the 30-minute GitHub job.

  To add or remove a team, edit the TEAMS list below.
  - ESPN teams: "path" is sport/league, "id" is ESPN's team id
    (it's the number in the team's espn.com address).
  - Águilas uses MLB's free winter league data (sportId 17, team 667).
*/
(function (root) {
  const TEAMS = [
    { key: 'fcb',        name: 'FC Barcelona',          short: 'Barcelona',   league: 'La Liga',  src: 'espn', path: 'soccer/esp.1',                      id: '83',    color: '#A50044' },
    { key: 'aguilas',    name: 'Águilas Cibaeñas',      short: 'Águilas',     league: 'LIDOM',    src: 'mlb',  sportId: 17,                           id: 667,     color: '#FDB913' },
    { key: 'pistons',    name: 'Detroit Pistons',       short: 'Pistons',     league: 'NBA',      src: 'espn', path: 'basketball/nba',                    id: '8',     color: '#1D42BA' },
    { key: 'lakers',     name: 'Los Angeles Lakers',    short: 'Lakers',      league: 'NBA',      src: 'espn', path: 'basketball/nba',                    id: '13',    color: '#552583' },
    { key: 'lions',      name: 'Detroit Lions',         short: 'Lions',       league: 'NFL',      src: 'espn', path: 'football/nfl',                      id: '8',     color: '#0076B6' },
    { key: 'cowboys',    name: 'Dallas Cowboys',        short: 'Cowboys',     league: 'NFL',      src: 'espn', path: 'football/nfl',                      id: '6',     color: '#003594' },
    { key: 'toledo-fb',  name: 'Toledo football',       short: 'Toledo',      league: 'College football',   src: 'espn', path: 'football/college-football',        id: '2649', color: '#15397F' },
    { key: 'toledo-bb',  name: 'Toledo basketball',     short: 'Toledo',      league: 'College basketball', src: 'espn', path: 'basketball/mens-college-basketball', id: '2649', color: '#15397F' },
    { key: 'kent-fb',    name: 'Kent State football',   short: 'Kent State',  league: 'College football',   src: 'espn', path: 'football/college-football',        id: '2309', color: '#002664' },
    { key: 'kent-bb',    name: 'Kent State basketball', short: 'Kent State',  league: 'College basketball', src: 'espn', path: 'basketball/mens-college-basketball', id: '2309', color: '#002664' },
    { key: 'mich-fb',    name: 'Michigan football',     short: 'Michigan',    league: 'College football',   src: 'espn', path: 'football/college-football',        id: '130',  color: '#00274C' },
    { key: 'mich-bb',    name: 'Michigan basketball',   short: 'Michigan',    league: 'College basketball', src: 'espn', path: 'basketball/mens-college-basketball', id: '130',  color: '#00274C' },
    { key: 'tigers',     name: 'Detroit Tigers',        short: 'Tigers',      league: 'MLB',      src: 'espn', path: 'baseball/mlb',                      id: '6',     color: '#0C2340' },
    { key: 'austinfc',   name: 'Austin FC',             short: 'Austin FC',   league: 'MLS',      src: 'espn', path: 'soccer/usa.1',                      id: '20906', color: '#00B140' }
  ];

  // A team with no game in this many days counts as "off season".
  const OFF_SEASON_DAYS = 45;

  const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
  const MLB = 'https://statsapi.mlb.com/api/v1/';
  const DAY = 86400000;

  async function getJSON(url, fetchFn) {
    const res = await (fetchFn || fetch)(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
    return res.json();
  }

  function scoreText(s) {
    if (s == null) return null;
    if (typeof s === 'object') return s.displayValue != null ? String(s.displayValue) : (s.value != null ? String(s.value) : null);
    return String(s);
  }

  function safeLink(u) {
    return typeof u === 'string' && /^https:\/\//i.test(u) ? u : null;
  }

  // One ESPN event -> a game from this team's side.
  function espnGame(ev, teamId) {
    const c = ev && ev.competitions && ev.competitions[0];
    if (!c || !Array.isArray(c.competitors)) return null;
    const me = c.competitors.find(x => String(x.id) === String(teamId) || String(x.team && x.team.id) === String(teamId));
    if (!me) return null;
    const opp = c.competitors.find(x => x !== me) || {};
    const st = (c.status && c.status.type) || (ev.status && ev.status.type) || {};
    const b = (c.broadcasts && c.broadcasts[0]) || (c.geoBroadcasts && c.geoBroadcasts[0]) || null;
    let tv = null;
    if (b) tv = (b.media && (b.media.shortName || b.media.name)) || (Array.isArray(b.names) && b.names[0]) || null;
    const link = (ev.links || []).map(l => safeLink(l.href)).find(Boolean) || null;
    const ot = opp.team || {};
    // Some browsers (older Safari) need seconds in the time, e.g. 02:30Z -> 02:30:00Z.
    const date = typeof ev.date === 'string' ? ev.date.replace(/T(\d\d:\d\d)Z$/, 'T$1:00Z') : ev.date;
    return {
      date,
      state: st.state || 'pre',            // pre | in | post
      completed: !!st.completed,
      detail: st.shortDetail || st.detail || st.description || '',
      home: me.homeAway === 'home',
      opp: ot.shortDisplayName || ot.displayName || ot.name || 'TBD',
      oppAbbr: ot.abbreviation || '',
      my: scoreText(me.score),
      them: scoreText(opp.score),
      won: me.winner === true ? true : (opp.winner === true ? false : null),
      tv,
      link
    };
  }

  // One MLB Stats API game -> a game from this team's side.
  function mlbGame(g, teamId) {
    const home = g.teams && g.teams.home, away = g.teams && g.teams.away;
    if (!home || !away) return null;
    const isHome = home.team && home.team.id === teamId;
    const me = isHome ? home : away, opp = isHome ? away : home;
    const abs = g.status && g.status.abstractGameState;
    const state = abs === 'Live' ? 'in' : abs === 'Final' ? 'post' : 'pre';
    let detail = (g.status && g.status.detailedState) || '';
    if (state === 'in' && g.linescore && g.linescore.currentInningOrdinal) {
      detail = (g.linescore.inningHalf || '') + ' ' + g.linescore.currentInningOrdinal;
    }
    const tv = (g.broadcasts || []).filter(b => b.type === 'TV').map(b => b.name)[0] || null;
    return {
      date: g.gameDate,
      state,
      completed: state === 'post' && /final|completed/i.test(detail || 'final'),
      detail: detail.trim(),
      home: isHome,
      opp: (opp.team && opp.team.name) || 'TBD',
      oppAbbr: '',
      my: me.score != null ? String(me.score) : null,
      them: opp.score != null ? String(opp.score) : null,
      won: me.isWinner === true ? true : (opp.isWinner === true ? false : null),
      tv,
      link: g.gamePk ? 'https://www.mlb.com/gameday/' + g.gamePk : null,
      record: me.leagueRecord ? me.leagueRecord.wins + '-' + me.leagueRecord.losses : null
    };
  }

  function summarize(team, games, record, standing, now) {
    const t = now || Date.now();
    games = games.filter(Boolean);
    // Remove duplicates (same date) so nextEvent and schedule don't double up.
    const seen = new Set();
    games = games.filter(g => { const k = g.date + '|' + g.opp; if (seen.has(k)) return false; seen.add(k); return true; });
    games.sort((a, b) => new Date(a.date) - new Date(b.date));
    const live = games.find(g => g.state === 'in') || null;
    const done = games.filter(g => g.state === 'post');
    const last = done.length ? done[done.length - 1] : null;
    const next = games.find(g => g.state === 'pre' && new Date(g.date).getTime() > t - 6 * 3600000 && g !== live) || null;
    let status = 'off';
    if (live) status = 'live';
    else if (next && new Date(next.date).getTime() - t < OFF_SEASON_DAYS * DAY) status = 'upcoming';
    else if (last && t - new Date(last.date).getTime() < 3 * DAY) status = 'upcoming';
    return {
      key: team.key, name: team.name, short: team.short, league: team.league, color: team.color,
      record: record || null, standing: standing || null,
      status, live, last, next,
      fetched: new Date(t).toISOString()
    };
  }

  async function loadEspn(team, fetchFn, now) {
    const base = ESPN + team.path + '/teams/' + team.id;
    // In football's bowl and playoff weeks ESPN's schedule shows only postseason
    // games, so also ask for the regular season to keep the last result.
    const extra = team.path.indexOf('football/') === 0 ? [getJSON(base + '/schedule?seasontype=2', fetchFn)] : [];
    const [info, sched, ...more] = await Promise.allSettled([getJSON(base, fetchFn), getJSON(base + '/schedule', fetchFn)].concat(extra));
    if (info.status !== 'fulfilled' && sched.status !== 'fulfilled') throw info.reason || sched.reason;
    const t = info.status === 'fulfilled' ? info.value.team || {} : {};
    const games = [];
    (t.nextEvent || []).forEach(ev => games.push(espnGame(ev, team.id)));
    [sched].concat(more).forEach(r => { if (r.status === 'fulfilled') (r.value.events || []).forEach(ev => games.push(espnGame(ev, team.id))); });
    const rec = t.record && t.record.items && t.record.items[0] && t.record.items[0].summary;
    return summarize(team, games, rec, t.standingSummary, now);
  }

  function ymd(d) { return new Date(d).toISOString().slice(0, 10); }

  async function loadMlb(team, fetchFn, now) {
    const t = now || Date.now();
    const url = MLB + 'schedule?sportId=' + team.sportId + '&teamId=' + team.id +
      '&startDate=' + ymd(t - 21 * DAY) + '&endDate=' + ymd(t + 60 * DAY) + '&hydrate=linescore,broadcasts';
    const data = await getJSON(url, fetchFn);
    const games = [];
    (data.dates || []).forEach(d => (d.games || []).forEach(g => games.push(mlbGame(g, team.id))));
    const withRec = games.filter(g => g && g.record).pop();
    return summarize(team, games, withRec ? withRec.record : null, null, t);
  }

  async function loadTeam(team, fetchFn, now) {
    return team.src === 'mlb' ? loadMlb(team, fetchFn, now) : loadEspn(team, fetchFn, now);
  }

  async function loadAll(fetchFn, now) {
    const out = await Promise.all(TEAMS.map(async team => {
      try { return await loadTeam(team, fetchFn, now); }
      catch (e) { return { key: team.key, name: team.name, short: team.short, league: team.league, color: team.color, status: 'error', error: String(e && e.message || e) }; }
    }));
    return out;
  }

  const api = { TEAMS, loadAll, loadTeam, espnGame, mlbGame, summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sports = api;
})(typeof window !== 'undefined' ? window : globalThis);
