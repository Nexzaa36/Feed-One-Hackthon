import { Notification } from '../models/Notification.js';

export async function createNotification({ userId, type, title, message, listingId = null, claimId = null }, session = null) {
  const doc = { userId, type, title, message, listingId, claimId };
  if (session) {
    const [created] = await Notification.create([doc], { session });
    return created;
  }
  return Notification.create(doc);
}

export async function listUserNotifications(userId) {
  return Notification.find({ userId }).sort({ createdAt: -1 }).limit(30).lean();
}

export async function markNotificationRead(notificationId, userId) {
  return Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { isRead: true } },
    { new: true }
  ).lean();
}
