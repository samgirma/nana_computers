import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import prisma from '../src/config/prisma.js';
import { DEFAULT_CATEGORIES } from '../src/modules/properties/defaultCategories.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EXPORT_DIR = process.env.EXPORT_DIR || '/home/noxcypher/tmp/nano_comp';
const HTML_PATH = path.join(EXPORT_DIR, 'messages.html');
const OUTPUT_IMG_DIR = path.resolve(__dirname, '../../public-website/public/catalog-images');

function decodeHtml(str) {
  return str
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\u00a0/g, ' ')
    .trim();
}

function stripLeadingEmojis(str) {
  return str
    .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D\s✨🪁🚀🔥💎💻🖥📺💾🛠🎨🔋✔️📍📞💰💸📦📀🔗🛡️📏⚖️🏷️🌡️❄️⚡📋👉📱]+/gu, '')
    .trim();
}

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'item';
}

function parsePosts(html) {
  const msgRegex = /<div class="message default clearfix([^"]*)"[^>]*>([\s\S]*?)(?=<div class="message |$)/g;
  const posts = [];
  let m;
  while ((m = msgRegex.exec(html)) !== null) {
    const isJoined = m[1].includes('joined');
    const block = m[2];
    const photos = [...block.matchAll(/href="(photos\/[^"]+)"/g)].map((x) => x[1]);
    const textMatch = block.match(/<div class="text">([\s\S]*?)<\/div>/);
    const text = textMatch ? decodeHtml(textMatch[1]) : '';
    if (!isJoined || posts.length === 0 || (posts[posts.length - 1].text && text)) {
      posts.push({ photos: [...photos], text });
    } else {
      posts[posts.length - 1].photos.push(...photos);
      if (text) posts[posts.length - 1].text += (posts[posts.length - 1].text ? '\n' : '') + text;
    }
  }
  return posts.filter((p) => p.text.trim().length > 0);
}

function classifyCategory(text) {
  const t = text.toLowerCase();
  const isLaptopLike = /\b(elite\s*book|pavilion|thinkpad|latitude|zbook|notebook|dragonfly|laptop)\b/i.test(t);
  if (/\b(macbook|ipad|surface tablet)\b/i.test(t)) return 'IPADS_MACBOOKS';
  if (/\b(optiplex|thinkcentre|micro tower|desktop system|micro tower desktop)\b/i.test(t)) return 'DESKTOPS';
  if (/\b(monitor)\b/i.test(t) && !isLaptopLike && !/\b(optiplex|desktop)\b/i.test(t)) return 'MONITORS';
  if (/\b(gtx|rtx)\b/i.test(t) && !isLaptopLike && /\b(gpu|graphics|galax|gddr6)\b/i.test(t)) return 'GRAPHICS_CARDS';
  if (!isLaptopLike && /\b(ssd|nvme|hard disk|ram|ddr3|ddr4|ddr5|seagate|my passport|trancend|transcend|sandisk|sdssde|lexar|wd blue|ninix)\b/i.test(t)) {
    return 'STORAGE_RAM';
  }
  if (!isLaptopLike && /\b(cable|hdmi|connector|type-c)\b/i.test(t)) return 'ACCESSORIES';
  return 'LAPTOPS';
}

function detectBrand(text, title) {
  const combined = `${title} ${text}`;
  const brands = [
    ['HP', /\b(hp|elitebook|pavilion|zbook|dragonfly)\b/i],
    ['Dell', /\b(dell|optiplex|latitude)\b/i],
    ['Lenovo', /\b(lenovo|thinkpad|thinkcentre)\b/i],
    ['Apple', /\b(apple|macbook|ipad)\b/i],
    ['Microsoft', /\b(microsoft|surface)\b/i],
    ['WD', /\b(wd|western digital)\b/i],
    ['SanDisk', /\b(sandisk|sdssde)\b/i],
    ['Seagate', /\b(seagate)\b/i],
    ['Transcend', /\b(trancend|transcend)\b/i],
    ['Lexar', /\b(lexar)\b/i],
    ['Acer', /\b(acer)\b/i],
    ['Nvidia', /\b(nvidia|galax|gtx|rtx)\b/i],
    ['Glowy', /\b(glowy)\b/i],
    ['Ninix', /\b(ninix)\b/i],
    ['Nitu', /\b(nitu)\b/i],
  ];
  for (const [name, rx] of brands) {
    if (rx.test(combined)) return name;
  }
  return 'Generic';
}

