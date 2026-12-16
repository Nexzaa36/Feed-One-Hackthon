import assert from 'node:assert/strict';
import sharp from 'sharp';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { createApp } from '../app.js';
import { User } from '../models/User.js';
import { FoodListing } from '../models/FoodListing.js';
import { Claim } from '../models/Claim.js';
import { Notification } from '../models/Notification.js';
import { AuditLog } from '../models/AuditLog.js';
import { runRescueRelayCycle } from '../jobs/rescueRelay.job.js';

process.env.NODE_ENV = 'test';

async function apiFetch(baseUrl, path, { method = 'GET', body, token, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json };
}

async function runIntegrationTests() {
  let replSet = null;
  const isolatedDbName = `ss_test_${String(Date.now()).slice(-6)}`;
  let conn = null;

  if (env.mongodbUri) {
    console.log(`Connecting to isolated test database "${isolatedDbName}" on configured MongoDB cluster...`);
    conn = await connectDatabase(env.mongodbUri, isolatedDbName);
  } else {
    console.log('Starting isolated MongoMemoryReplSet for transaction tests...');
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    conn = await connectDatabase(replSet.getUri(), isolatedDbName);
  }

  await Promise.all([
    User.createIndexes(),
    FoodListing.createIndexes(),
    Claim.createIndexes(),
    Notification.createIndexes(),
    AuditLog.createIndexes(),
  ]);

  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    console.log('1. Testing empty database responses (zero stats, empty arrays)...');
    const emptyDash = await apiFetch(baseUrl, '/dashboard');
    assert.equal(emptyDash.status, 200);
    assert.equal(emptyDash.data.stats.meals_saved, 0);
    assert.equal(emptyDash.data.stats.active_listings, 0);
    assert.deepEqual(emptyDash.data.leaderboard, []);
    const emptyListings = await apiFetch(baseUrl, '/listings');
    assert.equal(emptyListings.status, 200);
    assert.deepEqual(emptyListings.data.listings, []);
    console.log('   PASS');

    console.log('2. Testing registration, duplicate email, admin protection, login, invalid password...');
    const adminReg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Bad Admin', email: 'admin@test.edu', password: 'Password123', role: 'admin' },
    });
    assert.equal(adminReg.status, 400);

    const donorReg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Hall B Kitchen', email: 'donor@test.edu', password: 'Password123', role: 'donor' },
    });
    assert.equal(donorReg.status, 201);
    assert.equal(donorReg.data.user.passwordHash, undefined);
    const donorToken = donorReg.data.token;

    const dupReg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Dup Kitchen', email: 'DONOR@test.edu', password: 'Password123', role: 'donor' },
    });
    assert.equal(dupReg.status, 409);

    const badPass = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: 'donor@test.edu', password: 'WrongPassword' },
    });
    assert.equal(badPass.status, 401);

    const claimer1Reg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Student One', email: 'student1@test.edu', password: 'Password123', role: 'claimer' },
    });
    assert.equal(claimer1Reg.status, 201);
    const claimer1Token = claimer1Reg.data.token;

    const claimer2Reg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Student Two', email: 'student2@test.edu', password: 'Password123', role: 'claimer' },
    });
    assert.equal(claimer2Reg.status, 201);
    const claimer2Token = claimer2Reg.data.token;
    console.log('   PASS');

    console.log('3. Testing role authorization, listing creation, missing fields, expired rejection...');
    const unauthListing = await apiFetch(baseUrl, '/listings', {
      method: 'POST',
      token: claimer1Token,
      body: {
        food_name: 'Veg Thali',
        quantity: 10,
        diet_type: 'veg',
        location: 'Hall B',
        expiry: new Date(Date.now() + 60 * 60000).toISOString(),
        confirmed: true,
      },
    });
    assert.equal(unauthListing.status, 403);

    const missingFields = await apiFetch(baseUrl, '/listings', {
      method: 'POST',
      token: donorToken,
      body: { food_name: 'Veg Thali', confirmed: true },
    });
    assert.equal(missingFields.status, 400);

    const expiredReject = await apiFetch(baseUrl, '/listings', {
      method: 'POST',
      token: donorToken,
      body: {
        food_name: 'Veg Thali',
        quantity: 10,
        diet_type: 'veg',
        location: 'Hall B',
        expiry: new Date(Date.now() - 10 * 60000).toISOString(),
        confirmed: true,
      },
    });
    assert.equal(expiredReject.status, 400);

    const tinyPng = await sharp({
      create: { width: 8, height: 8, channels: 3, background: { r: 21, g: 128, b: 61 } },
    })
      .png()
      .toBuffer();
    const uploadFd = new FormData();
    uploadFd.append('photos', new Blob([tinyPng], { type: 'image/png' }), 'thali.png');
    uploadFd.append('capture_source', 'camera');
    const uploadResp = await fetch(`${baseUrl}/uploads/food`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${donorToken}` },
      body: uploadFd,
    });
    assert.equal(uploadResp.status, 201);
    const uploadedData = await uploadResp.json();
    const testImages = uploadedData.images;

    const createdListing = await apiFetch(baseUrl, '/listings', {
      method: 'POST',
      token: donorToken,
      body: {
        food_name: 'Veg Thali',
        quantity: 5,
        diet_type: 'veg',
        location: 'Hall B',
        expiry: new Date(Date.now() + 45 * 60000).toISOString(),
        allergens: ['dairy'],
        allergen_status: 'verified',
        ai_source: 'Offline Smart Extraction',
        images: testImages,
        confirmed: true,
      },
    });
    assert.equal(createdListing.status, 201);
    const listingId = createdListing.data.listing.id;
    console.log('   PASS');

    console.log('4. Testing AI extraction & fallback endpoint...');
    const aiRes = await apiFetch(baseUrl, '/ai/extract', {
      method: 'POST',
      token: donorToken,
      body: { message: '40 veg thalis Hall B mein available hai, 90 mins tak', simulate_fallback: true },
    });
    assert.equal(aiRes.status, 200);
    assert.equal(aiRes.data.source, 'Offline Smart Extraction');
    assert.equal(aiRes.data.quantity, 40);
    console.log('   PASS');

    console.log('5. Testing concurrent MongoDB transactions (two claimers x 3 portions on 5 stock)...');
    const [claimA, claimB] = await Promise.all([
      apiFetch(baseUrl, '/claims', {
        method: 'POST',
        token: claimer1Token,
        body: { listing_id: listingId, quantity: 3, idempotency_key: 'idem-key-a-1' },
      }),
      apiFetch(baseUrl, '/claims', {
        method: 'POST',
        token: claimer2Token,
        body: { listing_id: listingId, quantity: 3, idempotency_key: 'idem-key-b-1' },
      }),
    ]);

    const successes = [claimA, claimB].filter((r) => r.status === 201);
    const conflicts = [claimA, claimB].filter((r) => r.status === 409);
    assert.equal(successes.length, 1, 'Exactly one concurrent claim must succeed');
    assert.equal(conflicts.length, 1, 'Exactly one concurrent claim must fail with 409');
    assert.equal(successes[0].data.listing.remaining_quantity, 2);
    const winningToken = claimA.status === 201 ? claimer1Token : claimer2Token;
    const losingToken = claimA.status === 201 ? claimer2Token : claimer1Token;
    const winningClaim = successes[0].data.claim;
    assert.match(winningClaim.pickup_code, /^\d{6}$/);

    // Duplicate retry with same idempotency_key must NOT reduce stock again
    const retryRes = await apiFetch(baseUrl, '/claims', {
      method: 'POST',
      token: winningToken,
      body: { listing_id: listingId, quantity: 3, idempotency_key: winningToken === claimer1Token ? 'idem-key-a-1' : 'idem-key-b-1' },
    });
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.data.idempotent, true);
    assert.equal(retryRes.data.listing.remaining_quantity, 2);

    // Insufficient stock check
    const overClaim = await apiFetch(baseUrl, '/claims', {
      method: 'POST',
      token: losingToken,
      body: { listing_id: listingId, quantity: 4 },
    });
    assert.equal(overClaim.status, 409);
    console.log('   PASS');

    console.log('6. Testing pickup verification, wrong code, unauthorized verify, reuse prevention...');
    const unauthVerify = await apiFetch(baseUrl, '/claims/verify', {
      method: 'POST',
      token: losingToken,
      body: { claim_id: winningClaim.id, pickup_code: winningClaim.pickup_code },
    });
    assert.equal(unauthVerify.status, 403);

    const wrongCode = await apiFetch(baseUrl, '/claims/verify', {
      method: 'POST',
      token: donorToken,
      body: { claim_id: winningClaim.id, pickup_code: winningClaim.pickup_code === '123456' ? '654321' : '123456' },
    });
    assert.equal(wrongCode.status, 400);

    const validVerify = await apiFetch(baseUrl, '/claims/verify', {
      method: 'POST',
      token: donorToken,
      body: { claim_id: winningClaim.id, pickup_code: winningClaim.pickup_code },
    });
    assert.equal(validVerify.status, 200);
    assert.equal(validVerify.data.claim.status, 'collected');

    const reuseVerify = await apiFetch(baseUrl, '/claims/verify', {
      method: 'POST',
      token: donorToken,
      body: { claim_id: winningClaim.id, pickup_code: winningClaim.pickup_code },
    });
    assert.equal(reuseVerify.status, 409);
    console.log('   PASS');

    console.log('7. Testing reservation cancellation & stock restoration...');
    const cancelClaimRes = await apiFetch(baseUrl, '/claims', {
      method: 'POST',
      token: losingToken,
      body: { listing_id: listingId, quantity: 2, idempotency_key: 'cancel-test-key' },
    });
    assert.equal(cancelClaimRes.status, 201);
    assert.equal(cancelClaimRes.data.listing.remaining_quantity, 0);

    const cancelled = await apiFetch(baseUrl, `/claims/${cancelClaimRes.data.claim.id}/cancel`, {
      method: 'POST',
      token: losingToken,
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.stock_restored, true);
    const afterCancelListing = await apiFetch(baseUrl, `/listings/${listingId}`);
    assert.equal(afterCancelListing.data.listing.remaining_quantity, 2);
    console.log('   PASS');

    console.log('8. Testing Self-Healing Rescue Relay & duplicate restoration prevention...');
    const relayClaimRes = await apiFetch(baseUrl, '/claims', {
      method: 'POST',
      token: losingToken,
      body: { listing_id: listingId, quantity: 2, idempotency_key: 'relay-test-key' },
    });
    assert.equal(relayClaimRes.status, 201);
    // Force pickupDeadline into the past to simulate overdue hold
    await Claim.updateOne(
      { _id: relayClaimRes.data.claim.id },
      { $set: { pickupDeadline: new Date(Date.now() - 60000) } }
    );

    const [relay1, relay2] = await Promise.all([runRescueRelayCycle(), runRescueRelayCycle()]);
    assert.equal(relay1.releasedCount + relay2.releasedCount, 1, 'Must restore stock only once across concurrent runs');
    const afterRelayListing = await apiFetch(baseUrl, `/listings/${listingId}`);
    assert.equal(afterRelayListing.data.listing.remaining_quantity, 2);
    console.log('   PASS');

    console.log('9. Testing collected-only impact accounting...');
    const dash = await apiFetch(baseUrl, '/dashboard');
    assert.equal(dash.status, 200);
    assert.equal(dash.data.stats.meals_saved, 3, 'Only the 3 collected portions count toward meals_saved');
    assert.equal(dash.data.stats.completed_rescues, 1);
    assert.equal(dash.data.leaderboard.length, 1);
    assert.equal(dash.data.leaderboard[0].meals_saved, 3);
    console.log('   PASS');

    console.log('10. Testing handout /listings/parse alias, NGO bulk atomic claim + rollback, CSV export, and SSE stream...');
    const parseRes = await apiFetch(baseUrl, '/listings/parse', {
      method: 'POST',
      token: donorToken,
      body: { message: '30 veg thalis at Hall B for 60 mins', simulate_fallback: true },
    });
    assert.equal(parseRes.status, 200);
    assert.equal(parseRes.data.quantity, 30);

    const uploadFd2 = new FormData();
    uploadFd2.append('photos', new Blob([tinyPng], { type: 'image/png' }), 'paneer.png');
    uploadFd2.append('capture_source', 'gallery');
    const uploadResp2 = await fetch(`${baseUrl}/uploads/food`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${donorToken}` },
      body: uploadFd2,
    });
    const uploadedData2 = await uploadResp2.json();

    const listing2Res = await apiFetch(baseUrl, '/listings', {
      method: 'POST',
      token: donorToken,
      body: {
        food_name: 'Paneer Rice',
        quantity: 4,
        diet_type: 'veg',
        location: 'College Canteen',
        expiry: new Date(Date.now() + 70 * 60000).toISOString(),
        allergens: ['dairy'],
        allergen_status: 'verified',
        images: uploadedData2.images,
        confirmed: true,
      },
    });
    assert.equal(listing2Res.status, 201);
    const listing2Id = listing2Res.data.listing.id;

    // Atomic bulk rollback test: listingId has 2 left, listing2Id has 4 left -> asking 10 on listing2Id must roll back listingId too!
    const bulkRollback = await apiFetch(baseUrl, '/claims/bulk', {
      method: 'POST',
      token: losingToken,
      body: {
        items: [
          { listing_id: listingId, quantity: 1 },
          { listing_id: listing2Id, quantity: 10 },
        ],
      },
    });
    assert.equal(bulkRollback.status, 409);
    const checkListing1AfterRollback = await apiFetch(baseUrl, `/listings/${listingId}`);
    assert.equal(checkListing1AfterRollback.data.listing.remaining_quantity, 2, 'Rolled back batch 1 stock');

    // Valid atomic bulk manifest across both batches
    const bulkSuccess = await apiFetch(baseUrl, '/claims/bulk', {
      method: 'POST',
      token: losingToken,
      body: {
        items: [
          { listing_id: listingId, quantity: 2 },
          { listing_id: listing2Id, quantity: 3 },
        ],
      },
    });
    assert.equal(bulkSuccess.status, 201);
    assert.equal(bulkSuccess.data.manifest.length, 2);
    assert.equal(bulkSuccess.data.total_portions, 5);

    // Real CSV export check
    const csvResp = await fetch(`${baseUrl}/dashboard/export`);
    assert.equal(csvResp.status, 200);
    const csvText = await csvResp.text();
    assert.ok(csvText.includes('Claim ID,Food Item,Diet Type,Location,Donor,Portions Collected'));
    assert.ok(csvText.includes('Veg Thali'));

    // SSE stream check
    const sseController = new AbortController();
    const sseResp = await fetch(`${baseUrl}/events/stream`, { signal: sseController.signal });
    assert.equal(sseResp.status, 200);
    assert.ok(sseResp.headers.get('content-type')?.includes('text/event-stream'));
    sseController.abort();
    console.log('   PASS');

    console.log('\nALL MERN MONGODB TRANSACTION & SECURITY TESTS PASSED.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (conn?.db) {
      await conn.db.dropDatabase();
    }
    await disconnectDatabase();
    if (replSet) await replSet.stop();
  }
}

runIntegrationTests().catch((err) => {
  console.error('INTEGRATION TEST FAILED:', err);
  process.exit(1);
});
