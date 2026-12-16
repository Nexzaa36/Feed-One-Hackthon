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
  phone: z.string().trim().max(24).optional(),
  contactSharingConsent: z.boolean().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  organization: z.string().trim().max(140).optional(),
  campusLocation: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(24).optional(),
  contactSharingConsent: z.boolean().optional(),
  dietaryPreferences: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  allergenRestrictions: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

export const provisionDeliveryPartnerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).max(128),
  phone: z.string().trim().min(7).max(24),
  organization: z.string().trim().max(140).optional(),
});

export const deliveryApprovalSchema = z.object({
  approval: z.enum(['approved', 'rejected', 'pending']),
});

const foodImageInputSchema = z.object({
  imageUrl: z.string().trim().min(1).max(500),
  storagePublicId: z.string().trim().min(1).max(200),
  uploadedAt: z.string().optional(),
  captureSource: z.enum(['camera', 'gallery']),
  captureTimestamp: z.string().nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  sizeBytes: z.number().int().positive().nullable().optional(),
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
  pickup_instructions: z.string().trim().max(400).optional(),
  storage_handling_notes: z.string().trim().max(300).optional(),
  donor_contact_preference: z.enum(['in_app_only', 'phone_on_reservation']).optional(),
  images: z
    .array(foodImageInputSchema)
    .min(1, 'At least one actual donor-uploaded food photo is required.')
    .max(3, 'Maximum 3 food photos allowed.'),
  ai_source: z.enum(['Groq AI', 'Gemini AI', 'Offline Smart Extraction', 'Manual', 'Ollama Local AI']).optional(),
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
  pickup_instructions: z.string().trim().max(400).optional(),
});

export const createClaimSchema = z.object({
  listing_id: z.string().trim().min(1, 'Listing ID is required'),
  quantity: z.coerce.number().int().positive('Please request at least 1 portion').max(500),
  fulfillment_method: z.enum(['self_pickup', 'delivery_partner']).default('self_pickup'),
  delivery_provider: z.enum(['campus_delivery', 'swiggy', 'zomato']).optional(),
  delivery_address: z.string().trim().max(240).optional(),
  dropoff_address: z.string().trim().max(240).optional(),
  contact_phone: z.string().trim().max(24).optional(),
  origin: z.string().trim().max(60).optional(),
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

export const requestExtensionSchema = z.object({
  requested_minutes: z.coerce.number().int().refine((v) => [5, 10, 15].includes(v), {
    message: 'Extension request must be 5, 10, or 15 minutes.',
  }),
  reason: z.string().trim().max(300).optional(),
});

export const reviewExtensionSchema = z.object({
  note: z.string().trim().max(300).optional(),
});

export const createDeliverySchema = z.object({
  claim_id: z.string().trim().min(1),
  provider: z.enum(['campus_delivery', 'swiggy', 'zomato']).default('campus_delivery'),
  dropoff_address: z.string().trim().min(4, 'Delivery address is required').max(240),
  contact_phone: z.string().trim().max(24).optional(),
});

export const updateDeliveryStatusSchema = z.object({
  status: z.enum([
    'GOING_TO_PICKUP',
    'ARRIVED_AT_PICKUP',
    'ON_THE_WAY',
    'ARRIVED_AT_DESTINATION',
    'CANCELLED',
    'FAILED',
  ]),
  note: z.string().trim().max(240).optional(),
});

export const courierPickupVerifySchema = z.object({
  pickup_code: z.string().trim().regex(/^\d{6}$/, 'Valid 6-digit pickup code is required'),
});

export const completeDeliverySchema = z.object({
  delivery_code: z.string().trim().regex(/^\d{6}$/, 'Valid 6-digit recipient delivery code is required'),
});

export const updateDeliveryLocationSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).max(5000).optional(),
});

export const aiExtractSchema = z.object({
  message: z.string().trim().min(2, 'Please describe the surplus food available.').max(1500),
  simulate_fallback: z.boolean().optional(),
});

export const pickupCheckSchema = z.object({
  listing_id: z.string().trim().min(1),
  origin: z.string().trim().min(1).max(60).default('library'),
});
