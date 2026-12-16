import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  role: z.enum(['donor', 'claimer'], {
    error: 'Public registration only allows donor or claimer roles.',
  }),
  organization: z.string().trim().max(140).optional(),
  campusLocation: z.string().trim().max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  organization: z.string().trim().max(140).optional(),
  campusLocation: z.string().trim().max(120).optional(),
  dietaryPreferences: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  allergenRestrictions: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

export const createListingSchema = z.object({
  food_name: z.string().trim().min(2, 'Food name is required').max(140),
  quantity: z.coerce.number().int().positive('Quantity must be a positive integer').max(5000),
  diet_type: z.enum(['veg', 'non-veg', 'vegan']),
  location: z.string().trim().min(2, 'Pickup location is required').max(140),
  expiry: z.string().min(1, 'Expiry timestamp is required'),
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  allergen_status: z.enum(['verified', 'unverified', 'unknown']).default('unknown'),
  notes: z.string().trim().max(600).nullable().optional(),
  description: z.string().trim().max(600).nullable().optional(),
  ai_source: z.enum(['Gemini AI', 'Offline Smart Extraction', 'Manual', 'Ollama Local AI']).optional(),
  confirmed: z.literal(true, {
    error: 'Donor confirmation is required before publishing.',
  }),
});

export const updateListingSchema = z.object({
  food_name: z.string().trim().min(2).max(140).optional(),
  quantity: z.coerce.number().int().positive().max(5000).optional(),
  diet_type: z.enum(['veg', 'non-veg', 'vegan']).optional(),
  location: z.string().trim().min(2).max(140).optional(),
  expiry: z.string().optional(),
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  allergen_status: z.enum(['verified', 'unverified', 'unknown']).optional(),
  notes: z.string().trim().max(600).nullable().optional(),
});

export const createClaimSchema = z.object({
  listing_id: z.string().trim().min(1, 'Listing ID is required'),
  quantity: z.coerce.number().int().positive('Please request at least 1 portion').max(500),
  idempotency_key: z.string().trim().min(6).max(128).optional(),
});

export const bulkClaimSchema = z.object({
  items: z
    .array(
      z.object({
        listing_id: z.string().trim().min(1, 'Listing ID is required'),
        quantity: z.coerce.number().int().positive().max(500),
      })
    )
    .min(1, 'Select at least one batch for bulk rescue')
    .max(10, 'Maximum 10 batches per bulk rescue manifest'),
  idempotency_key: z.string().trim().min(6).max(128).optional(),
});

export const verifyClaimSchema = z
  .object({
    claim_id: z.string().trim().optional(),
    listing_id: z.string().trim().optional(),
    pickup_code: z.string().trim().regex(/^\d{6}$/, 'Pickup code must be a valid 6-digit number'),
  })
  .refine((d) => Boolean(d.claim_id || d.listing_id), {
    message: 'Either claim_id or listing_id is required.',
  });

export const aiExtractSchema = z.object({
  message: z.string().trim().min(2, 'Please describe the surplus food available.').max(1500),
  simulate_fallback: z.boolean().optional(),
});

export const pickupCheckSchema = z.object({
  listing_id: z.string().trim().min(1),
  origin: z.string().trim().min(1).max(60).default('library'),
});
