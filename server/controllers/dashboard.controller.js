import { exportImpactCsv, getDonorDashboardStats, getImpactDashboardData } from '../services/impact.service.js';

export async function getImpact(_req, res, next) {
  try {
    const data = await getImpactDashboardData();
    return res.json(data);
  } catch (err) {
    return next(err);
  }
}

export async function getDonorDashboard(req, res, next) {
  try {
    const stats = await getDonorDashboardStats(req.user.id);
    return res.json({ stats, updated_at: new Date().toISOString() });
  } catch (err) {
    return next(err);
  }
}

export async function exportCsv(_req, res, next) {
  try {
    const csv = await exportImpactCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="feedone-impact-report.csv"');
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
}
