import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Artisan from '../models/Artisan.js';
import Attendance from '../models/Attendance.js';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import Product from '../models/Product.js';
import Production from '../models/Production.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import QualityCheck from '../models/QualityCheck.js';
import RawMaterial from '../models/RawMaterial.js';
import StockMovement from '../models/StockMovement.js';
import Supplier from '../models/Supplier.js';
import User from '../models/User.js';
import WorkAssignment from '../models/WorkAssignment.js';
import { seedDemoUsers } from './seedUsers.js';

const KOTTRAVAI_PRODUCTS = [
  {
    sku: 'KTV-001',
    name: 'Handcrafted Coconut Shell Coffee Mug Set – Eco-Friendly Natural Tea & Coffee Cups',
    category: 'Coconut Shell Products',
    sellingPrice: 1999,
    unit: 'set',
    image: '/assets/products/ktv-001.webp',
    finishedStock: 28,
    estimatedProductionHours: 6,
    description:
      'Eco-friendly handcrafted coconut shell coffee mug set finished with smooth natural oil polish.',
  },
  {
    sku: 'KTV-002',
    name: 'Kottravai Handmade Coconut Shell Tea Cups (Pack of 2) – Eco-Friendly Natural Coffee & Tea Mugs',
    category: 'Coconut Shell Products',
    sellingPrice: 360,
    unit: 'pack',
    image: '/assets/products/ktv-002.webp',
    finishedStock: 42,
    estimatedProductionHours: 3,
    description:
      'Handcrafted pack of two sustainable coconut shell tea cups with natural wood grain.',
  },
  {
    sku: 'KTV-003',
    name: 'Kottravai Handmade Coconut Shell Bowl – Eco-Friendly Natural Serving Bowl for Fruits, Snacks & Salads',
    category: 'Coconut Shell Products',
    sellingPrice: 175,
    unit: 'piece',
    image: '/assets/products/ktv-003.webp',
    finishedStock: 65,
    estimatedProductionHours: 2,
    description:
      'Sanded natural coconut shell serving bowl ideal for salads, smoothie bowls, and snacks.',
  },
  {
    sku: 'KTV-004',
    name: 'Kottravai Handmade Coconut Shell Wine Cup – Eco-Friendly Natural Coconut Goblet',
    category: 'Coconut Shell Products',
    sellingPrice: 200,
    unit: 'piece',
    image: '/assets/products/ktv-004.webp',
    finishedStock: 36,
    estimatedProductionHours: 3,
    description:
      'Rustic handcrafted coconut shell goblet with turned natural wood stem.',
  },
  {
    sku: 'KTV-005',
    name: 'Kottravai Handmade Coconut Shell Pen Holder – Eco-Friendly Desk Organizer for Office & Study Table',
    category: 'Coconut Shell Products',
    sellingPrice: 200,
    unit: 'piece',
    image: '/assets/products/ktv-005.webp',
    finishedStock: 34,
    estimatedProductionHours: 2.5,
    description:
      'Handcrafted coconut shell desk organizer for pens, stationery, and office tables.',
  },
  {
    sku: 'KTV-006',
    name: 'Kottravai Handmade Coconut Shell Tissue Holder – Eco-Friendly Natural Tissue Paper Stand',
    category: 'Coconut Shell Products',
    sellingPrice: 200,
    unit: 'piece',
    image: '/assets/products/ktv-006.webp',
    finishedStock: 30,
    estimatedProductionHours: 2.5,
    description:
      'Minimalist handcrafted coconut shell tissue stand for dining and office spaces.',
  },
  {
    sku: 'KTV-007',
    name: 'Kottravai Handmade Coconut Shell Dhoop Stand – Eco-Friendly Incense Burner for Pooja & Meditation',
    category: 'Coconut Shell Products',
    sellingPrice: 225,
    unit: 'piece',
    image: '/assets/products/ktv-007.webp',
    finishedStock: 48,
    estimatedProductionHours: 2.5,
    description:
      'Artisanal coconut shell dhoop and incense burner crafted for pooja and meditation.',
  },
  {
    sku: 'KTV-008',
    name: 'Kottravai Handmade Coconut Shell Hanging Planter – Eco-Friendly Plant Holder for Home & Garden',
    category: 'Coconut Shell Products',
    sellingPrice: 250,
    unit: 'piece',
    image: '/assets/products/ktv-008.webp',
    finishedStock: 26,
    estimatedProductionHours: 3,
    description:
      'Breathable natural coconut shell hanging planter with braided coir suspension.',
  },
  {
    sku: 'KTV-009',
    name: 'Kottravai Handmade Coconut Shell Wind Chime – Eco-Friendly Natural Hanging Wind Chimes for Home & Garden',
    category: 'Coconut Shell Products',
    sellingPrice: 750,
    unit: 'piece',
    image: '/assets/products/ktv-009.webp',
    finishedStock: 18,
    estimatedProductionHours: 5,
    description:
      'Hand-strung acoustic coconut shell and bamboo wind chime for balconies and gardens.',
  },
  {
    sku: 'KTV-010',
    name: 'Kottravai Handmade Coconut Shell Candle Holder – Eco-Friendly Natural Diya for Pooja & Home Decor',
    category: 'Coconut Shell Products',
    sellingPrice: 100,
    unit: 'piece',
    image: '/assets/products/ktv-010.webp',
    finishedStock: 80,
    estimatedProductionHours: 1.5,
    description:
      'Natural coconut shell diya and tea-light holder for festive and everyday decor.',
  },
  {
    sku: 'KTV-011',
    name: 'Kottravai Handmade Coconut Shell Mobile Holder – Eco-Friendly Natural Phone Stand for Desk',
    category: 'Coconut Shell Products',
    sellingPrice: 225,
    unit: 'piece',
    image: '/assets/products/ktv-011.webp',
    finishedStock: 35,
    estimatedProductionHours: 2,
    description:
      'Ergonomic desk mobile phone stand carved and sanded from reclaimed coconut shell.',
  },
  {
    sku: 'KTV-012',
    name: 'Handwoven Natural Storage Basket with Lid',
    category: 'Banana Fiber Products',
    sellingPrice: 960,
    unit: 'piece',
    image: '/assets/products/ktv-012.webp',
    finishedStock: 16,
    estimatedProductionHours: 6,
    description:
      'Handwoven banana fiber storage basket with fitted lid for home organization.',
  },
  {
    sku: 'KTV-013',
    name: 'Natural Handwoven Storage Basket (Square)',
    category: 'Banana Fiber Products',
    sellingPrice: 670,
    unit: 'piece',
    image: '/assets/products/ktv-013.webp',
    finishedStock: 22,
    estimatedProductionHours: 4.5,
    description:
      'Square handwoven banana fiber utility basket crafted by rural women artisans.',
  },
  {
    sku: 'KTV-014',
    name: 'Coconut Shell Soup Bowl, Coffee Cups & Wine Cup Gift Hamper – The Home Feast',
    category: 'Hampers',
    sellingPrice: 1699,
    unit: 'hamper',
    image: '/assets/products/ktv-014.webp',
    finishedStock: 14,
    estimatedProductionHours: 8,
    description:
      'Curated dining hamper featuring soup bowl, coffee cups, wine cups, and tissue holder.',
  },
  {
    sku: 'KTV-015',
    name: 'Coconut Shell Wind Chime & Wine Cup Gift Hamper – The Corporate Goodwill',
    category: 'Hampers',
    sellingPrice: 1499,
    unit: 'hamper',
    image: '/assets/products/ktv-015.webp',
    finishedStock: 12,
    estimatedProductionHours: 7,
    description:
      'Corporate appreciation hamper combining a handcrafted wind chime and two wine cups.',
  },
  {
    sku: 'KTV-016',
    name: 'Coconut Shell Ice Cream Bowl, Wine Cups & Tissue Holder Gift Hamper – Coco Charm Collection',
    category: 'Hampers',
    sellingPrice: 1299,
    unit: 'hamper',
    image: '/assets/products/ktv-016.webp',
    finishedStock: 15,
    estimatedProductionHours: 6.5,
    description:
      'Housewarming and festive gift hamper with coconut shell bowl, spoon, wine cups, and tissue stand.',
  },
  {
    sku: 'KTV-017',
    name: 'Coconut Shell Soy Wax Candle, Dhoop Stand & Wind Chime Gift Hamper – Good Vibes Hamper',
    category: 'Hampers',
    sellingPrice: 1499,
    unit: 'hamper',
    image: '/assets/products/ktv-017.webp',
    finishedStock: 11,
    estimatedProductionHours: 7,
    description:
      'Serene gifting box with soy wax coconut candle, dhoop stand, and wind chime.',
  },
  {
    sku: 'KTV-018',
    name: 'Bamboo Cup & Coaster, Flower Vase and Mobile Holder Gift Hamper – The Executive Edit',
    category: 'Hampers',
    sellingPrice: 1999,
    unit: 'hamper',
    image: '/assets/products/ktv-018.webp',
    finishedStock: 10,
    estimatedProductionHours: 7.5,
    description:
      'Executive desk hamper featuring bamboo cup with coaster, flower vase, and mobile stand.',
  },
  {
    sku: 'KTV-019',
    name: 'Corporate Gift Hamper with Bottle, Coconut Shell Tea Cup, Sweet Box & Diary Set – The Luxe Essentials',
    category: 'Hampers',
    sellingPrice: 1999,
    unit: 'hamper',
    image: '/assets/products/ktv-019.webp',
    finishedStock: 9,
    estimatedProductionHours: 8,
    description:
      'Premium corporate welcome kit with insulated bottle, coconut shell cup, diary, and sweet box.',
  },
  {
    sku: 'KTV-020',
    name: 'Traditional Terracotta and Golden Leaf Drop Necklace Set with Matching Earrings',
    category: 'Handmade Jewellery',
    sellingPrice: 599,
    unit: 'set',
    image: '/assets/products/ktv-020.webp',
    finishedStock: 24,
    estimatedProductionHours: 4,
    description:
      'Hand-painted rust terracotta bead necklace paired with golden leaf accents and earrings.',
  },
];

