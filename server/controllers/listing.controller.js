import {
  cancelFoodListing,
  createFoodListing,
  getActiveListings,
  getDonorListings,
  getListingById,
  updateFoodListing,
} from '../services/listing.service.js';

export async function listActive(req, res, next) {
  try {
    const { search, diet, allergen, exclude_allergen, origin } = req.query;
    const listings = await getActiveListings({
      search: search ? String(search) : undefined,
      diet: diet ? String(diet) : undefined,
      allergen: allergen ? String(allergen) : undefined,
      excludeAllergen: exclude_allergen ? String(exclude_allergen) : undefined,
      origin: origin ? String(origin) : 'library',
    });
    return res.json({
      listings,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function listMine(req, res, next) {
  try {
    const listings = await getDonorListings(req.user.id);
    return res.json({
      listings,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const listing = await getListingById(req.params.id, req.query.origin ? String(req.query.origin) : 'library');
    return res.json({ listing });
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const listing = await createFoodListing(req.user.id, req.validatedBody);
    return res.status(201).json({ listing });
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const listing = await updateFoodListing(req.params.id, req.user.id, req.validatedBody);
    return res.json({ listing });
  } catch (err) {
    return next(err);
  }
}

export async function remove(req, res, next) {
  try {
    const listing = await cancelFoodListing(req.params.id, req.user.id);
    return res.json({ message: 'Listing cancelled.', listing });
  } catch (err) {
    return next(err);
  }
}
