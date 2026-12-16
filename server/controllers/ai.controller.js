import { extractDonationDetails, getSanitizedAiHealth } from '../services/ai/aiExtractor.js';

export function health(_req, res) {
  res.json(getSanitizedAiHealth());
}

export async function extract(req, res, next) {
  try {
    const { message, simulate_fallback } = req.validatedBody;
    const result = await extractDonationDetails(message, {
      forceFallback: Boolean(simulate_fallback),
    });

    return res.json({
      ...result,
      requires_confirmation: true,
      safety_notice: 'Review all fields carefully. SecondServe never certifies food safety or allergens using AI alone.',
    });
  } catch (err) {
    return next(err);
  }
}
