import prisma from '../../config/prisma.js';
import { cleanupImages } from '../../utils/imageProcessor.js';

function mapListingToProduct(listing) {
  const attrs = listing.attributes && typeof listing.attributes === 'object' ? listing.attributes : {};
  const images = (listing.images || []).map((p) => {
    if (p.startsWith('http') || p.startsWith('/')) return p;
    return `/${p}`;
  });

  const stockQuantity = listing.stockQuantity ?? 0;
  const isActive = listing.status !== 'ARCHIVED';
  const inStock = isActive && stockQuantity > 0;
  const isFeatured = Boolean(attrs.isFeatured || attrs.priority === 'TOP_PRIORITY' || attrs.priority === 'FEATURED');

  return {
    id: listing.id,
    title: listing.title,
    description: listing.description || '',
    price: parseFloat(listing.price) || 0,
    currency: attrs.currency || 'ETB',
    category: listing.category?.displayName || 'Device',
    categoryId: listing.categoryId,
    brand: attrs.brand || '',
    imageUrl: images[0] || '',
    images,
    inStock,
    stockQuantity,
    isActive,
    status: listing.status,
    isFeatured,
    featured: isFeatured,
    attributes: attrs,
    createdAt: listing.createdAt,
    updatedAt: listing.updatedAt,
  };
}

async function resolveCategoryId(categoryId, categoryName) {
  if (categoryId) {
    const found = await prisma.category.findUnique({ where: { id: categoryId } });
    if (found) return found.id;
  }
  if (categoryName) {
    const found = await prisma.category.findFirst({
      where: {
        OR: [
          { displayName: { equals: categoryName, mode: 'insensitive' } },
          { name: { equals: categoryName, mode: 'insensitive' } },
        ],
      },
    });
    if (found) return found.id;
  }
  const fallback = await prisma.category.findFirst({ orderBy: { createdAt: 'asc' } });
  return fallback?.id || null;
}

