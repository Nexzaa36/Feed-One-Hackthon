import { FoodListing } from '../models/FoodListing.js';

export async function runExpirySweep(now = new Date()) {
  const result = await FoodListing.updateMany(
    {
      status: { $in: ['active', 'sold_out'] },
      expiresAt: { $lte: now },
    },
    {
      $set: { status: 'expired' },
    }
  );
  return result.modifiedCount || 0;
}