function extractPrice(text) {
  // Prefer explicit "Price ..." line first
  const explicit = text.match(/price[:\s]*([\d,]{3,})\s*(?:birr|etb)?/i);
  if (explicit) return parseInt(explicit[1].replace(/,/g, ''), 10);

  // Money bag emoji or Birr suffix
  const birrMatch = text.match(/([\d,]{3,})\s*(?:birr|etb)/i);
  if (birrMatch) return parseInt(birrMatch[1].replace(/,/g, ''), 10);

  const bagMatch = text.match(/💰\s*([\d,]{3,})/);
  if (bagMatch) return parseInt(bagMatch[1].replace(/,/g, ''), 10);

  return 0;
}

function extractTitle(text) {
  const lines = text.split('\n').map((l) => stripLeadingEmojis(l)).filter(Boolean);
  if (lines.length === 0) return 'Nano Computech Product';
  let first = lines[0];
  if (/^product specifications/i.test(first)) {
    const modelMatch = text.match(/Model Number[^:]*:\s*([A-Z0-9-]+)/i);
    return modelMatch ? `SanDisk Portable SSD 1TB (${modelMatch[1]})` : 'SanDisk Portable SSD 1TB';
  }
  // Clean trailing colon or punctuation
  first = first.replace(/[:\s]+$/, '').trim();
  if (first.length > 90) first = first.slice(0, 87).trim() + '...';
  return first;
}

function extractAttributes(text, categoryName, brand) {
  const attrs = {
    brand,
    currency: 'ETB',
    condition: /\b(brand new|packed new)\b/i.test(text)
      ? 'New'
      : /\b(almost new|2 days used|0 days)\b/i.test(text)
        ? 'Like New'
        : 'Refurbished / Grade A',
  };

  const ramMatch = text.match(/\b(\d+\s*GB)\s*(?:DDR\dL?)?\s*Ram\b/i) || text.match(/\bRAM\s*[:\s]*(\d+\s*GB(?:\s*DDR\d)?)/i);
  if (ramMatch) attrs.ram = ramMatch[1].toUpperCase().replace(/\s+/g, '');

  const storageMatch = text.match(/\b(\d+(?:GB|TB)\s*(?:NVMe\s*)?(?:SSD|HDD|Hard Disk)(?:\s*\+\s*\d+(?:GB|TB)\s*(?:SSD|HDD))?)/i);
  if (storageMatch) attrs.storage = storageMatch[1].trim();

  const cpuMatch = text.match(/(?:Intel(?:®)?\s*)?(Core™?\s*i[3579](?:\s+\d+(?:th|nd|rd|st)\s*Gen(?:eration)?)?)/i);
  if (cpuMatch) attrs.processor = cpuMatch[1].replace(/™|®/g, '').replace(/\s+/g, ' ').trim();

  const screenMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:”|"|-?inch)/i);
  if (screenMatch) attrs.screenSize = `${screenMatch[1]}"`;

  const gpuMatch = text.match(/(Nvidia\s+(?:GTX|RTX)\s+[A-Z0-9\s]+?(?:4GB|6GB|8GB|12GB)?|Intel\(R\)\s*Iris\(R\)\s*Xe\s*Graphics)/i);
  if (gpuMatch) attrs.gpu = gpuMatch[1].trim();

  if (categoryName === 'GRAPHICS_CARDS') {
    const vram = text.match(/\b(4GB|6GB|8GB|12GB|16GB)\b/i);
    if (vram) attrs.vram = vram[1].toUpperCase();
  }
  if (categoryName === 'MONITORS') {
    const res = text.match(/\b(2K|4K|1920x1080|Full HD|FHD|QHD)\b/i);
    if (res) attrs.resolution = res[1].toUpperCase();
  }
  if (categoryName === 'STORAGE_RAM') {
    const iface = text.match(/\b(NVMe|PCIe Gen3 x4|SATA III|USB 3\.2 Gen 2|USB 3\.1|USB-C|DDR4|DDR3L|DDR5)\b/i);
    if (iface) attrs.interface = iface[1];
  }

  return attrs;
}

