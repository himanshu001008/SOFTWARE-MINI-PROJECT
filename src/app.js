import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConfig } from './config.js';
import { openDatabase, SAFETY_TIERS } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createLogger } from './utils/logger.js';
import { AppError } from './utils/errors.js';
import {
  clearSessionCookie,
  formatSessionCookie,
  parseCookies,
  readJsonBody,
  sendJson,
} from './utils/http.js';
import {
  getUserFromToken,
  listUsersWithCertifications,
  loginUser,
  logoutUser,
  registerStudent,
  upsertCertification,
} from './services/authService.js';
import {
  createInstrument,
  getInstrumentDetail,
  listInstruments,
  updateInstrument,
} from './services/instrumentService.js';
import {
  cancelBooking,
  createBooking,
  listBookings,
  transitionBookingStatus,
} from './services/bookingService.js';
import {
  createFaultReport,
  listFaultReports,
  updateFaultReport,
} from './services/faultService.js';
import { getAnalyticsSummary } from './services/analyticsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function requireAuth(user) {
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Please sign in to perform this action.');
  }
  return user;
}

export function createPulseLabApp(overrides = {}) {
  const config = getConfig(overrides);
  const logger = createLogger(config.logLevel);
  const db = openDatabase(config.dbPath);

  if (overrides.seed !== false) {
    const seedRes = seedDatabase(db);
    if (seedRes.seeded) {
      logger.info('Seeded fictional PulseLab demo dataset');
    }
  }

  if (config.usingFallbackSecret && config.nodeEnv !== 'test') {
    logger.warn('Using ephemeral development SESSION_SECRET; configure .env for persistent sessions');
  }

  const isProd = config.nodeEnv === 'production';

  async function handleApi(req, res, url, currentUser, rawToken) {
    const pathname = url.pathname;
    const method = req.method;

    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      const counts = db.prepare('SELECT COUNT(*) AS count FROM instruments').get();
      return sendJson(res, 200, {
        status: 'ok',
        service: 'PulseLab',
        instrumentsCount: counts.count,
        timestamp: new Date().toISOString(),
      });
    }

    // Public catalog metadata
    if (method === 'GET' && pathname === '/api/meta') {
      return sendJson(res, 200, {
        safetyTiers: SAFETY_TIERS,
        categories: ['Electronics', 'Fabrication', 'Computing', 'Chemistry & Bio', 'Optics'],
      });
    }

    // Auth endpoints
    if (method === 'GET' && pathname === '/api/auth/me') {
      return sendJson(res, 200, { user: currentUser });
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const { user, rawToken: nextToken } = registerStudent(db, body, config);
      return sendJson(
        res,
        201,
        { user },
        {
          'Set-Cookie': formatSessionCookie(
            nextToken,
            config.sessionTtlHours * 3600,
            isProd
          ),
        }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const { user, rawToken: nextToken } = loginUser(db, body, config);
      return sendJson(
        res,
        200,
        { user },
        {
          'Set-Cookie': formatSessionCookie(
            nextToken,
            config.sessionTtlHours * 3600,
            isProd
          ),
        }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      logoutUser(db, rawToken, config);
      return sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': clearSessionCookie(isProd) }
      );
    }

    // Instruments
    if (method === 'GET' && pathname === '/api/instruments') {
      const items = listInstruments(db, {
        search: url.searchParams.get('search'),
        category: url.searchParams.get('category'),
        status: url.searchParams.get('status'),
      });
      return sendJson(res, 200, { instruments: items });
    }

    const instDetailMatch = pathname.match(/^\/api\/instruments\/(\d+)$/);
    if (method === 'GET' && instDetailMatch) {
      const detail = getInstrumentDetail(
        db,
        instDetailMatch[1],
        url.searchParams.get('date')
      );
      return sendJson(res, 200, detail);
    }

    if (method === 'POST' && pathname === '/api/instruments') {
      const user = requireAuth(currentUser);
      const body = await readJsonBody(req);
      const created = createInstrument(db, user, body);
      return sendJson(res, 201, { instrument: created });
    }

    if (method === 'PATCH' && instDetailMatch) {
      const user = requireAuth(currentUser);
      const body = await readJsonBody(req);
      const updated = updateInstrument(db, user, instDetailMatch[1], body);
      return sendJson(res, 200, { instrument: updated });
    }

    // Bookings
    if (method === 'GET' && pathname === '/api/bookings') {
      const user = requireAuth(currentUser);
      const bookings = listBookings(db, user, {
        scope: url.searchParams.get('scope'),
        status: url.searchParams.get('status'),
      });
      return sendJson(res, 200, { bookings });
    }

    if (method === 'POST' && pathname === '/api/bookings') {
      const user = requireAuth(currentUser);
      const body = await readJsonBody(req);
      const booking = createBooking(db, user, body);
      return sendJson(res, 201, { booking });
    }

    const bookingCancelMatch = pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
    if (method === 'POST' && bookingCancelMatch) {
      const user = requireAuth(currentUser);
      const body = await readJsonBody(req);
      const booking = cancelBooking(db, user, bookingCancelMatch[1], body);
      return sendJson(res, 200, { booking });
    }

    const bookingStatusMatch = pathname.match(/^\/api\/bookings\/(\d+)\/status$/);
    if (method === 'PATCH' && bookingStatusMatch) {
      const user = requireAuth(currentUser);
      const body = await readJsonBody(req);
      const booking = transitionBookingStatus(
        db,
        user,
        bookingStatusMatch[1],
        String(body.status ?? '')
      );
      return sendJson(res, 200, { booking });
    }

    // Fault reports
    if (method === 'GET' && pathname === '/api/faults') {
      const faults = listFaultReports(db, {
        status: url.searchParams.get('status'),
        severity: url.searchParams.get('severity'),
      });
      return sendJson(res, 200, { faults });
    }

    if (method === 'POST' && pathname === '/api/faults') {
      const user = requireAuth(currentUser);
      const body = await readJsonBody(req);
      const fault = createFaultReport(db, user, body);
      return sendJson(res, 201, { fault });
    }

    const faultMatch = pathname.match(/^\/api\/faults\/(\d+)$/);
    if (method === 'PATCH' && faultMatch) {
      const user = requireAuth(currentUser);
      const body = await readJsonBody(req);
      const fault = updateFaultReport(db, user, faultMatch[1], body);
      return sendJson(res, 200, { fault });
    }

    // Users & Safety Certifications (technician workspace)
    if (method === 'GET' && pathname === '/api/users') {
      const user = requireAuth(currentUser);
      if (user.role !== 'technician') {
        throw new AppError(403, 'FORBIDDEN', 'Only lab technicians can view user rosters.');
      }
      return sendJson(res, 200, { users: listUsersWithCertifications(db) });
    }

    if (method === 'POST' && pathname === '/api/certifications') {
      const user = requireAuth(currentUser);
      const body = await readJsonBody(req);
      const certifications = upsertCertification(db, user, body);
      return sendJson(res, 200, { certifications });
    }

    // Analytics summary
    if (method === 'GET' && pathname === '/api/analytics') {
      const user = requireAuth(currentUser);
      const summary = getAnalyticsSummary(db, user);
      return sendJson(res, 200, { summary });
    }

    throw new AppError(404, 'ROUTE_NOT_FOUND', `API endpoint ${method} ${pathname} not found.`);
  }

  function serveStatic(res, pathname) {
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const candidate = path.resolve(PUBLIC_DIR, relative);
    if (!candidate.startsWith(PUBLIC_DIR + path.sep) && candidate !== PUBLIC_DIR) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let filePath = candidate;
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      // SPA fallback only for non-asset routes
      if (path.extname(relative)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      filePath = path.join(PUBLIC_DIR, 'index.html');
    }

    const ext = path.extname(filePath);
    const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
    const content = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=300',
    });
    res.end(content);
  }

  const server = http.createServer(async (req, res) => {
    const start = Date.now();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');

    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      const cookies = parseCookies(req.headers.cookie);
      const rawToken = cookies.pulselab_session ?? null;
      const currentUser = getUserFromToken(db, rawToken, config);

      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url, currentUser, rawToken);
      } else {
        serveStatic(res, url.pathname);
      }

      if (config.nodeEnv !== 'test') {
        logger.debug('HTTP request', {
          method: req.method,
          path: url.pathname,
          status: res.statusCode,
          ms: Date.now() - start,
        });
      }
    } catch (err) {
      if (err instanceof AppError) {
        sendJson(res, err.statusCode, {
          error: {
            code: err.code,
            message: err.message,
            details: err.details,
          },
        });
      } else {
        logger.error('Unhandled server error', {
          message: err?.message,
          stack: err?.stack,
        });
        sendJson(res, 500, {
          error: {
            code: 'INTERNAL_ERROR',
            message: 'An unexpected server error occurred.',
          },
        });
      }
    }
  });

  return {
    server,
    db,
    config,
    logger,
    close() {
      return new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      });
    },
  };
}
