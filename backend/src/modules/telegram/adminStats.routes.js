import { Router } from 'express';
import prisma from '../../config/prisma.js';
import { requireAdmin } from '../../middleware/telegramAuth.js';
import { ensureShoppersTable } from './shopperTracker.js';

const router = Router();

async function getDmAndShopperMetrics() {
  let totalDms = 0;
  let totalDmThreads = 0;
  let unreadDms = 0;
  let totalShoppers = 0;
  let totalBotVisits = 0;
  let recentShoppers = [];

  try {
    await ensureShoppersTable();
  } catch {
    // ignore
  }

  let hasDmTable = false;
  try {
    const reg = await prisma.$queryRawUnsafe(`SELECT to_regclass('public.dm_messages')::text AS tbl`);
    hasDmTable = Boolean(reg?.[0]?.tbl);
  } catch {
    hasDmTable = false;
  }

  if (hasDmTable) {
    try {
      const dmStats = await prisma.$queryRawUnsafe(`
        SELECT
          COUNT(*) FILTER (WHERE sender_role = 'SHOPPER')::int AS "totalDms",
          COUNT(DISTINCT shopper_id)::int AS "totalDmThreads",
          COUNT(*) FILTER (WHERE is_read_by_admin = FALSE)::int AS "unreadDms"
        FROM dm_messages
      `);
      totalDms = dmStats[0]?.totalDms || 0;
      totalDmThreads = dmStats[0]?.totalDmThreads || 0;
      unreadDms = dmStats[0]?.unreadDms || 0;
    } catch {
      // ignore
    }
  }

  try {
    const shopperStats = hasDmTable
      ? await prisma.$queryRawUnsafe(`
          SELECT
            (
              SELECT COUNT(*)::int FROM (
                SELECT telegram_id AS sid FROM bot_shoppers WHERE is_admin = FALSE
                UNION
                SELECT DISTINCT shopper_id AS sid FROM dm_messages
              ) u
            ) AS "totalShoppers",
            (SELECT COALESCE(SUM(visits_count), 0)::int FROM bot_shoppers WHERE is_admin = FALSE) AS "totalBotVisits"
        `)
      : await prisma.$queryRawUnsafe(`
          SELECT
            COUNT(*)::int AS "totalShoppers",
            COALESCE(SUM(visits_count), 0)::int AS "totalBotVisits"
          FROM bot_shoppers
          WHERE is_admin = FALSE
        `);

    totalShoppers = shopperStats[0]?.totalShoppers || 0;
    totalBotVisits = shopperStats[0]?.totalBotVisits || 0;

    recentShoppers = await prisma.$queryRawUnsafe(`
      SELECT
        telegram_id AS "telegramId",
        first_name AS "firstName",
        last_name AS "lastName",
        username,
        visits_count AS "visitsCount",
        last_seen_at AS "lastSeenAt"
      FROM bot_shoppers
      WHERE is_admin = FALSE
      ORDER BY last_seen_at DESC
      LIMIT 8
    `);
  } catch {
    // ignore
  }

  return {
    totalDms,
    totalDmThreads,
    unreadDms,
    totalShoppers,
    totalBotVisits,
    recentShoppers,
  };
}

router.get('/system-stats', requireAdmin, async (_req, res, next) => {
  try {
    const [
      totalProducts,
      activeProducts,
      archivedProducts,
      outOfStockProducts,
      totalCategories,
      aggregates,
      categoriesWithListings,
      topProducts,
      recentProducts,
      dmAndShopper,
    ] = await Promise.all([
      prisma.listing.count(),
      prisma.listing.count({ where: { status: { not: 'ARCHIVED' } } }),
      prisma.listing.count({ where: { status: 'ARCHIVED' } }),
      prisma.listing.count({ where: { status: { not: 'ARCHIVED' }, stockQuantity: { lte: 0 } } }),
      prisma.category.count(),
      prisma.listing.aggregate({
        _sum: {
          viewsCount: true,
          inquiryClicks: true,
          stockQuantity: true,
        },
      }),
      prisma.category.findMany({
        select: {
          displayName: true,
          listings: {
            where: { status: { not: 'ARCHIVED' } },
            select: {
              stockQuantity: true,
              viewsCount: true,
              inquiryClicks: true,
            },
          },
        },
        orderBy: { displayName: 'asc' },
      }),
      prisma.listing.findMany({
        where: { status: { not: 'ARCHIVED' } },
        orderBy: [{ inquiryClicks: 'desc' }, { viewsCount: 'desc' }],
        take: 6,
        select: {
          id: true,
          title: true,
          price: true,
          stockQuantity: true,
          viewsCount: true,
          inquiryClicks: true,
          category: { select: { displayName: true } },
        },
      }),
      prisma.listing.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 6,
        select: {
          id: true,
          title: true,
          status: true,
          stockQuantity: true,
          updatedAt: true,
        },
      }),
      getDmAndShopperMetrics(),
    ]);

    const inStockProducts = Math.max(0, activeProducts - outOfStockProducts);

    const stockDistribution = [
      { name: 'In Stock', value: inStockProducts, color: '#22c55e' },
      { name: 'Out of Stock', value: outOfStockProducts, color: '#f59e0b' },
      { name: 'Archived', value: archivedProducts, color: '#64748b' },
    ];

    const categoryBreakdown = categoriesWithListings.map((cat) => ({
      name: cat.displayName,
      products: cat.listings.length,
      stockUnits: cat.listings.reduce((sum, l) => sum + (l.stockQuantity || 0), 0),
      views: cat.listings.reduce((sum, l) => sum + (l.viewsCount || 0), 0),
      inquiries: cat.listings.reduce((sum, l) => sum + (l.inquiryClicks || 0), 0),
    }));

    return res.json({
      success: true,
      data: {
        updatedAt: new Date().toISOString(),
        stockSummary: {
          totalProducts,
          activeProducts,
          inStockProducts,
          outOfStockProducts,
          archivedProducts,
          totalUnitsInStock: aggregates._sum.stockQuantity || 0,
          totalCategories,
        },
        engagement: {
          totalViews: aggregates._sum.viewsCount || 0,
          totalInquiries: (aggregates._sum.inquiryClicks || 0) + dmAndShopper.totalDms,
          totalDms: dmAndShopper.totalDms,
          totalDmThreads: dmAndShopper.totalDmThreads,
          unreadDms: dmAndShopper.unreadDms,
          totalShoppers: dmAndShopper.totalShoppers,
          totalBotVisits: dmAndShopper.totalBotVisits,
        },
        recentShoppers: dmAndShopper.recentShoppers,
        stockDistribution,
        categoryBreakdown,
        topProducts: topProducts.map((p) => ({
          id: p.id,
          title: p.title,
          price: Number(p.price) || 0,
          stockQuantity: p.stockQuantity,
          viewsCount: p.viewsCount,
          inquiryClicks: p.inquiryClicks,
          category: p.category?.displayName || 'Device',
        })),
        recentProducts,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
