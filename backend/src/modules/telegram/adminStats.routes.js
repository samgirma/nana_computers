import { Router } from 'express';
import prisma from '../../config/prisma.js';
import { requireAdmin } from '../../middleware/telegramAuth.js';

const router = Router();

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
          totalInquiries: aggregates._sum.inquiryClicks || 0,
        },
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
