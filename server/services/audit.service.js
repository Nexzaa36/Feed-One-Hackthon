import { AuditLog } from '../models/AuditLog.js';

export async function recordAudit({ actorId = null, eventType, listingId = null, claimId = null, metadata = {} }, session = null) {
  const safeMetadata = {};
  for (const [k, v] of Object.entries(metadata || {})) {
    if (/password|secret|key|token|pickupcode|code/i.test(k)) continue;
    safeMetadata[k] = v;
  }

  const doc = {
    actorId,
    eventType,
    listingId,
    claimId,
    metadata: safeMetadata,
  };

  if (session) {
    await AuditLog.create([doc], { session });
  } else {
    await AuditLog.create(doc);
  }
}
