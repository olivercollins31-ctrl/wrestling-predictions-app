/*
 * Simple JSON-based backend for the wrestling predictions app.
 *
 * This server uses only built-in Node.js modules so it can be run
 * without installing any third‑party dependencies. It serves
 * RESTful endpoints for registering users, authenticating, creating
 * events and matches, recording predictions, entering results and
 * viewing leaderboards. It also serves a static frontend from the
 * `public` directory.
 *
 * Data is stored in a single JSON file on disk. On startup the
 * entire file is loaded into memory. After any write operation the
 * file is overwritten with the new content. This approach is
 * sufficient for a small user base but would need improvement for
 * larger deployments.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Path to the JSON data file
const DATA_FILE = path.join(__dirname, 'data.json');

// In-memory store of data loaded from DATA_FILE
let db = {
  users: [],
  events: [],
  predictions: [],
};

// In-memory session store. Key: token, Value: userId
const sessions = {};

// Utility: read the JSON database from disk
function loadData() {
  try {
    const content = fs.readFileSync(DATA_FILE, 'utf8');
    db = JSON.parse(content);
    // Ensure necessary arrays exist
    db.users = db.users || [];
    db.events = db.events || [];
    db.predictions = db.predictions || [];
  } catch (err) {
    // If the file doesn't exist or is invalid, start fresh
    console.warn('Starting with empty data store:', err.message);
    db = { users: [], events: [], predictions: [] };
    saveData();
  }
}

// Utility: write the JSON database to disk
function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

// Utility: generate a salted password hash using SHA‑256
function hashPassword(password, salt) {
  return crypto.createHash('sha256').update(password + salt).digest('hex');
}

// Utility: generate a random string for salts and session tokens
function randomString(length = 32) {
  return crypto.randomBytes(length).toString('hex');
}

// Helper to parse request body into JSON
function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      // To prevent huge payloads, limit to 1MB
      if (body.length > 1e6) {
        req.connection.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        const data = JSON.parse(body);
        resolve(data);
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
  });
}

// Helper to send JSON responses
function sendJson(res, statusCode, data) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(payload);
}

// Helper to send plain/text or html responses (for static files)
function sendFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
    };
    const mime = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(content);
  });
}

// Middleware: authenticate based on Authorization header
function authenticate(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  const token = parts[1];
  const userId = sessions[token];
  if (!userId) return null;
  const user = db.users.find(u => u.id === userId);
  return user || null;
}

// Endpoint handlers
async function handleRegister(req, res) {
  try {
    const body = await parseRequestBody(req);
    const { username, password } = body;
    if (!username || !password) {
      return sendJson(res, 400, { error: 'Username and password required' });
    }
    const existing = db.users.find(u => u.username === username);
    if (existing) {
      return sendJson(res, 400, { error: 'Username already exists' });
    }
    const salt = randomString(16);
    const passwordHash = hashPassword(password, salt);
    const newUser = {
      id: db.users.length > 0 ? Math.max(...db.users.map(u => u.id)) + 1 : 1,
      username,
      salt,
      passwordHash,
      role: 'user',
      points: {},
    };
    db.users.push(newUser);
    saveData();
    return sendJson(res, 201, { message: 'Registration successful' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
}

async function handleLogin(req, res) {
  try {
    const body = await parseRequestBody(req);
    const { username, password } = body;
    if (!username || !password) {
      return sendJson(res, 400, { error: 'Username and password required' });
    }
    const user = db.users.find(u => u.username === username);
    if (!user) {
      return sendJson(res, 401, { error: 'Invalid credentials' });
    }
    const hashed = hashPassword(password, user.salt);
    if (hashed !== user.passwordHash) {
      return sendJson(res, 401, { error: 'Invalid credentials' });
    }
    // Generate session token
    const token = randomString(16);
    sessions[token] = user.id;
    return sendJson(res, 200, { token, user: { id: user.id, username: user.username, role: user.role } });
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
}

async function handleCreateEvent(req, res, currentUser) {
  if (!currentUser || currentUser.role !== 'admin') {
    return sendJson(res, 403, { error: 'Admin privileges required' });
  }
  try {
    const body = await parseRequestBody(req);
    const { name, date } = body;
    if (!name || !date) {
      return sendJson(res, 400, { error: 'Name and date required' });
    }
    const newEvent = {
      id: db.events.length > 0 ? Math.max(...db.events.map(e => e.id)) + 1 : 1,
      name,
      date,
      matches: [],
    };
    db.events.push(newEvent);
    saveData();
    return sendJson(res, 201, newEvent);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
}

async function handleCreateMatch(req, res, currentUser, eventId) {
  if (!currentUser || currentUser.role !== 'admin') {
    return sendJson(res, 403, { error: 'Admin privileges required' });
  }
  const event = db.events.find(e => e.id === eventId);
  if (!event) {
    return sendJson(res, 404, { error: 'Event not found' });
  }
  try {
    const body = await parseRequestBody(req);
    const { title, participants } = body;
    if (!title || !participants || !Array.isArray(participants) || participants.length < 2) {
      return sendJson(res, 400, { error: 'Title and at least two participants required' });
    }
    const newMatch = {
      id: event.matches.length > 0 ? Math.max(...event.matches.map(m => m.id)) + 1 : 1,
      title,
      participants,
      result: null,
    };
    event.matches.push(newMatch);
    saveData();
    return sendJson(res, 201, newMatch);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
}

async function handleListEvents(req, res) {
  // Return events without predictions or sensitive data
  const sanitized = db.events.map(e => ({ id: e.id, name: e.name, date: e.date, matches: e.matches.map(m => ({ id: m.id, title: m.title, participants: m.participants, result: m.result })) }));
  return sendJson(res, 200, sanitized);
}

async function handleAddPredictions(req, res, currentUser, eventId) {
  if (!currentUser) {
    return sendJson(res, 401, { error: 'Authentication required' });
  }
  const event = db.events.find(e => e.id === eventId);
  if (!event) {
    return sendJson(res, 404, { error: 'Event not found' });
  }
  try {
    const body = await parseRequestBody(req);
    const { predictions } = body;
    if (!Array.isArray(predictions) || predictions.length === 0) {
      return sendJson(res, 400, { error: 'Predictions array required' });
    }
    predictions.forEach(pred => {
      const match = event.matches.find(m => m.id === pred.matchId);
      if (!match) {
        throw new Error(`Match with id ${pred.matchId} not found`);
      }
      // Remove any existing prediction for this user/event/match
      db.predictions = db.predictions.filter(p => !(p.userId === currentUser.id && p.eventId === eventId && p.matchId === pred.matchId));
      db.predictions.push({
        id: db.predictions.length > 0 ? Math.max(...db.predictions.map(p => p.id)) + 1 : 1,
        eventId,
        matchId: pred.matchId,
        userId: currentUser.id,
        prediction: pred.prediction,
      });
    });
    saveData();
    return sendJson(res, 201, { message: 'Predictions saved' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
}

async function handleSetResult(req, res, currentUser, eventId, matchId) {
  if (!currentUser || currentUser.role !== 'admin') {
    return sendJson(res, 403, { error: 'Admin privileges required' });
  }
  const event = db.events.find(e => e.id === eventId);
  if (!event) {
    return sendJson(res, 404, { error: 'Event not found' });
  }
  const match = event.matches.find(m => m.id === matchId);
  if (!match) {
    return sendJson(res, 404, { error: 'Match not found' });
  }
  try {
    const body = await parseRequestBody(req);
    const { result } = body;
    if (!result || !match.participants.includes(result)) {
      return sendJson(res, 400, { error: 'Result must be one of the participants' });
    }
    match.result = result;
    saveData();
    // Update points for all predictions for this match
    db.users.forEach(u => {
      if (!u.points) u.points = {};
      const userPred = db.predictions.find(p => p.userId === u.id && p.eventId === eventId && p.matchId === matchId);
      if (userPred) {
        const correct = userPred.prediction === result;
        if (!u.points[eventId]) u.points[eventId] = 0;
        if (correct) u.points[eventId] += 1;
      }
    });
    saveData();
    return sendJson(res, 200, match);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
}

async function handleScoreboard(req, res, eventId) {
  const event = db.events.find(e => e.id === eventId);
  if (!event) {
    return sendJson(res, 404, { error: 'Event not found' });
  }
  // Compute scoreboard: list users with points for this event sorted descending
  const scores = db.users.map(u => ({ username: u.username, points: u.points && u.points[eventId] ? u.points[eventId] : 0 }));
  scores.sort((a, b) => b.points - a.points);
  return sendJson(res, 200, { event: { id: event.id, name: event.name }, scores });
}

// Main request handler
async function requestHandler(req, res) {
  const { method, url } = req;
  const parsedUrl = new URL(url, 'http://localhost');
  const pathname = parsedUrl.pathname;

  // Handle CORS preflight requests
  if (method === 'OPTIONS') {
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    return res.end();
  }

  // API endpoints prefix
  if (pathname.startsWith('/api')) {
    const segments = pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
    const currentUser = authenticate(req);

    // Route: POST /api/register
    if (method === 'POST' && segments.length === 1 && segments[0] === 'register') {
      return await handleRegister(req, res);
    }
    // Route: POST /api/login
    if (method === 'POST' && segments.length === 1 && segments[0] === 'login') {
      return await handleLogin(req, res);
    }
    // Route: GET /api/events
    if (method === 'GET' && segments.length === 1 && segments[0] === 'events') {
      return await handleListEvents(req, res);
    }
    // Route: POST /api/events
    if (method === 'POST' && segments.length === 1 && segments[0] === 'events') {
      return await handleCreateEvent(req, res, currentUser);
    }
    // Routes with eventId
    if (segments.length >= 2) {
      const eventId = parseInt(segments[1], 10);
      if (isNaN(eventId)) {
        return sendJson(res, 400, { error: 'Invalid event ID' });
      }
      // Route: POST /api/events/:eventId/matches
      if (method === 'POST' && segments[0] === 'events' && segments.length === 3 && segments[2] === 'matches') {
        return await handleCreateMatch(req, res, currentUser, eventId);
      }
      // Route: POST /api/events/:eventId/predictions
      if (method === 'POST' && segments[0] === 'events' && segments.length === 3 && segments[2] === 'predictions') {
        return await handleAddPredictions(req, res, currentUser, eventId);
      }
      // Route: POST /api/events/:eventId/results/:matchId
      // URL segments: ['events', ':eventId', 'results', ':matchId']
      if (
        method === 'POST' &&
        segments[0] === 'events' &&
        segments.length === 4 &&
        segments[2] === 'results'
      ) {
        const matchId = parseInt(segments[3], 10);
        if (isNaN(matchId)) {
          return sendJson(res, 400, { error: 'Invalid match ID' });
        }
        return await handleSetResult(req, res, currentUser, eventId, matchId);
      }
      // Route: GET /api/events/:eventId/scoreboard
      if (method === 'GET' && segments[0] === 'events' && segments.length === 3 && segments[2] === 'scoreboard') {
        return await handleScoreboard(req, res, eventId);
      }
    }
    // Unknown API route
    return sendJson(res, 404, { error: 'API endpoint not found' });
  }

  // Serve static files from the public folder
  let filePath = path.join(__dirname, 'public', pathname);
  if (pathname === '/' || pathname === '') {
    filePath = path.join(__dirname, 'public', 'index.html');
  }
  sendFile(res, filePath);
}

// Initialise data and start server
loadData();
const PORT = process.env.PORT || 3000;
const server = http.createServer((req, res) => {
  requestHandler(req, res);
});
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});