async function optimizePhoto(srcRelPath, destFilename) {
  const srcPath = path.join(EXPORT_DIR, srcRelPath);
  if (!fs.existsSync(srcPath)) return null;
  const destPath = path.join(OUTPUT_IMG_DIR, destFilename);
  await sharp(srcPath)
    .rotate()
    .resize(1000, 1000, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(destPath);
  return `/catalog-images/${destFilename}`;
}

async function main() {
  if (!fs.existsSync(HTML_PATH)) {
    throw new Error(`Channel export not found at ${HTML_PATH}`);
  }
  fs.mkdirSync(OUTPUT_IMG_DIR, { recursive: true });

  console.log('1. Upserting DEFAULT_CATEGORIES...');
  const categoryMap = new Map();
  for (const cat of DEFAULT_CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { name: cat.name },
      update: {
        displayName: cat.displayName,
        icon: cat.icon,
        schemaRules: cat.schemaRules,
      },
      create: cat,
    });
    categoryMap.set(cat.name, record.id);
  }
  console.log(`   Synced ${categoryMap.size} categories.`);

  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const posts = parsePosts(html);
  console.log(`2. Parsed ${posts.length} distinct posts from messages.html.`);

  const titleCounts = new Map();
  let created = 0;
  let updated = 0;

  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
    const baseTitle = extractTitle(post.text);
    const count = (titleCounts.get(baseTitle) || 0) + 1;
    titleCounts.set(baseTitle, count);

    const categoryName = classifyCategory(post.text);
    const categoryId = categoryMap.get(categoryName);
    const brand = detectBrand(post.text, baseTitle);
    const price = extractPrice(post.text);
    const attributes = extractAttributes(post.text, categoryName, brand);
    if (i < 6 || price >= 90000) {
      attributes.isFeatured = true;
    }

    // Disambiguate duplicate titles so all 40 posts stay distinct
    let title = baseTitle;
    if (count > 1) {
      const cpuTag = attributes.processor ? ` (${attributes.processor})` : '';
      title = cpuTag && !baseTitle.includes(attributes.processor)
        ? `${baseTitle}${cpuTag}`
        : `${baseTitle} #${count}`;
    }

    const slug = `${String(i + 1).padStart(2, '0')}-${slugify(title)}`;
    const selectedPhotos = post.photos.slice(0, 5);
    const imageUrls = [];
    for (let j = 0; j < selectedPhotos.length; j++) {
      const url = await optimizePhoto(selectedPhotos[j], `${slug}-${j + 1}.webp`);
      if (url) imageUrls.push(url);
    }

    const existing = await prisma.listing.findFirst({
      where: { title },
    });

    const data = {
      title,
      description: post.text,
      price,
      status: 'AVAILABLE',
      images: imageUrls,
      attributes,
      categoryId,
      stockQuantity: 1,
    };

    if (existing) {
      await prisma.listing.update({ where: { id: existing.id }, data });
      updated++;
    } else {
      await prisma.listing.create({ data });
      created++;
    }

    console.log(`   [${i + 1}/${posts.length}] ${categoryName.padEnd(15)} | ${String(price).padStart(7)} ETB | ${imageUrls.length} imgs | ${title}`);
  }

  console.log(`\nDone! Created: ${created}, Updated: ${updated}, Total imported: ${posts.length}`);
}

main()
  .catch((err) => {
    console.error('Import failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
