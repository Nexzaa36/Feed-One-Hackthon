import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Claim } from '../models/Claim.js';
import { Delivery } from '../models/Delivery.js';
import { AUTH_COOKIE_NAME } from '../middleware/auth.middleware.js';
import { isValidObjectId } from '../utils/sanitize.js';

let ioInstance = null;

function parseCookieHeader(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function initSocketServer(httpServer) {
  const allowedOrigins = env.clientUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  ioInstance = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || env.nodeEnv !== 'production') {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by Socket.IO CORS'));
      },
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const headerAuth = socket.handshake.headers?.authorization || '';
      const bearerToken = headerAuth.startsWith('Bearer ') ? headerAuth.slice(7).trim() : null;
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie || '');
      const token = authToken || bearerToken || cookies[AUTH_COOKIE_NAME];

      if (!token) {
        return next(new Error('Authentication required for real-time socket.'));
      }
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(payload.sub);
      if (!user || !user.isActive) {
        return next(new Error('Invalid or inactive user session.'));
      }
      socket.user = user.toSafeObject();
      return next();
    } catch {
      return next(new Error('Invalid or expired socket token.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = socket.user.id;
    socket.join(`user:${userId}`);
    socket.join('radar:public');
    if (socket.user.role === 'delivery_partner' && socket.user.deliveryPartnerApproval === 'approved') {
      socket.join('delivery:partners');
    }

    socket.on('subscribe:listing', (listingId, ack) => {
      if (!isValidObjectId(listingId)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid listing ID.' });
        return;
      }
      socket.join(`listing:${listingId}`);
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('subscribe:order', async (orderId, ack) => {
      try {
        if (!isValidObjectId(orderId)) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Invalid order ID.' });
          return;
        }
        const claim = await Claim.findById(orderId).select('donorId claimerId deliveryId').lean();
        if (!claim) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Order not found.' });
          return;
        }
        let isAssignedPartner = false;
        if (claim.deliveryId) {
          const delivery = await Delivery.findById(claim.deliveryId).select('deliveryPartnerId').lean();
          isAssignedPartner = Boolean(delivery?.deliveryPartnerId && String(delivery.deliveryPartnerId) === userId);
        }
        const authorized =
          String(claim.donorId) === userId ||
          String(claim.claimerId) === userId ||
          isAssignedPartner ||
          socket.user.role === 'admin';

        if (!authorized) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Not authorized for this order room.' });
          return;
        }

        socket.join(`order:${orderId}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch {
        if (typeof ack === 'function') ack({ ok: false, error: 'Unable to authorize order room.' });
      }
    });
  });

  return ioInstance;
}

export function getSocketIo() {
  return ioInstance;
}

export function emitOrderRoomEvent(orderId, eventName, payload) {
  if (!ioInstance || !orderId) return;
  ioInstance.to(`order:${String(orderId)}`).emit(eventName, payload);
}

export function emitUserEvent(userId, eventName, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(eventName, payload);
}

export function emitRadarEvent(eventName, payload) {
  if (!ioInstance) return;
  ioInstance.to('radar:public').emit(eventName, payload);
}

export function emitDeliveryPartnerEvent(eventName, payload) {
  if (!ioInstance) return;
  ioInstance.to('delivery:partners').emit(eventName, payload);
}

export function closeSocketServer() {
  if (ioInstance) {
    ioInstance.close();
    ioInstance = null;
  }
}
