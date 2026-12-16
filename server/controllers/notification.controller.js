import { listUserNotifications, markNotificationRead } from '../services/notification.service.js';

export async function listMine(req, res, next) {
  try {
    const notifications = await listUserNotifications(req.user.id);
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    return res.json({
      notifications: notifications.map((n) => ({
        id: String(n._id),
        type: n.type,
        title: n.title,
        message: n.message,
        listing_id: n.listingId ? String(n.listingId) : null,
        claim_id: n.claimId ? String(n.claimId) : null,
        is_read: Boolean(n.isRead),
        created_at: n.createdAt,
      })),
      unread_count: unreadCount,
    });
  } catch (err) {
    return next(err);
  }
}

export async function markRead(req, res, next) {
  try {
    const updated = await markNotificationRead(req.params.id, req.user.id);
    if (!updated) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    return res.json({
      notification: {
        id: String(updated._id),
        is_read: Boolean(updated.isRead),
      },
    });
  } catch (err) {
    return next(err);
  }
}