async function seedKottravaiDemo() {
  const connected = await connectDB();
  if (!connected) process.exit(1);

  await seedDemoUsers();
  const adminUser = await User.findOne({ email: 'admin@artisanerp.com' });
  const artisanUser = await User.findOne({ email: 'artisan@artisanerp.com' });

  // Reset transactional demo collections cleanly so relationships stay consistent
  await Promise.all([
    Customer.deleteMany({}),
    Product.deleteMany({}),
    Order.deleteMany({}),
    RawMaterial.deleteMany({}),
    Supplier.deleteMany({}),
    PurchaseOrder.deleteMany({}),
    StockMovement.deleteMany({}),
    Production.deleteMany({}),
    WorkAssignment.deleteMany({}),
    QualityCheck.deleteMany({}),
    Artisan.deleteMany({}),
    Attendance.deleteMany({}),
    Payment.deleteMany({}),
  ]);

  // 1. Suppliers
  const [supShells, supBamboo, supWax] = await Supplier.insertMany([
    {
      name: 'Pollachi Coconut Shell Collective',
      phone: '9842211223',
      email: 'supply@pollachishells.in',
      address: 'Pollachi Main Road, Coimbatore, Tamil Nadu',
    },
    {
      name: 'Mathalampaarai Bamboo & Fiber Hub',
      phone: '9443188772',
      email: 'orders@fiberhub.in',
      address: 'Mathalampaarai, Tenkasi, Tamil Nadu',
    },
    {
      name: 'Madurai Eco Resin & Wax Traders',
      phone: '9894055441',
      email: 'sales@ecoresinmadurai.in',
      address: 'KK Nagar, Madurai, Tamil Nadu',
    },
  ]);

  // 2. Raw Materials
  const [matShell, matBamboo, matResin, matWax, matFiber, matPackaging, matTerracotta, matPolish] =
    await RawMaterial.insertMany([
      {
        sku: 'RM-001',
        name: 'Seasoned Coconut Shells',
        category: 'Coconut Shell',
        unit: 'piece',
        availableStock: 420,
        minimumStock: 200,
        unitCost: 18,
        supplier: supShells._id,
        image: '/assets/brand/coconut-craft.webp',
      },
      {
        sku: 'RM-002',
        name: 'Treated Bamboo Poles',
        category: 'Bamboo',
        unit: 'metre',
        availableStock: 75,
        minimumStock: 100,
        unitCost: 65,
        supplier: supBamboo._id,
      },
      {
        sku: 'RM-003',
        name: 'Bio-Based Craft Resin',
        category: 'Resin & Finish',
        unit: 'litre',
        availableStock: 14,
        minimumStock: 20,
        unitCost: 420,
        supplier: supWax._id,
      },
      {
        sku: 'RM-004',
        name: 'Natural Soy Wax',
        category: 'Wax & Fragrance',
        unit: 'kg',
        availableStock: 28,
        minimumStock: 15,
        unitCost: 290,
        supplier: supWax._id,
      },
      {
        sku: 'RM-005',
        name: 'Sun-Dried Banana Fiber',
        category: 'Natural Fiber',
        unit: 'kg',
        availableStock: 95,
        minimumStock: 50,
        unitCost: 145,
        supplier: supBamboo._id,
      },
      {
        sku: 'RM-006',
        name: 'Kraft Gift Hamper Boxes',
        category: 'Packaging',
        unit: 'piece',
        availableStock: 60,
        minimumStock: 100,
        unitCost: 45,
        supplier: supWax._id,
        image: '/assets/brand/gift-hampers.webp',
      },
      {
        sku: 'RM-007',
        name: 'Refined Terracotta Clay & Beads',
        category: 'Terracotta',
        unit: 'kg',
        availableStock: 55,
        minimumStock: 30,
        unitCost: 80,
        supplier: supBamboo._id,
      },
      {
        sku: 'RM-008',
        name: 'Cold-Pressed Coconut Wood Polish',
        category: 'Resin & Finish',
        unit: 'litre',
        availableStock: 11,
        minimumStock: 15,
        unitCost: 310,
        supplier: supShells._id,
      },
    ]);

  // 3. Products with Material Recipes
  const productDocs = await Product.insertMany(
    KOTTRAVAI_PRODUCTS.map((p) => {
      let materialRecipe = [
        { material: matShell._id, quantityPerUnit: 2 },
        { material: matPolish._id, quantityPerUnit: 0.05 },
      ];
      if (p.category === 'Banana Fiber Products') {
        materialRecipe = [
          { material: matFiber._id, quantityPerUnit: 1.4 },
          { material: matPackaging._id, quantityPerUnit: 1 },
        ];
      } else if (p.category === 'Hampers') {
        materialRecipe = [
          { material: matShell._id, quantityPerUnit: 4 },
          { material: matBamboo._id, quantityPerUnit: 0.8 },
          { material: matWax._id, quantityPerUnit: 0.25 },
          { material: matPackaging._id, quantityPerUnit: 1 },
        ];
      } else if (p.category === 'Handmade Jewellery') {
        materialRecipe = [
          { material: matTerracotta._id, quantityPerUnit: 0.35 },
          { material: matResin._id, quantityPerUnit: 0.04 },
        ];
      }
      return {
        ...p,
        isActive: true,
        materialRecipe,
      };
    })
  );

  const productBySku = new Map(productDocs.map((p) => [p.sku, p]));

  // 4. Customers
  const [custZoho, custGreenLeaf, custVannam, custChennaiBoutique] = await Customer.insertMany([
    {
      name: 'Vembu Heritage Corporate Gifting',
      phone: '9840011223',
      email: 'gifting@vembuheritage.in',
      address: 'Tenkasi Tech Park, Tenkasi, Tamil Nadu',
      customerType: 'Wholesale',
    },
    {
      name: 'GreenRoots Sustainable Exports',
      phone: '9876501234',
      email: 'orders@greenroots.in',
      address: '42 Anna Salai, Chennai, Tamil Nadu',
      customerType: 'Export',
    },
    {
      name: 'Coimbatore EcoMart',
      phone: '9894011223',
      email: 'buying@ecomart.in',
      address: 'RS Puram, Coimbatore, Tamil Nadu',
      customerType: 'Retail',
    },
    {
      name: 'Aarav Craft Studio',
      phone: '9443122334',
      email: 'hello@aaravcraft.in',
      address: 'Indiranagar, Bengaluru, Karnataka',
      customerType: 'Retail',
    },
  ]);

  // 5. Orders spanning 4 months (Sep - Dec 2026) for charts & Scikit-learn forecasting
  const makeOrderItem = (sku, qty) => {
    const prod = productBySku.get(sku);
    return {
      product: prod._id,
      productName: prod.name,
      unit: prod.unit,
      quantity: qty,
      unitPrice: prod.sellingPrice,
      subtotal: Number((qty * prod.sellingPrice).toFixed(2)),
    };
  };

  const ord1Items = [makeOrderItem('KTV-002', 40), makeOrderItem('KTV-003', 50)];
  const ord2Items = [makeOrderItem('KTV-014', 25), makeOrderItem('KTV-012', 15)];
  const ord3Items = [makeOrderItem('KTV-015', 30), makeOrderItem('KTV-018', 20)];
  const ord4Items = [makeOrderItem('KTV-001', 20), makeOrderItem('KTV-017', 24)];
  const ord5Items = [makeOrderItem('KTV-016', 30), makeOrderItem('KTV-020', 25)];
  const ord6Items = [makeOrderItem('KTV-007', 40), makeOrderItem('KTV-009', 18)];

  const sumTotal = (items) => Number(items.reduce((s, i) => s + i.subtotal, 0).toFixed(2));

  const [ordSep, ordOct, ordNov, ordDec1, ordDec2, ordDec3] = await Order.insertMany([
    {
      orderNumber: 'ORD-2026-0901',
      customer: custChennaiBoutique._id,
      items: ord1Items,
      totalAmount: sumTotal(ord1Items),
      orderDate: new Date('2026-09-14T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-09-28T10:00:00Z'),
      status: 'Delivered',
      priority: 'Normal',
      paymentStatus: 'Paid',
      createdBy: adminUser?._id,
    },
    {
      orderNumber: 'ORD-2026-1001',
      customer: custGreenLeaf._id,
      items: ord2Items,
      totalAmount: sumTotal(ord2Items),
      orderDate: new Date('2026-10-12T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-10-26T10:00:00Z'),
      status: 'Delivered',
      priority: 'High',
      paymentStatus: 'Paid',
      createdBy: adminUser?._id,
    },
    {
      orderNumber: 'ORD-2026-1101',
      customer: custZoho._id,
      items: ord3Items,
      totalAmount: sumTotal(ord3Items),
      orderDate: new Date('2026-11-11T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-11-27T10:00:00Z'),
      status: 'Shipped',
      priority: 'High',
      paymentStatus: 'Paid',
      createdBy: adminUser?._id,
    },
    {
      orderNumber: 'ORD-2026-1201',
      customer: custZoho._id,
      items: ord4Items,
      totalAmount: sumTotal(ord4Items),
      orderDate: new Date('2026-12-02T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-12-18T10:00:00Z'),
      status: 'In Production',
      priority: 'Urgent',
      paymentStatus: 'Partial',
      notes: 'Corporate festival gifting batch',
      createdBy: adminUser?._id,
    },
    {
      orderNumber: 'ORD-2026-1202',
      customer: custVannam._id,
      items: ord5Items,
      totalAmount: sumTotal(ord5Items),
      orderDate: new Date('2026-12-04T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-12-22T10:00:00Z'),
      status: 'Quality Check',
      priority: 'High',
      paymentStatus: 'Partial',
      createdBy: adminUser?._id,
    },
    {
      orderNumber: 'ORD-2026-1203',
      customer: custGreenLeaf._id,
      items: ord6Items,
      totalAmount: sumTotal(ord6Items),
      orderDate: new Date('2026-12-05T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-12-24T10:00:00Z'),
      status: 'Confirmed',
      priority: 'Normal',
      paymentStatus: 'Unpaid',
      createdBy: adminUser?._id,
    },
  ]);

  // 6. Purchase Orders & Stock Movements
  await PurchaseOrder.insertMany([
    {
      poNumber: 'PO-2026-1201',
      supplier: supWax._id,
      items: [
        {
          material: matPackaging._id,
          materialName: matPackaging.name,
          unit: matPackaging.unit,
          quantity: 150,
          receivedQuantity: 0,
          unitCost: 45,
          subtotal: 6750,
        },
        {
          material: matResin._id,
          materialName: matResin.name,
          unit: matResin.unit,
          quantity: 25,
          receivedQuantity: 0,
          unitCost: 420,
          subtotal: 10500,
        },
      ],
      totalAmount: 17250,
      orderDate: new Date('2026-12-04T09:00:00Z'),
      expectedDeliveryDate: new Date('2026-12-10T09:00:00Z'),
      status: 'Ordered',
      createdBy: adminUser?._id,
    },
    {
      poNumber: 'PO-2026-1102',
      supplier: supShells._id,
      items: [
        {
          material: matShell._id,
          materialName: matShell.name,
          unit: matShell.unit,
          quantity: 300,
          receivedQuantity: 300,
          unitCost: 18,
          subtotal: 5400,
        },
      ],
      totalAmount: 5400,
      orderDate: new Date('2026-11-22T09:00:00Z'),
      expectedDeliveryDate: new Date('2026-11-28T09:00:00Z'),
      status: 'Received',
      receivedAt: new Date('2026-11-28T11:00:00Z'),
      createdBy: adminUser?._id,
    },
  ]);

  await StockMovement.insertMany([
    {
      material: matShell._id,
      movementType: 'IN',
      quantity: 300,
      previousStock: 200,
      newStock: 500,
      referenceId: 'PO-2026-1102',
      referenceType: 'PurchaseOrder',
      reason: 'Received from PO-2026-1102',
      createdBy: adminUser?._id,
    },
    {
      material: matShell._id,
      movementType: 'OUT',
      quantity: 80,
      previousStock: 500,
      newStock: 420,
      referenceId: 'PRD-2026-1201',
      referenceType: 'Production',
      reason: 'Consumed for Coconut Shell Coffee Mug Set batch',
      createdBy: adminUser?._id,
    },
    {
      material: matWax._id,
      movementType: 'OUT',
      quantity: 6,
      previousStock: 34,
      newStock: 28,
      referenceId: 'PRD-2026-1202',
      referenceType: 'Production',
      reason: 'Consumed for Good Vibes Hamper soy wax batch',
      createdBy: adminUser?._id,
    },
  ]);

  // 7. Artisans (Official Kottravai Mathalampaarai cluster profiles, demo operational records)
  const [regina, jeeva, subbalakshmi, shunmugapriya] = await Artisan.insertMany([
    {
      artisanCode: 'ART-KTV-001',
      name: 'Regina S',
      phone: '6380680285',
      skills: ['Coconut Shell Tea Cups', 'Coffee Mug Carving', 'Sanding & Polish'],
      address: 'Mathalampaarai Hub, Tenkasi',
      location: 'Mathalampaarai, Tamil Nadu',
      photo: '/assets/artisans/regina.webp',
      paymentType: 'Piece-rate',
      user: artisanUser?._id || null,
    },
    {
      artisanCode: 'ART-KTV-002',
      name: 'Jeeva E',
      phone: '7339476754',
      skills: ['Dhoop Stand Assembly', 'Wind Chimes', 'Fine Sanding'],
      address: 'Mathalampaarai Hub, Tenkasi',
      location: 'Mathalampaarai, Tamil Nadu',
      photo: '/assets/artisans/jeeva.webp',
      paymentType: 'Piece-rate',
    },
    {
      artisanCode: 'ART-KTV-003',
      name: 'Subbalakshmi E',
      phone: '9876543299',
      skills: ['Artisanal Tea Cups', 'Wine Goblets', 'Gift Hamper Assembly'],
      address: 'Mathalampaarai Hub, Tenkasi',
      location: 'Mathalampaarai, Tamil Nadu',
      photo: '/assets/artisans/subbalakshmi.webp',
      paymentType: 'Piece-rate',
    },
    {
      artisanCode: 'ART-KTV-004',
      name: 'Shunmugapriya V',
      phone: '9944900672',
      skills: ['Designer Tea Cups', 'Terracotta Jewellery', 'Finishing'],
      address: 'Mathalampaarai Hub, Tenkasi',
      location: 'Mathalampaarai, Tamil Nadu',
      photo: '/assets/artisans/shunmugapriya.webp',
      paymentType: 'Daily wage',
      dailyWage: 550,
    },
  ]);

  // 8. Production Plans
  const mugProd = productBySku.get('KTV-001');
  const cocoCharmProd = productBySku.get('KTV-016');
  const dhoopProd = productBySku.get('KTV-007');

  const [prd1, prd2, prd3] = await Production.insertMany([
    {
      planNumber: 'PRD-2026-1201',
      order: ordDec1._id,
      product: mugProd._id,
      plannedQuantity: 20,
      completedQuantity: 14,
      startDate: new Date('2026-12-03T09:00:00Z'),
      expectedEndDate: new Date('2026-12-16T09:00:00Z'),
      status: 'In Progress',
      materialRequirements: [
        { material: matShell._id, materialName: matShell.name, unit: 'piece', requiredQuantity: 80 },
        { material: matPolish._id, materialName: matPolish.name, unit: 'litre', requiredQuantity: 1 },
      ],
      materialsConsumed: true,
      materialsConsumedAt: new Date('2026-12-03T10:00:00Z'),
      history: [
        { status: 'Ready', note: 'Materials verified in stock', updatedBy: adminUser?._id },
        { status: 'In Progress', note: 'Assigned to Regina S & Subbalakshmi E', updatedBy: adminUser?._id },
      ],
      createdBy: adminUser?._id,
    },
    {
      planNumber: 'PRD-2026-1202',
      order: ordDec2._id,
      product: cocoCharmProd._id,
      plannedQuantity: 30,
      completedQuantity: 30,
      startDate: new Date('2026-12-04T09:00:00Z'),
      expectedEndDate: new Date('2026-12-20T09:00:00Z'),
      status: 'Quality Check',
      materialRequirements: [
        { material: matShell._id, materialName: matShell.name, unit: 'piece', requiredQuantity: 120 },
        { material: matPackaging._id, materialName: matPackaging.name, unit: 'piece', requiredQuantity: 30 },
      ],
      materialsConsumed: true,
      materialsConsumedAt: new Date('2026-12-04T11:00:00Z'),
      history: [
        { status: 'In Progress', note: 'Batch assembled', updatedBy: adminUser?._id },
        { status: 'Quality Check', note: 'Submitted for final inspection', updatedBy: adminUser?._id },
      ],
      createdBy: adminUser?._id,
    },
    {
      planNumber: 'PRD-2026-1203',
      order: ordDec3._id,
      product: dhoopProd._id,
      plannedQuantity: 40,
      completedQuantity: 0,
      startDate: new Date('2026-12-06T09:00:00Z'),
      expectedEndDate: new Date('2026-12-22T09:00:00Z'),
      status: 'Ready',
      materialRequirements: [
        { material: matShell._id, materialName: matShell.name, unit: 'piece', requiredQuantity: 80 },
        { material: matPolish._id, materialName: matPolish.name, unit: 'litre', requiredQuantity: 2 },
      ],
      materialsConsumed: false,
      history: [{ status: 'Ready', note: 'Materials reserved for Jeeva E', updatedBy: adminUser?._id }],
      createdBy: adminUser?._id,
    },
  ]);

  // 9. Work Assignments
  const [asgRegina, asgSubba, asgJeeva] = await WorkAssignment.insertMany([
    {
      production: prd1._id,
      artisan: regina._id,
      assignedQuantity: 12,
      completedQuantity: 9,
      ratePerUnit: 160,
      status: 'In Progress',
      notes: 'Fine coconut shell mug shaping & oil buffing',
      assignedBy: adminUser?._id,
    },
    {
      production: prd1._id,
      artisan: subbalakshmi._id,
      assignedQuantity: 8,
      completedQuantity: 5,
      ratePerUnit: 160,
      status: 'In Progress',
      assignedBy: adminUser?._id,
    },
    {
      production: prd2._id,
      artisan: jeeva._id,
      assignedQuantity: 30,
      completedQuantity: 30,
      ratePerUnit: 110,
      status: 'Completed',
      assignedBy: adminUser?._id,
    },
  ]);

  // 10. Quality Checks
  await QualityCheck.insertMany([
    {
      production: prd2._id,
      inspectedQuantity: 30,
      acceptedQuantity: 28,
      rejectedQuantity: 2,
      reworkQuantity: 2,
      reworkStatus: 'Pending Rework',
      defectPercentage: 6.67,
      defects: ['Improper finishing'],
      remarks: '2 coconut shell rims require re-sanding',
      inspectedBy: adminUser._id,
      inspectionDate: new Date('2026-12-05T15:30:00Z'),
    },
    {
      production: prd1._id,
      inspectedQuantity: 10,
      acceptedQuantity: 10,
      rejectedQuantity: 0,
      reworkQuantity: 0,
      reworkStatus: 'None',
      defectPercentage: 0,
      defects: [],
      remarks: 'Batch 1 coffee mug set passed smoothness & seal inspection',
      inspectedBy: adminUser._id,
      inspectionDate: new Date('2026-12-06T11:00:00Z'),
    },
  ]);

  // 11. Attendance
  const attDays = ['2026-12-04', '2026-12-05', '2026-12-06'];
  const attDocs = [];
  for (const art of [regina, jeeva, subbalakshmi, shunmugapriya]) {
    for (const day of attDays) {
      attDocs.push({
        artisan: art._id,
        date: new Date(`${day}T00:00:00.000Z`),
        status: day === '2026-12-05' && art === shunmugapriya ? 'Half-day' : 'Present',
        checkIn: '09:00',
        checkOut: day === '2026-12-05' && art === shunmugapriya ? '13:00' : '17:30',
        markedBy: adminUser?._id,
      });
    }
  }
  await Attendance.insertMany(attDocs);

  // 12. Payments
  await Payment.insertMany([
    {
      paymentNumber: 'PAY-2026-1201',
      artisan: jeeva._id,
      workAssignment: asgJeeva._id,
      paymentType: 'Piece-rate',
      periodStart: new Date('2026-12-01T00:00:00.000Z'),
      periodEnd: new Date('2026-12-06T00:00:00.000Z'),
      rejectionPolicy: 'exclude_rejected',
      payableUnits: 28,
      ratePerUnit: 110,
      amount: 3080,
      paymentStatus: 'Pending',
      notes: 'Coco Charm hamper assembly (28 accepted)',
      createdBy: adminUser?._id,
    },
    {
      paymentNumber: 'PAY-2026-1202',
      artisan: shunmugapriya._id,
      paymentType: 'Daily wage',
      periodStart: new Date('2026-12-04T00:00:00.000Z'),
      periodEnd: new Date('2026-12-06T00:00:00.000Z'),
      eligibleWorkingDays: 2.5,
      dailyWageRate: 550,
      amount: 1375,
      paymentStatus: 'Paid',
      paymentDate: new Date('2026-12-06T16:00:00.000Z'),
      notes: 'Daily craft finishing wages',
      createdBy: adminUser?._id,
    },
  ]);

  await mongoose.connection.close();
  console.log(
    `Kottravai demo dataset seeded: ${productDocs.length} products, 4 artisans, 6 orders, 3 production plans.`
  );
}

seedKottravaiDemo().catch((err) => {
  console.error('Kottravai seed error:', err);
  process.exit(1);
});
