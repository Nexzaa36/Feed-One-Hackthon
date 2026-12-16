import { approveExtension, listExtensionsForUser, rejectExtension } from '../services/extension.service.js';

export async function getMyExtensions(req, res, next) {
  try {
    const extensions = await listExtensionsForUser(req.user);
    return res.json({
      extensions,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function approveExtensionHandler(req, res, next) {
  try {
    const result = await approveExtension({
      extensionId: req.params.id,
      donorId: req.user.id,
      note: req.validatedBody?.note || '',
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json({
      message: 'Pickup extension approved.',
      extension: result.extension,
      pickup_deadline: result.new_deadline || result.extension?.proposed_deadline,
    });
  } catch (err) {
    return next(err);
  }
}

export async function rejectExtensionHandler(req, res, next) {
  try {
    const result = await rejectExtension({
      extensionId: req.params.id,
      donorId: req.user.id,
      note: req.validatedBody?.note || '',
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json({
      message: 'Pickup extension request rejected.',
      extension: result.extension,
    });
  } catch (err) {
    return next(err);
  }
}
