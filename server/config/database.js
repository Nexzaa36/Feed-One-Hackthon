import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDatabase(uriOverride = null, dbNameOverride = null) {
  const uri = (uriOverride || env.mongodbUri || '').trim();
  const dbName = (dbNameOverride || env.mongodbDbName || 'secondserve').trim();

  if (!uri) {
    throw new Error(
      'MONGODB_URI is not configured. Set MONGODB_URI in .env to a MongoDB Atlas or local MongoDB replica-set URI.'
    );
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    dbName,
    serverSelectionTimeoutMS: 8000,
  });

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function getDatabaseHealth() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    state: states[mongoose.connection.readyState] || 'unknown',
    name: mongoose.connection.name || env.mongodbDbName,
  };
}
