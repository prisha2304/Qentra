import mongoose from 'mongoose';
import { Server } from 'socket.io';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import Queue from '../models/Queue.js';
import StaffMembership, { STAFF_STATUSES } from '../models/StaffMembership.js';
import User, { USER_ROLES } from '../models/User.js';
import { AUTH_COOKIE_NAME, verifyToken } from '../utils/jwt.js';
import { setIO } from '../utils/socketRegistry.js';

const parseCookies = (cookieHeader = '') => {
  const result = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
};

const canSubscribeToQueue = async (user, queue) => {
  if (!queue || !queue.isActive) return false;

  if (user.role === USER_ROLES.BUSINESS_OWNER) {
    const biz = await Business.findById(queue.business).select('owner');
    return Boolean(biz && biz.owner.toString() === user.id);
  }

  if (user.role === USER_ROLES.BUSINESS_STAFF) {
    const membership = await StaffMembership.findOne({
      business: queue.business,
      user: user.id,
      status: STAFF_STATUSES.ACTIVE,
    }).select('assignedBranches');
    return Boolean(
      membership &&
        membership.assignedBranches.some((b) => b.toString() === queue.branch.toString())
    );
  }

  if (user.role === USER_ROLES.CUSTOMER) {
    const biz = await Business.findOne({
      _id: queue.business,
      approvalStatus: APPROVAL_STATUSES.APPROVED,
      isActive: true,
    }).select('_id');
    return Boolean(biz);
  }

  return user.role === USER_ROLES.PLATFORM_ADMIN;
};

/**
 * Initialize authenticated Socket.IO server with tenant-scoped room authorization.
 */
export const initSocket = (httpServer, clientUrl) => {
  const io = new Server(httpServer, {
    cors: {
      origin: clientUrl,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token = cookies[AUTH_COOKIE_NAME];

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = verifyToken(token);
      const user = await User.findById(decoded.sub);

      if (!user || !user.isActive) {
        return next(new Error('Account inactive or not found'));
      }

      socket.user = {
        id: user._id.toString(),
        role: user.role,
        name: user.name,
      };
      return next();
    } catch {
      return next(new Error('Invalid or expired authentication token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);

    socket.on('queue:joinRoom', async ({ queueId } = {}, ack) => {
      try {
        if (!queueId || !mongoose.isValidObjectId(queueId)) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Invalid queueId' });
          return;
        }

        const queue = await Queue.findById(queueId);
        const allowed = await canSubscribeToQueue(socket.user, queue);

        if (!allowed) {
          if (typeof ack === 'function') {
            ack({ ok: false, error: 'Unauthorized queue room subscription' });
          }
          return;
        }

        const room = `queue:${queue._id.toString()}`;
        socket.join(room);
        if (typeof ack === 'function') ack({ ok: true, room });
      } catch {
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'Unable to join queue room' });
        }
      }
    });

    socket.on('queue:leaveRoom', ({ queueId } = {}) => {
      if (queueId && mongoose.isValidObjectId(queueId)) {
        socket.leave(`queue:${queueId}`);
      }
    });

    socket.on('branch:joinRoom', async ({ businessId, branchId } = {}, ack) => {
      try {
        if (
          !businessId ||
          !branchId ||
          !mongoose.isValidObjectId(businessId) ||
          !mongoose.isValidObjectId(branchId)
        ) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Invalid business or branch ID' });
          return;
        }

        let allowed = false;
        if (socket.user.role === USER_ROLES.BUSINESS_OWNER) {
          const biz = await Business.findById(businessId).select('owner');
          allowed = Boolean(biz && biz.owner.toString() === socket.user.id);
        } else if (socket.user.role === USER_ROLES.BUSINESS_STAFF) {
          const membership = await StaffMembership.findOne({
            business: businessId,
            user: socket.user.id,
            status: STAFF_STATUSES.ACTIVE,
          }).select('assignedBranches');
          allowed = Boolean(
            membership &&
              membership.assignedBranches.some((b) => b.toString() === String(branchId))
          );
        }

        if (!allowed) {
          if (typeof ack === 'function') {
            ack({ ok: false, error: 'Unauthorized branch room subscription' });
          }
          return;
        }

        const room = `branch:${businessId}:${branchId}`;
        socket.join(room);
        if (typeof ack === 'function') ack({ ok: true, room });
      } catch {
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'Unable to join branch room' });
        }
      }
    });
  });

  setIO(io);
  return io;
};
