const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const port = Number(process.env.PORT || 8000);
const dataFile = path.join(__dirname, 'qa-poc-data.json');
const sessions = new Set();
const seedTasks = [
  { id: 'seed-1', title: 'Check sample order', owner: 'QA Tester', priority: 'Medium', status: 'Open' },
  { id: 'seed-2', title: 'Review test data', owner: 'QA Tester', priority: 'Low', status: 'In Progress' }
];

function readTasks() {
  try {
    const value = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    return Array.isArray(value) ? value : [...seedTasks];
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read task data:', error.message);
    return [...seedTasks];
  }
}

let tasks = readTasks();
function saveTasks() {
  fs.writeFileSync(dataFile, JSON.stringify(tasks, null, 2));
}
function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 16384) {
        reject(new Error('Request body is too large.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new Error('Request body must be valid JSON.')); }
    });
    req.on('error', reject);
  });
}
function sessionId(req) {
  const cookieHeader = req.headers.cookie || '';
  const entry = cookieHeader.split(';').map(value => value.trim()).find(value => value.startsWith('qa_poc_session='));
  return entry ? decodeURIComponent(entry.slice('qa_poc_session='.length)) : '';
}
function requireLogin(req, res) {
  if (sessions.has(sessionId(req))) return true;
  send(res, 401, { error: 'Please sign in.' });
  return false;
}
function validText(value, min, max) {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return send(res, 200, { status: 'ok', service: 'qa-poc-api' });
    }
    if (req.method === 'POST' && url.pathname === '/api/login') {
      const body = await readBody(req);
      if (body.email !== 'qa@example.test' || body.password !== 'Demo123!') {
        return send(res, 401, { error: 'Email or password is incorrect.' });
      }
      const id = randomUUID();
      sessions.add(id);
      return send(res, 200, { message: 'Signed in.' }, {
        'Set-Cookie': `qa_poc_session=${encodeURIComponent(id)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800`
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/logout') {
      sessions.delete(sessionId(req));
      return send(res, 200, { message: 'Signed out.' }, {
        'Set-Cookie': 'qa_poc_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'
      });
    }
    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Method not allowed');
      }
      const requested = url.pathname === '/' ? '/index.html' : url.pathname;
      const safePath = path.resolve(__dirname, `.${requested}`);
      if (!safePath.startsWith(`${path.resolve(__dirname)}${path.sep}`)) {
        res.writeHead(403); return res.end('Forbidden');
      }
      fs.readFile(safePath, (error, content) => {
        if (error) { res.writeHead(404); return res.end('Not found'); }
        const type = safePath.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : content);
      });
      return;
    }
    if (!requireLogin(req, res)) return;
    if (req.method === 'GET' && url.pathname === '/api/tasks') {
      return send(res, 200, { tasks });
    }
    if (req.method === 'POST' && url.pathname === '/api/tasks') {
      const body = await readBody(req);
      if (!validText(body.title, 3, 80)) return send(res, 400, { error: 'Task name must be 3 to 80 characters.' });
      if (!validText(body.owner, 1, 40)) return send(res, 400, { error: 'Owner is required and must be 40 characters or fewer.' });
      if (!['Low', 'Medium', 'High'].includes(body.priority)) return send(res, 400, { error: 'Priority must be Low, Medium, or High.' });
      const task = { id: randomUUID(), title: body.title.trim(), owner: body.owner.trim(), priority: body.priority, status: 'Open' };
      tasks.push(task); saveTasks();
      return send(res, 201, { task });
    }
    if (req.method === 'POST' && url.pathname === '/api/reset') {
      tasks = [...seedTasks]; saveTasks();
      return send(res, 200, { tasks });
    }
    const taskRoute = url.pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (taskRoute && req.method === 'PATCH') {
      const body = await readBody(req);
      const task = tasks.find(item => item.id === taskRoute[1]);
      if (!task) return send(res, 404, { error: 'Task not found.' });
      if (Object.hasOwn(body, 'title')) {
        if (!validText(body.title, 3, 80)) return send(res, 400, { error: 'Task name must be 3 to 80 characters.' });
        task.title = body.title.trim();
      }
      if (Object.hasOwn(body, 'status')) {
        if (!['Open', 'In Progress', 'Done'].includes(body.status)) return send(res, 400, { error: 'Status must be Open, In Progress, or Done.' });
        task.status = body.status;
      }
      saveTasks();
      return send(res, 200, { task });
    }
    if (taskRoute && req.method === 'DELETE') {
      const before = tasks.length;
      tasks = tasks.filter(item => item.id !== taskRoute[1]);
      if (tasks.length === before) return send(res, 404, { error: 'Task not found.' });
      saveTasks();
      return send(res, 200, { message: 'Task deleted.' });
    }
    return send(res, 404, { error: 'API route not found.' });
  } catch (error) {
    const status = error.message === 'Request body is too large.' ? 413 : 400;
    return send(res, status, { error: error.message || 'Request failed.' });
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`QA POC app and API running at http://localhost:${port}`);
});