export async function listProducts(req, res, next) {
  try {
    const {
      category,
      q,
      includeArchived,
      all,
      featured,
      inStock,
      statusFilter,
      page = '1',
      limit = '12',
    } = req.query;
    const where = {};

    const showArchived = Boolean(req.isAdmin && (includeArchived === 'true' || all === 'true'));

    if (req.isAdmin && statusFilter) {
      if (statusFilter === 'archived') {
        where.status = 'ARCHIVED';
      } else if (statusFilter === 'in_stock') {
        where.status = { not: 'ARCHIVED' };
        where.stockQuantity = { gt: 0 };
      } else if (statusFilter === 'out') {
        where.status = { not: 'ARCHIVED' };
        where.stockQuantity = { lte: 0 };
      } else if (!showArchived) {
        where.status = { not: 'ARCHIVED' };
      }
    } else if (!showArchived) {
      where.status = { not: 'ARCHIVED' };
    }

    if (category && category !== 'All') {
      const cat = await prisma.category.findFirst({
        where: {
          OR: [
            { id: String(category) },
            { displayName: { equals: String(category), mode: 'insensitive' } },
            { name: { equals: String(category), mode: 'insensitive' } },
          ],
        },
      });
      if (cat) {
        where.categoryId = cat.id;
      }
    }

    if (q && typeof q === 'string' && q.trim()) {
      where.OR = [
        { title: { contains: q.trim(), mode: 'insensitive' } },
        { description: { contains: q.trim(), mode: 'insensitive' } },
      ];
    }

    if (inStock === 'true') {
      where.stockQuantity = { gt: 0 };
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const take = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 12));
    const skip = (pageNum - 1) * take;

    const [listings, total] = await Promise.all([
      prisma.listing.findMany({
        where,
        include: { category: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.listing.count({ where }),
    ]);

    let products = listings.map(mapListingToProduct);

    if (featured === 'true') {
      products = products.filter((p) => p.isFeatured);
    }

    return res.json({
      success: true,
      data: products,
      pagination: {
        page: pageNum,
        limit: take,
        total,
        totalPages: Math.max(1, Math.ceil(total / take)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getProduct(req, res, next) {
  try {
    const listing = await prisma.listing.findUnique({
      where: { id: req.params.id },
      include: { category: true },
    });

    if (!listing || (listing.status === 'ARCHIVED' && !req.isAdmin)) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }

    return res.json({ success: true, data: mapListingToProduct(listing) });
  } catch (err) {
    return next(err);
  }
}

function parseBool(val) {
  if (val === undefined || val === null) return undefined;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') return val.toLowerCase() === 'true';
  return Boolean(val);
}

function parseJson(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(String(val));
  } catch {
    return fallback;
  }
}

export async function createProduct(req, res, next) {
  try {
    const {
      title,
      price,
      currency,
      category,
      categoryId,
      description,
      imageUrl,
      images,
      existingImages,
      featured,
      isFeatured,
      inStock,
      stockQuantity,
      brand,
      attributes,
      isActive,
    } = req.body;

    if (!title || price === undefined || price === null || Number.isNaN(Number(price))) {
      return res.status(400).json({
        success: false,
        error: 'Valid title and numeric price are required',
      });
    }

    const resolvedCategoryId = await resolveCategoryId(categoryId, category);
    if (!resolvedCategoryId) {
      return res.status(400).json({
        success: false,
        error: 'No category found. Please seed or create a category first.',
      });
    }

    const parsedExisting = parseJson(existingImages, []);
    const baseUrls = Array.isArray(parsedExisting)
      ? parsedExisting.filter((u) => typeof u === 'string' && u.trim())
      : Array.isArray(images)
        ? images.filter(Boolean)
        : imageUrl
          ? [String(imageUrl).trim()]
          : [];

    const uploadedUrls = Array.isArray(req.images) ? req.images : [];
    const resolvedImages = [...baseUrls, ...uploadedUrls].slice(0, 5);

    const parsedInStock = parseBool(inStock);
    const resolvedStock = stockQuantity !== undefined
      ? Math.max(0, parseInt(String(stockQuantity), 10) || 0)
      : parsedInStock === false
        ? 0
        : 1;

    const parsedAttrs = parseJson(attributes, {});
    const parsedFeatured = parseBool(featured ?? isFeatured);
    const parsedActive = parseBool(isActive);

    const mergedAttributes = {
      ...(parsedAttrs && typeof parsedAttrs === 'object' ? parsedAttrs : {}),
      ...(brand ? { brand: String(brand).trim() } : {}),
      ...(currency ? { currency: String(currency).trim().toUpperCase() } : {}),
      isFeatured: Boolean(parsedFeatured || parsedAttrs?.priority === 'TOP_PRIORITY' || parsedAttrs?.priority === 'FEATURED'),
    };

    const listing = await prisma.listing.create({
      data: {
        title: String(title).trim(),
        description: description ? String(description).trim() : '',
        price: Number(price),
        images: resolvedImages,
        attributes: mergedAttributes,
        categoryId: resolvedCategoryId,
        stockQuantity: resolvedStock,
        status: parsedActive === false ? 'ARCHIVED' : 'AVAILABLE',
      },
      include: { category: true },
    });

    return res.status(201).json({ success: true, data: mapListingToProduct(listing) });
  } catch (err) {
    return next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const existing = await prisma.listing.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }

    const {
      title,
      price,
      currency,
      category,
      categoryId,
      description,
      imageUrl,
      images,
      existingImages,
      featured,
      isFeatured,
      inStock,
      stockQuantity,
      brand,
      attributes,
      isActive,
      status,
    } = req.body;

    const existingAttrs = existing.attributes && typeof existing.attributes === 'object'
      ? existing.attributes
      : {};

    const parsedAttrs = parseJson(attributes, {});
    const nextAttrs = {
      ...existingAttrs,
      ...(parsedAttrs && typeof parsedAttrs === 'object' ? parsedAttrs : {}),
    };

    if (brand !== undefined) nextAttrs.brand = String(brand).trim();
    if (currency !== undefined) nextAttrs.currency = String(currency).trim().toUpperCase();
    if (featured !== undefined || isFeatured !== undefined) {
      nextAttrs.isFeatured = Boolean(parseBool(featured ?? isFeatured));
    }

    const data = { attributes: nextAttrs };

    if (title !== undefined) data.title = String(title).trim();
    if (description !== undefined) data.description = String(description).trim();
    if (price !== undefined && !Number.isNaN(Number(price))) data.price = Number(price);

    if (categoryId !== undefined || category !== undefined) {
      const resolved = await resolveCategoryId(categoryId, category);
      if (resolved) data.categoryId = resolved;
    }

    const uploadedUrls = Array.isArray(req.images) ? req.images : [];
    const hasExistingImagesParam = existingImages !== undefined;
    if (hasExistingImagesParam || uploadedUrls.length > 0) {
      const parsedExisting = hasExistingImagesParam
        ? parseJson(existingImages, [])
        : existing.images || [];
      const kept = Array.isArray(parsedExisting)
        ? parsedExisting.filter((u) => typeof u === 'string' && u.trim())
        : [];
      data.images = [...kept, ...uploadedUrls].slice(0, 5);
    } else if (Array.isArray(images)) {
      data.images = images.filter(Boolean).slice(0, 5);
    } else if (imageUrl !== undefined) {
      data.images = imageUrl ? [String(imageUrl).trim()] : [];
    }

    const parsedInStock = parseBool(inStock);
    if (stockQuantity !== undefined) {
      data.stockQuantity = Math.max(0, parseInt(String(stockQuantity), 10) || 0);
    } else if (parsedInStock !== undefined) {
      data.stockQuantity = parsedInStock ? Math.max(1, existing.stockQuantity || 1) : 0;
    }

    const parsedActive = parseBool(isActive);
    if (parsedActive !== undefined) {
      data.status = parsedActive ? 'AVAILABLE' : 'ARCHIVED';
    } else if (status !== undefined) {
      data.status = status;
    }

    const updated = await prisma.listing.update({
      where: { id: req.params.id },
      data,
      include: { category: true },
    });

    return res.json({ success: true, data: mapListingToProduct(updated) });
  } catch (err) {
    return next(err);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const existing = await prisma.listing.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }

    if (req.query.hard === 'true') {
      await prisma.listing.delete({ where: { id: req.params.id } });
      if (Array.isArray(existing.images) && existing.images.length > 0) {
        cleanupImages(existing.images).catch(() => {});
      }
      return res.json({ success: true, message: 'Product permanently deleted' });
    }

    const archived = await prisma.listing.update({
      where: { id: req.params.id },
      data: { status: 'ARCHIVED' },
      include: { category: true },
    });

    return res.json({
      success: true,
      message: 'Product archived',
      data: mapListingToProduct(archived),
    });
  } catch (err) {
    return next(err);
  }
}
