import mongoose from 'mongoose';
import { Claim } from '../models/Claim.js';
import { FoodListing } from '../models/FoodListing.js';

function buildSevenDayBuckets(aggRows) {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const rowMap = new Map(aggRows.map((r) => [r._id, r]));
  const today = new Date();
  const series = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const match = rowMap.get(key);
    series.push({
      date: key,
      day: i === 0 ? 'Today' : dayNames[d.getDay()],
      meals: match ? match.meals : 0,
      rescues: match ? match.rescues : 0,
    });
  }
  return series;
}

export async function getImpactDashboardData() {
  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const [claimStats, listingStats, weeklyAgg, leaderboardAgg] = await Promise.all([
    Claim.aggregate([
      {
        $group: {
          _id: '$status',
          totalPortions: { $sum: '$quantity' },
          count: { $sum: 1 },
        },
      },
    ]),
    FoodListing.aggregate([
      {
        $facet: {
          active: [
            { $match: { status: 'active', remainingQuantity: { $gt: 0 }, expiresAt: { $gt: now } } },
            {
              $group: {
                _id: null,
                count: { $sum: 1 },
                availablePortions: { $sum: '$remainingQuantity' },
              },
            },
          ],
          expired: [
            { $match: { $or: [{ status: 'expired' }, { expiresAt: { $lte: now }, status: 'active' }] } },
            { $count: 'count' },
          ],
          donors: [{ $group: { _id: '$donorId' } }, { $count: 'count' }],
        },
      },
    ]),
    Claim.aggregate([
      { $match: { status: 'collected', collectedAt: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$collectedAt', timezone: 'Asia/Kolkata' } },
          meals: { $sum: '$quantity' },
          rescues: { $sum: 1 },
        },
      },
    ]),
    Claim.aggregate([
      { $match: { status: 'collected' } },
      {
        $group: {
          _id: '$donorId',
          meals_saved: { $sum: '$quantity' },
          completed_rescues: { $sum: 1 },
        },
      },
      { $sort: { meals_saved: -1 } },
      { $limit: 6 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'donor',
        },
      },
      { $unwind: '$donor' },
      {
        $lookup: {
          from: 'foodlistings',
          localField: '_id',
          foreignField: 'donorId',
          as: 'listings',
        },
      },
      {
        $project: {
          id: { $toString: '$_id' },
          name: '$donor.name',
          meals_saved: 1,
          completed_rescues: 1,
          total_donations: { $size: '$listings' },
        },
      },
    ]),
  ]);

  const byStatus = new Map(claimStats.map((s) => [s._id, s]));
  const collected = byStatus.get('collected') || { totalPortions: 0, count: 0 };
  const pending = byStatus.get('reserved') || { totalPortions: 0, count: 0 };

  const activeFacet = listingStats[0]?.active[0] || { count: 0, availablePortions: 0 };
  const expiredCount = listingStats[0]?.expired[0]?.count || 0;
  const activeDonorsCount = listingStats[0]?.donors[0]?.count || 0;

  return {
    stats: {
      meals_saved: collected.totalPortions,
      completed_rescues: collected.count,
      pending_pickups: pending.count,
      active_listings: activeFacet.count,
      available_portions: activeFacet.availablePortions,
      expired_listings: expiredCount,
      active_donors: activeDonorsCount,
    },
    weekly_rescues: buildSevenDayBuckets(weeklyAgg),
    leaderboard: leaderboardAgg,
    updated_at: now.toISOString(),
  };
}

export async function getDonorDashboardStats(donorId) {
  const donorObjectId = new mongoose.Types.ObjectId(donorId);
  const now = new Date();

  const [listingAgg, claimAgg] = await Promise.all([
    FoodListing.aggregate([
      { $match: { donorId: donorObjectId } },
      {
        $group: {
          _id: null,
          totalListings: { $sum: 1 },
          totalPostedPortions: { $sum: '$originalQuantity' },
          activeListings: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$status', 'active'] }, { $gt: ['$remainingQuantity', 0] }, { $gt: ['$expiresAt', now] }] },
                1,
                0,
              ],
            },
          },
          remainingPortions: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$status', 'active'] }, { $gt: ['$expiresAt', now] }] },
                '$remainingQuantity',
                0,
              ],
            },
          },
        },
      },
    ]),
    Claim.aggregate([
      { $match: { donorId: donorObjectId } },
      {
        $group: {
          _id: '$status',
          portions: { $sum: '$quantity' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const l = listingAgg[0] || { totalListings: 0, totalPostedPortions: 0, activeListings: 0, remainingPortions: 0 };
  const cMap = new Map(claimAgg.map((r) => [r._id, r]));

  return {
    total_listings: l.totalListings,
    active_listings: l.activeListings,
    total_posted_portions: l.totalPostedPortions,
    remaining_portions: l.remainingPortions,
    pending_pickups: cMap.get('reserved')?.count || 0,
    collected_meals: cMap.get('collected')?.portions || 0,
    completed_rescues: cMap.get('collected')?.count || 0,
  };
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportImpactCsv() {
  const collected = await Claim.find({ status: 'collected' })
    .populate('listingId', 'foodName location dietType')
    .populate('donorId', 'name')
    .sort({ collectedAt: -1 })
    .lean();

  const header = ['Claim ID', 'Food Item', 'Diet Type', 'Location', 'Donor', 'Portions Collected', 'Collected At (UTC)'];
  const rows = collected.map((c) => [
    String(c._id),
    c.listingId?.foodName || '',
    c.listingId?.dietType || '',
    c.listingId?.location || '',
    c.donorId?.name || '',
    c.quantity,
    c.collectedAt ? new Date(c.collectedAt).toISOString() : '',
  ]);

  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
