import 'dotenv/config';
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

async function findOrCreate(Model, query, doc) {
  const existing = await Model.findOne(query);
  if (existing) return existing;
  return Model.create(doc);
}

async function seedAll() {
  const connected = await connectDB();
  if (!connected) process.exit(1);

  await seedDemoUsers();
  const adminUser = await User.findOne({ email: 'admin@artisanerp.com' });
  const artisanUser = await User.findOne({ email: 'artisan@artisanerp.com' });

  // 1. Raw Materials
  const cotton = await findOrCreate(
    RawMaterial,
    { name: 'Organic Cotton Fabric' },
    {
      name: 'Organic Cotton Fabric',
      category: 'Fabric',
      unit: 'metre',
      availableStock: 140,
      minimumStock: 100,
      unitCost: 85,
    }
  );
  const thread = await findOrCreate(
    RawMaterial,
    { name: 'Cotton Thread' },
    {
      name: 'Cotton Thread',
      category: 'Thread',
      unit: 'kg',
      availableStock: 18,
      minimumStock: 10,
      unitCost: 180,
    }
  );
  const zipper = await findOrCreate(
    RawMaterial,
    { name: 'Brass Zippers' },
    {
      name: 'Brass Zippers',
      category: 'Hardware',
      unit: 'piece',
      availableStock: 85,
      minimumStock: 120,
      unitCost: 14,
    }
  );
  const indigo = await findOrCreate(
    RawMaterial,
    { name: 'Natural Indigo Dye' },
    {
      name: 'Natural Indigo Dye',
      category: 'Dye',
      unit: 'litre',
      availableStock: 12,
      minimumStock: 15,
      unitCost: 340,
    }
  );
  const clay = await findOrCreate(
    RawMaterial,
    { name: 'Terracotta Clay' },
    {
      name: 'Terracotta Clay',
      category: 'Pottery',
      unit: 'kg',
      availableStock: 260,
      minimumStock: 80,
      unitCost: 28,
    }
  );
  const bamboo = await findOrCreate(
    RawMaterial,
    { name: 'Woven Bamboo Strips' },
    {
      name: 'Woven Bamboo Strips',
      category: 'Weaving',
      unit: 'bundle',
      availableStock: 42,
      minimumStock: 20,
      unitCost: 110,
    }
  );

  // 2. Suppliers
  const supMill = await findOrCreate(
    Supplier,
    { name: 'Erode Handloom Mill' },
    {
      name: 'Erode Handloom Mill',
      phone: '9842211223',
      email: 'sales@erodehandloom.in',
      address: 'Perundurai Road, Erode',
    }
  );
  const supTrims = await findOrCreate(
    Supplier,
    { name: 'Tiruppur Eco Trims' },
    {
      name: 'Tiruppur Eco Trims',
      phone: '9842299881',
      email: 'supply@tiruppurecotrims.in',
      address: 'Avinashi Road, Tiruppur',
    }
  );

  // 3. Products with Material Recipes
  const bag = await findOrCreate(
    Product,
    { name: 'Handmade Cotton Bag' },
    {
      name: 'Handmade Cotton Bag',
      category: 'Eco Bags',
      description: 'Hand-stitched organic cotton tote bag',
      sellingPrice: 250,
      unit: 'bag',
      isActive: true,
      finishedStock: 54,
      materialRecipe: [
        { material: cotton._id, quantityPerUnit: 2 },
        { material: thread._id, quantityPerUnit: 0.2 },
        { material: zipper._id, quantityPerUnit: 1 },
      ],
    }
  );
  const indigoTote = await findOrCreate(
    Product,
    { name: 'Natural Indigo Tote' },
    {
      name: 'Natural Indigo Tote',
      category: 'Eco Bags',
      description: 'Hand-dyed natural indigo organic canvas tote',
      sellingPrice: 380,
      unit: 'bag',
      isActive: true,
      finishedStock: 30,
      materialRecipe: [
        { material: cotton._id, quantityPerUnit: 2.2 },
        { material: thread._id, quantityPerUnit: 0.2 },
        { material: indigo._id, quantityPerUnit: 0.15 },
      ],
    }
  );
  const planter = await findOrCreate(
    Product,
    { name: 'Terracotta Planter Set' },
    {
      name: 'Terracotta Planter Set',
      category: 'Pottery',
      description: 'Hand-thrown village terracotta 3-piece planter set',
      sellingPrice: 460,
      unit: 'set',
      isActive: true,
      finishedStock: 25,
      materialRecipe: [{ material: clay._id, quantityPerUnit: 4.5 }],
    }
  );
  const basket = await findOrCreate(
    Product,
    { name: 'Bamboo Storage Basket' },
    {
      name: 'Bamboo Storage Basket',
      category: 'Bamboo Craft',
      description: 'Hand-woven multipurpose bamboo utility basket',
      sellingPrice: 520,
      unit: 'piece',
      isActive: true,
      finishedStock: 18,
      materialRecipe: [{ material: bamboo._id, quantityPerUnit: 1 }],
    }
  );

  // 4. Customers
  const custExport = await findOrCreate(
    Customer,
    { name: 'GreenLeaf Exports' },
    {
      name: 'GreenLeaf Exports',
      phone: '9876501234',
      email: 'orders@greenleaf.in',
      address: '42 Anna Salai, Chennai',
      customerType: 'Export',
    }
  );
  const custRetail = await findOrCreate(
    Customer,
    { name: 'Coimbatore EcoMart' },
    {
      name: 'Coimbatore EcoMart',
      phone: '9894011223',
      email: 'buying@ecomart.in',
      address: 'RS Puram, Coimbatore',
      customerType: 'Retail',
    }
  );
  const custWholesale = await findOrCreate(
    Customer,
    { name: 'Vannam Craft Wholesale' },
    {
      name: 'Vannam Craft Wholesale',
      phone: '9443122334',
      email: 'procurement@vannamcrafts.in',
      address: 'West Masi Street, Madurai',
      customerType: 'Wholesale',
    }
  );

  // 5. Historical & Active Orders (4 distinct months for charts & Scikit-learn forecasting)
  const seedOrders = [
    {
      orderNumber: 'ORD-2026-0901',
      customer: custRetail._id,
      items: [
        {
          product: planter._id,
          productName: planter.name,
          unit: planter.unit,
          quantity: 30,
          unitPrice: planter.sellingPrice,
          subtotal: 30 * planter.sellingPrice,
        },
      ],
      totalAmount: 30 * planter.sellingPrice,
      orderDate: new Date('2026-09-12T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-09-25T10:00:00Z'),
      status: 'Delivered',
      paymentStatus: 'Paid',
      createdBy: adminUser?._id,
    },
    {
      orderNumber: 'ORD-2026-1001',
      customer: custWholesale._id,
      items: [
        {
          product: indigoTote._id,
          productName: indigoTote.name,
          unit: indigoTote.unit,
          quantity: 45,
          unitPrice: indigoTote.sellingPrice,
          subtotal: 45 * indigoTote.sellingPrice,
        },
      ],
      totalAmount: 45 * indigoTote.sellingPrice,
      orderDate: new Date('2026-10-14T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-10-28T10:00:00Z'),
      status: 'Delivered',
      paymentStatus: 'Paid',
      createdBy: adminUser?._id,
    },
    {
      orderNumber: 'ORD-2026-1101',
      customer: custExport._id,
      items: [
        {
          product: basket._id,
          productName: basket.name,
          unit: basket.unit,
          quantity: 40,
          unitPrice: basket.sellingPrice,
          subtotal: 40 * basket.sellingPrice,
        },
        {
          product: planter._id,
          productName: planter.name,
          unit: planter.unit,
          quantity: 20,
          unitPrice: planter.sellingPrice,
          subtotal: 20 * planter.sellingPrice,
        },
      ],
      totalAmount: 40 * basket.sellingPrice + 20 * planter.sellingPrice,
      orderDate: new Date('2026-11-10T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-11-26T10:00:00Z'),
      status: 'Completed',
      paymentStatus: 'Paid',
      createdBy: adminUser?._id,
    },
    {
      orderNumber: 'ORD-2026-1201',
      customer: custWholesale._id,
      items: [
        {
          product: indigoTote._id,
          productName: indigoTote.name,
          unit: indigoTote.unit,
          quantity: 50,
          unitPrice: indigoTote.sellingPrice,
          subtotal: 50 * indigoTote.sellingPrice,
        },
      ],
      totalAmount: 50 * indigoTote.sellingPrice,
      orderDate: new Date('2026-12-03T10:00:00Z'),
      expectedDeliveryDate: new Date('2026-12-22T10:00:00Z'),
      status: 'Confirmed',
      paymentStatus: 'Partial',
      createdBy: adminUser?._id,
    },
  ];

  for (const ord of seedOrders) {
    await findOrCreate(Order, { orderNumber: ord.orderNumber }, ord);
  }

  // 6. Sample Purchase Order & Stock Movement
  await findOrCreate(
    PurchaseOrder,
    { poNumber: 'PO-2026-1201' },
    {
      poNumber: 'PO-2026-1201',
      supplier: supTrims._id,
      items: [
        {
          material: zipper._id,
          materialName: zipper.name,
          unit: zipper.unit,
          quantity: 200,
          receivedQuantity: 0,
          unitCost: 14,
          subtotal: 2800,
        },
      ],
      totalAmount: 2800,
      orderDate: new Date('2026-12-04T09:00:00Z'),
      expectedDeliveryDate: new Date('2026-12-10T09:00:00Z'),
      status: 'Ordered',
      createdBy: adminUser?._id,
    }
  );

  // 7. Artisans & Production / Quality / Attendance / Payments
  const karthik = await findOrCreate(
    Artisan,
    { phone: '9876543212' },
    {
      name: 'Karthik Weaver',
      phone: '9876543212',
      skills: ['Cotton Bag Stitching', 'Handloom Weaving'],
      address: 'Weaver Colony, Erode',
      paymentType: 'Piece-rate',
      user: artisanUser?._id || null,
    }
  );
  const selvi = await findOrCreate(
    Artisan,
    { phone: '9876543299' },
    {
      name: 'Selvi Tailor',
      phone: '9876543299',
      skills: ['Finishing', 'Indigo Tote Stitching'],
      address: 'Gandhi Nagar, Erode',
      paymentType: 'Piece-rate',
    }
  );
  const ramasamy = await findOrCreate(
    Artisan,
    { phone: '9876540011' },
    {
      name: 'Ramasamy Cutter',
      phone: '9876540011',
      skills: ['Fabric Cutting', 'Terracotta Molding'],
      address: 'Potters Street, Salem',
      paymentType: 'Daily wage',
      dailyWage: 600,
    }
  );

  const confirmedIndigoOrder = await Order.findOne({ orderNumber: 'ORD-2026-1201' });
  const indigoPlan = await findOrCreate(
    Production,
    { planNumber: 'PRD-2026-1201' },
    {
      planNumber: 'PRD-2026-1201',
      order: confirmedIndigoOrder._id,
      product: indigoTote._id,
      plannedQuantity: 50,
      completedQuantity: 25,
      startDate: new Date('2026-12-04T09:00:00Z'),
      expectedEndDate: new Date('2026-12-18T09:00:00Z'),
      status: 'In Progress',
      materialRequirements: [
        {
          material: cotton._id,
          materialName: cotton.name,
          unit: cotton.unit,
          requiredQuantity: 110,
        },
        {
          material: indigo._id,
          materialName: indigo.name,
          unit: indigo.unit,
          requiredQuantity: 7.5,
        },
      ],
      materialsConsumed: true,
      materialsConsumedAt: new Date('2026-12-04T10:00:00Z'),
      history: [
        { status: 'Ready', note: 'Plan created', updatedBy: adminUser?._id },
        { status: 'In Progress', note: 'Started stitching batch', updatedBy: adminUser?._id },
      ],
      createdBy: adminUser?._id,
    }
  );

  const selviAsg = await findOrCreate(
    WorkAssignment,
    { production: indigoPlan._id, artisan: selvi._id },
    {
      production: indigoPlan._id,
      artisan: selvi._id,
      assignedQuantity: 30,
      completedQuantity: 25,
      ratePerUnit: 45,
      status: 'In Progress',
      assignedBy: adminUser?._id,
    }
  );

  // Sample Quality Check for indigoPlan
  const qcExists = await QualityCheck.exists({ production: indigoPlan._id });
  if (!qcExists && adminUser) {
    await QualityCheck.create({
      production: indigoPlan._id,
      inspectedQuantity: 25,
      acceptedQuantity: 23,
      rejectedQuantity: 2,
      reworkQuantity: 2,
      reworkStatus: 'Pending Rework',
      defectPercentage: 8,
      defects: ['Colour mismatch'],
      remarks: '2 totes queued for indigo re-dip',
      inspectedBy: adminUser._id,
      inspectionDate: new Date('2026-12-05T16:00:00Z'),
    });
  }

  // Sample Attendance for Karthik & Selvi
  const attDates = ['2026-12-04', '2026-12-05', '2026-12-06'];
  for (const art of [karthik, selvi, ramasamy]) {
    for (const day of attDates) {
      const dateObj = new Date(`${day}T00:00:00.000Z`);
      const exists = await Attendance.exists({ artisan: art._id, date: dateObj });
      if (!exists) {
        await Attendance.create({
          artisan: art._id,
          date: dateObj,
          status: 'Present',
          checkIn: '09:00',
          checkOut: '17:30',
          markedBy: adminUser?._id,
        });
      }
    }
  }

  // Sample Pending Payment for Selvi
  await findOrCreate(
    Payment,
    { paymentNumber: 'PAY-2026-1201' },
    {
      paymentNumber: 'PAY-2026-1201',
      artisan: selvi._id,
      workAssignment: selviAsg._id,
      paymentType: 'Piece-rate',
      periodStart: new Date('2026-12-01T00:00:00.000Z'),
      periodEnd: new Date('2026-12-06T00:00:00.000Z'),
      rejectionPolicy: 'exclude_rejected',
      payableUnits: 23,
      ratePerUnit: 45,
      amount: 1035,
      paymentStatus: 'Pending',
      notes: 'Indigo tote batch 1',
      createdBy: adminUser?._id,
    }
  );

  // Sample Stock Movement OUT for historical forecast realism
  const movExists = await StockMovement.exists({ referenceId: 'PRD-2026-1201' });
  if (!movExists) {
    await StockMovement.create({
      material: indigo._id,
      movementType: 'OUT',
      quantity: 7.5,
      previousStock: 19.5,
      newStock: 12,
      referenceId: 'PRD-2026-1201',
      referenceType: 'Production',
      reason: 'Material consumed for production PRD-2026-1201',
      createdBy: adminUser?._id,
    });
  }

  await mongoose.connection.close();
  console.log('Complete hackathon demo dataset seeded successfully.');
}

seedAll().catch((err) => {
  console.error('Demo seed error:', err);
  process.exit(1);
});
