import assert from 'node:assert/strict';
import http from 'node:http';
import sharp from 'sharp';
import { io as ioClient } from 'socket.io-client';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { createApp } from '../app.js';
import { initSocketServer, closeSocketServer } from '../realtime/socket.js';
import { User } from '../models/User.js';
import { FoodListing } from '../models/FoodListing.js';
import { Claim } from '../models/Claim.js';
import { Delivery } from '../models/Delivery.js';
import { ExtensionRequest } from '../models/ExtensionRequest.js';
import { FoodUpload } from '../models/FoodUpload.js';
import { signAuthToken } from '../middleware/auth.middleware.js';
import { runRescueRelayCycle } from '../jobs/rescueRelay.job.js';

process.env.NODE_ENV = 'test';

async function apiFetch(baseUrl, path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json };
}

function connectSocket(origin, token) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(origin, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

async function runPlatformTests() {
  let replSet = null;
  const isolatedDbName = `ss_p2_${String(Date.now()).slice(-6)}`;
  let conn = null;

  if (env.mongodbUri) {
    conn = await connectDatabase(env.mongodbUri, isolatedDbName);
  } else {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    conn = await connectDatabase(replSet.getUri(), isolatedDbName);
  }

  await Promise.all([
    User.createIndexes(),
    FoodListing.createIndexes(),
    Claim.createIndexes(),
    Delivery.createIndexes(),
    ExtensionRequest.createIndexes(),
    FoodUpload.createIndexes(),
  ]);

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();
  const origin = `http://127.0.0.1:${port}`;
  const baseUrl = `${origin}/api`;

  let radarSocket = null;
  let unauthSocket = null;

  try {
    // Seed users strictly in the isolated test DB
    const donorReg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Donor Kitchen', email: 'pdonor@test.edu', password: 'Password123', role: 'donor' },
    });
    assert.equal(donorReg.status, 201);
    const donorToken = donorReg.data.token;

    const donor2Reg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Other Donor', email: 'pdonor2@test.edu', password: 'Password123', role: 'donor' },
    });
    const donor2Token = donor2Reg.data.token;

    const claimerReg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Student Claimer', email: 'pclaimer@test.edu', password: 'Password123', role: 'claimer' },
    });
    const claimerToken = claimerReg.data.token;

    const intruderReg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Intruder User', email: 'intruder@test.edu', password: 'Password123', role: 'claimer' },
    });
    const intruderToken = intruderReg.data.token;

    const partner1User = await User.create({
      name: 'Runner One',
      email: 'runner1@test.edu',
      passwordHash: 'hash',
      role: 'delivery_partner',
      deliveryPartnerApproval: 'approved',
      phone: '+919900001111',
    });
    const partner2User = await User.create({
      name: 'Runner Two',
      email: 'runner2@test.edu',
      passwordHash: 'hash',
      role: 'delivery_partner',
      deliveryPartnerApproval: 'approved',
      phone: '+919900002222',
    });
    const partner1Token = signAuthToken(partner1User);
    const partner2Token = signAuthToken(partner2User);

    console.log('11-12. Testing image upload validation & unauthorized image deletion...');
    const badFd = new FormData();
    badFd.append('photos', new Blob([Buffer.from('not-an-image')], { type: 'image/jpeg' }), 'fake.jpg');
    const badUpload = await fetch(`${baseUrl}/uploads/food`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${donorToken}` },
      body: badFd,
    });
    assert.equal(badUpload.status, 400, 'Rejects invalid image file signature');

    const validPng = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 21, g: 128, b: 61 } },
    })
      .png()
      .toBuffer();
    const goodFd = new FormData();
    goodFd.append('photos', new Blob([validPng], { type: 'image/png' }), 'biryani.png');
    goodFd.append('capture_source', 'camera');
    const goodUpload = await fetch(`${baseUrl}/uploads/food`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${donorToken}` },
      body: goodFd,
    });
    assert.equal(goodUpload.status, 201);
    const uploadedImg = (await goodUpload.json()).images[0];

    const unauthDelete = await apiFetch(baseUrl, `/uploads/food/${uploadedImg.id}`, {
      method: 'DELETE',
      token: donor2Token,
    });
    assert.equal(unauthDelete.status, 403, 'Rejects unauthorized image deletion');
    console.log('   PASS');

    // Create 50-portion listing & 25-minute earlier-expiry listing
    const listing50 = await apiFetch(baseUrl, '/listings', {
      method: 'POST',
      token: donorToken,
      body: {
        food_name: 'Veg Biryani',
        quantity: 50,
        diet_type: 'veg',
        location: 'Hall B',
        expiry: new Date(Date.now() + 90 * 60000).toISOString(),
        allergens: ['dairy'],
        allergen_status: 'verified',
        images: [uploadedImg],
        confirmed: true,
      },
    });
    assert.equal(listing50.status, 201);
    const listing50Id = listing50.data.listing.id;

    // Socket.IO connect + stock broadcast setup
    radarSocket = await connectSocket(origin, intruderToken);
    unauthSocket = await connectSocket(origin, intruderToken);

    const stockEventPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for stock:updated')), 5000);
      radarSocket.on('stock:updated', (payload) => {
        const lid = payload?.listingId || payload?.listing_id;
        const rem = payload?.remainingQuantity ?? payload?.remaining_quantity;
        if (lid === listing50Id && rem === 40) {
          clearTimeout(timer);
          resolve({ listingId: lid, remainingQuantity: rem });
        }
      });
    });

    console.log('1-3, 19. Testing 10-from-50 reservation, 15m deadline, persistence & Socket.IO broadcast...');
    const beforeClaimMs = Date.now();
    const res10 = await apiFetch(baseUrl, '/claims', {
      method: 'POST',
      token: claimerToken,
      body: { listing_id: listing50Id, quantity: 10 },
    });
    assert.equal(res10.status, 201);
    assert.equal(res10.data.listing.remaining_quantity, 40);
    const claim10 = res10.data.claim;
    const deadlineMs = new Date(claim10.pickup_deadline).getTime();
    const reservedMs = new Date(claim10.reserved_at).getTime();
    assert.ok(Math.abs(deadlineMs - reservedMs - 15 * 60000) <= 2000, 'Deadline is 15 minutes from server reservedAt');

    const persistedOrder = await apiFetch(baseUrl, `/orders/${claim10.id}`, { token: claimerToken });
    assert.equal(persistedOrder.status, 200);
    assert.equal(persistedOrder.data.order.claim.pickup_deadline, claim10.pickup_deadline);

    // Earlier expiry test (food expires in 8 minutes -> deadline = min(15m, expiry))
    const shortListing = await apiFetch(baseUrl, '/listings', {
      method: 'POST',
      token: donorToken,
      body: {
        food_name: 'Idli Sambar',
        quantity: 10,
        diet_type: 'veg',
        location: 'Hostel Mess',
        expiry: new Date(Date.now() + 8 * 60000).toISOString(),
        images: [uploadedImg],
        confirmed: true,
      },
    });
    const shortRes = await apiFetch(baseUrl, '/claims', {
      method: 'POST',
      token: claimerToken,
      body: { listing_id: shortListing.data.listing.id, quantity: 2 },
    });
    assert.equal(shortRes.status, 201);
    assert.equal(
      new Date(shortRes.data.claim.pickup_deadline).getTime(),
      new Date(shortListing.data.listing.expiry).getTime(),
      'Deadline capped by earlier food expiry'
    );

    const stockEvt = await stockEventPromise;
    assert.equal(stockEvt.remainingQuantity, 40);
    assert.ok(beforeClaimMs <= reservedMs);
    console.log('   PASS');

    console.log('4-6. Testing extension request, unauthorized approval rejection, donor approval & expiry cap...');
    const extReq = await apiFetch(baseUrl, `/claims/${claim10.id}/extension`, {
      method: 'POST',
      token: claimerToken,
      body: { requested_minutes: 10, reason: 'Traffic outside Gate 2' },
    });
    assert.equal(extReq.status, 201);
    const extId = extReq.data.extension.id;

    const unauthApprove = await apiFetch(baseUrl, `/extensions/${extId}/approve`, {
      method: 'PATCH',
      token: donor2Token,
      body: {},
    });
    assert.equal(unauthApprove.status, 403);

    const donorApprove = await apiFetch(baseUrl, `/extensions/${extId}/approve`, {
      method: 'PATCH',
      token: donorToken,
      body: { note: 'Confirmed' },
    });
    assert.equal(donorApprove.status, 200);
    assert.ok(new Date(donorApprove.data.pickup_deadline).getTime() > deadlineMs);

    // Extension beyond food expiry rejected
    const extBeyondExpiry = await apiFetch(baseUrl, `/claims/${shortRes.data.claim.id}/extension`, {
      method: 'POST',
      token: claimerToken,
      body: { requested_minutes: 15 },
    });
    assert.equal(extBeyondExpiry.status, 400);
    console.log('   PASS');

    console.log('7-10. Testing expiry restock, duplicate expiry prevention, expired food non-restock, concurrent pickup vs expiry...');
    // Force claim10 deadline past & run relay twice concurrently
    await Claim.updateOne({ _id: claim10.id }, { $set: { pickupDeadline: new Date(Date.now() - 5000) } });
    const [r1, r2] = await Promise.all([runRescueRelayCycle(), runRescueRelayCycle()]);
    assert.equal(r1.releasedCount + r2.releasedCount, 1);
    const afterExpireListing = await apiFetch(baseUrl, `/listings/${listing50Id}`);
    assert.equal(afterExpireListing.data.listing.remaining_quantity, 50, 'Expired reservation restored 10 -> 50');

    // Expired food must NOT be restocked into active pool
    await FoodListing.updateOne(
      { _id: shortListing.data.listing.id },
      { $set: { expiresAt: new Date(Date.now() - 10000) } }
    );
    await Claim.updateOne({ _id: shortRes.data.claim.id }, { $set: { pickupDeadline: new Date(Date.now() - 5000) } });
    await runRescueRelayCycle();
    const expiredListingDb = await FoodListing.findById(shortListing.data.listing.id);
    assert.equal(expiredListingDb.status, 'expired');

    // Concurrent pickup verify vs expiry relay on a fresh claim
    const concClaimRes = await apiFetch(baseUrl, '/claims', {
      method: 'POST',
      token: claimerToken,
      body: { listing_id: listing50Id, quantity: 5 },
    });
    assert.equal(concClaimRes.status, 201);
    const concClaim = concClaimRes.data.claim;
    // Slight past deadline? No — keep valid for verify while testing atomic transition: set deadline now-1ms right after?
    // Better: trigger verify and expireClaim race while verify succeeds OR expire wins -> never both!
    await Claim.updateOne({ _id: concClaim.id }, { $set: { pickupDeadline: new Date(Date.now() + 2000) } });
    const [verifyTry, expireTry] = await Promise.all([
      apiFetch(baseUrl, '/claims/verify', {
        method: 'POST',
        token: donorToken,
        body: { claim_id: concClaim.id, pickup_code: concClaim.pickup_code },
      }),
      runRescueRelayCycle(),
    ]);
    assert.ok(
      verifyTry.status === 200 || expireTry.releasedCount >= 1,
      `Expected verify 200 or expire >= 1, got verify=${verifyTry.status} ${JSON.stringify(verifyTry.data)} expire=${JSON.stringify(expireTry)}`
    );
    const finalConcClaim = await Claim.findById(concClaim.id);
    assert.notEqual(finalConcClaim.status, 'reserved');
    assert.ok(['collected', 'expired', 'released'].includes(finalConcClaim.status));
    if (finalConcClaim.status === 'collected') {
      assert.equal(expireTry.releasedCount, 0, 'Collected claim must never be restocked');
    }
    console.log('   PASS');

    console.log('13-18. Testing delivery atomic accept, invalid transitions, courier pickup halts restock, recipient verify, unauthorized tracking & Socket.IO room...');
    const delClaimRes = await apiFetch(baseUrl, '/claims', {
      method: 'POST',
      token: claimerToken,
      body: {
        listing_id: listing50Id,
        quantity: 4,
        fulfillment_method: 'delivery_partner',
        delivery_provider: 'campus_delivery',
        dropoff_address: 'Hostel Block C, Room 210',
        contact_phone: '+919900009999',
      },
    });
    assert.equal(delClaimRes.status, 201);
    const delClaim = delClaimRes.data.claim;
    const deliveryId = delClaim.delivery_id;
    assert.ok(deliveryId, 'Claim should link to created Delivery record');

    // Unauthorized order tracking REST & Socket.IO room rejection
    const unauthTrack = await apiFetch(baseUrl, `/orders/${delClaim.id}/tracking`, { token: intruderToken });
    assert.equal(unauthTrack.status, 403);

    const roomAck = await new Promise((resolve) => {
      unauthSocket.emit('subscribe:order', delClaim.id, resolve);
    });
    assert.equal(roomAck.ok, false);
    assert.match(roomAck.error, /Not authorized/i);

    // Concurrent atomic accept by two partners -> exactly one wins
    const [acc1, acc2] = await Promise.all([
      apiFetch(baseUrl, `/deliveries/${deliveryId}/accept`, { method: 'POST', token: partner1Token }),
      apiFetch(baseUrl, `/deliveries/${deliveryId}/accept`, { method: 'POST', token: partner2Token }),
    ]);
    const acceptWins = [acc1, acc2].filter((r) => r.status === 200);
    const acceptLosses = [acc1, acc2].filter((r) => r.status === 409);
    assert.equal(acceptWins.length, 1);
    assert.equal(acceptLosses.length, 1);
    const activePartnerToken = acc1.status === 200 ? partner1Token : partner2Token;

    // Invalid delivery status transition rejected
    const invalidTrans = await apiFetch(baseUrl, `/deliveries/${deliveryId}/status`, {
      method: 'PATCH',
      token: activePartnerToken,
      body: { status: 'ON_THE_WAY' },
    });
    assert.equal(invalidTrans.status, 400);

    // Courier verifies pickup -> stops restock even if pickupDeadline passes!
    const courierPickup = await apiFetch(baseUrl, `/deliveries/${deliveryId}/pickup`, {
      method: 'POST',
      token: activePartnerToken,
      body: { pickup_code: delClaim.pickup_code },
    });
    assert.equal(courierPickup.status, 200);
    assert.equal(courierPickup.data.delivery.status, 'PICKED_UP');

    const beforeRelayStock = (await FoodListing.findById(listing50Id)).remainingQuantity;
    await Claim.updateOne({ _id: delClaim.id }, { $set: { pickupDeadline: new Date(Date.now() - 60000) } });
    await runRescueRelayCycle();
    const afterRelayStock = (await FoodListing.findById(listing50Id)).remainingQuantity;
    assert.equal(afterRelayStock, beforeRelayStock, 'Courier pickup halts reservation restock');

    // Recipient code completes delivery
    const completeRes = await apiFetch(baseUrl, `/deliveries/${deliveryId}/complete`, {
      method: 'POST',
      token: activePartnerToken,
      body: { delivery_code: delClaim.delivery_confirm_code },
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.data.delivery.status, 'DELIVERED');
    const deliveredClaim = await Claim.findById(delClaim.id);
    assert.equal(deliveredClaim.status, 'collected');
    console.log('   PASS');

    console.log('\nALL 20 PLATFORM UPGRADE TESTS PASSED.');
  } finally {
    radarSocket?.disconnect();
    unauthSocket?.disconnect();
    await closeSocketServer();
    await new Promise((resolve) => httpServer.close(resolve));
    if (conn?.db) {
      await conn.db.dropDatabase();
    }
    await disconnectDatabase();
    if (replSet) await replSet.stop();
  }
}

runPlatformTests().catch((err) => {
  console.error('PLATFORM TEST FAILED:', err);
  process.exit(1);
});
