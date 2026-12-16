import { getOrderByIdForUser, listOrdersForUser } from '../services/order.service.js';

export async function getMyOrders(req, res, next) {
  try {
    const orders = await listOrdersForUser(req.user);
    return res.json({
      orders,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getOrder(req, res, next) {
  try {
    const order = await getOrderByIdForUser(req.params.id, req.user);
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
}

export async function getOrderTracking(req, res, next) {
  try {
    const order = await getOrderByIdForUser(req.params.id, req.user);
    return res.json({
      order_id: order.id,
      status: order.claim.status,
      fulfillment_method: order.claim.fulfillment_method,
      pickup_deadline: order.claim.pickup_deadline,
      delivery_status: order.delivery?.status || null,
      current_location: order.delivery?.current_location || null,
      timeline: order.timeline,
      order,
      server_time: order.server_time,
    });
  } catch (err) {
    return next(err);
  }
}
