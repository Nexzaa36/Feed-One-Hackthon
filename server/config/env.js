import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  mongodbDbName: (process.env.MONGODB_DB_NAME || 'secondserve').trim(),
  jwtSecret: (process.env.JWT_SECRET || 'dev-only-jwt-secret-override-in-production').trim(),
  jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '1d').trim(),
  clientUrl: (process.env.CLIENT_URL || process.env.CORS_ORIGIN || 'http://localhost:5173').trim(),
  aiProvider: (process.env.AI_PROVIDER || 'groq').trim().toLowerCase(),
  groqApiKey: (process.env.GROQ_API_KEY || '').trim(),
  groqModel: (process.env.GROQ_MODEL || 'openai/gpt-oss-20b').trim(),
  geminiEnabled: process.env.GEMINI_ENABLED === 'true',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || '').trim(),
  ollamaBaseUrl: (process.env.OLLAMA_BASE_URL || '').trim(),
  ollamaModel: (process.env.OLLAMA_MODEL || '').trim(),
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 8000,
  aiFallbackEnabled: process.env.AI_FALLBACK_ENABLED !== 'false',
  enableDemoSeed: false,
  pickupHoldMinutes: Math.max(5, Number(process.env.PICKUP_HOLD_MINUTES) || 15),
  maxExtensionMinutes: Math.min(15, Math.max(5, Number(process.env.MAX_EXTENSION_MINUTES) || 15)),
  maxExtensionsPerClaim: Math.max(1, Number(process.env.MAX_EXTENSIONS_PER_CLAIM) || 1),
  rescueRelayIntervalMs: Math.max(5000, Number(process.env.RESCUE_RELAY_INTERVAL_MS) || 10000),
  cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
  cloudinaryApiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
  cloudinaryApiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  maxImageSizeMb: Math.max(1, Number(process.env.MAX_IMAGE_SIZE_MB) || 5),
  enableCampusDelivery: process.env.ENABLE_CAMPUS_DELIVERY !== 'false',
  enableSwiggyDelivery: process.env.ENABLE_SWIGGY_DELIVERY === 'true',
  enableZomatoDelivery: process.env.ENABLE_ZOMATO_DELIVERY === 'true',
};
