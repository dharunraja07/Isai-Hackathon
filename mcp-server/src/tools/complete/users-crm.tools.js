import { z } from 'zod';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';
import { AuthorizationError, NotFoundError } from '../../utils/errors.js';
import { registerWriteOperation } from '../write-operation.js';
import { changedFields, id, mergeFields, oid, pageLimit, READ_ONLY } from './common.js';

const CUSTOMER_TYPES = z.enum(['Individual', 'Retail', 'Wholesale', 'Export']);
const CUSTOMER_FIELDS = ['name', 'phone', 'email', 'address', 'customerType'];
const PRODUCT_FIELDS = [
  'name', 'sku', 'category', 'description', 'sellingPrice', 'unit', 'image',
  'gallery', 'estimatedProductionHours', 'isActive', 'materialRecipe',
];
const recipeItem = z.object({ material: oid, quantityPerUnit: z.number().positive() });

const customerBase = {
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(20),
  email: z.string().trim().email().optional(),
  address: z.string().trim().max(300).optional(),
  customerType: CUSTOMER_TYPES.optional(),
};
const productBase = {
  name: z.string().trim().min(2).max(120),
  sku: z.string().trim().max(40).optional(),
  category: z.string().trim().min(1).max(60),
  description: z.string().trim().max(500).optional(),
  sellingPrice: z.number().min(0),
  unit: z.string().trim().max(30).optional(),
  image: z.string().trim().max(500).optional(),
  gallery: z.array(z.string().trim().max(500)).max(10).optional(),
  estimatedProductionHours: z.number().min(0).optional(),
  isActive: z.boolean().optional(),
  materialRecipe: z.array(recipeItem).max(50).optional(),
};
const partial = (shape) =>
  Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, v.optional()]));

export function registerUsersCrmTools(server, services) {
  const { backendClient } = services;

  // ---------------- User administration (Admin only) ----------------
  server.registerTool(
    'get_users',
    {
      title: 'List ERP Users',
      description:
        'List user accounts with role, approval status, address and profile picture (pending registrations need approval). Admins see everyone; Managers see Artisan accounts only. Passwords are never returned.',
      inputSchema: z.object({
        approvalStatus: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
        role: z.enum(['Admin', 'Manager', 'Artisan']).optional(),
        limit: pageLimit.limit,
      }),
      annotations: READ_ONLY,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_users', ctx, services }, async (identity) => {
        const data = await backendClient.get('/auth/users', undefined, identity);
        let users = data?.users || [];
        if (args.approvalStatus) users = users.filter((u) => u.approvalStatus === args.approvalStatus);
        if (args.role) users = users.filter((u) => u.role === args.role);
        users = users.slice(0, normalizePagination({ limit: args.limit }).limit);
        return { summary: `Retrieved ${users.length} user(s).`, data: { users } };
      })
  );

  const assertManagerScope = (user, identity) => {
    if (identity.role === 'Manager' && user.role !== 'Artisan') {
      throw new AuthorizationError('Managers can only manage Artisan accounts.');
    }
  };

  const findUser = async (userId, identity) => {
    const data = await backendClient.get('/auth/users', undefined, identity);
    const user = (data?.users || []).find((u) => String(u.id || u._id) === userId);
    if (!user) throw new NotFoundError(`User ${userId} was not found.`);
    return user;
  };

  registerWriteOperation(server, services, {
    name: 'approve_user',
    title: 'Approve User Registration',
    description: 'Approve a pending registration; Artisan accounts get an artisan profile with the given pay setup. Managers may approve Artisan accounts only.',
    inputSchema: z.object({
      userId: oid,
      paymentType: z.enum(['Daily wage', 'Piece-rate']).optional(),
      dailyWage: z.number().min(0).optional(),
      skills: z.array(z.string().trim().max(60)).max(20).optional(),
      location: z.string().trim().max(120).optional(),
      address: z.string().trim().max(300).optional(),
    }),
    build: async (args, identity) => {
      const userId = id(args.userId, 'userId');
      const user = await findUser(userId, identity);
      assertManagerScope(user, identity);
      const { userId: _omit, ...body } = args;
      return {
        method: 'PATCH',
        path: `/auth/users/${userId}/approve`,
        body,
        preview: { user: { name: user.name, email: user.email, role: user.role, currentStatus: user.approvalStatus }, ...body },
        summary: `Approve ${user.role} account ${user.email}`,
      };
    },
  });

  registerWriteOperation(server, services, {
    name: 'reject_user',
    title: 'Reject / Deactivate User',
    description: 'Reject a registration or deactivate an existing account (cannot target yourself). Managers may act on Artisan accounts only.',
    destructive: true,
    inputSchema: z.object({ userId: oid }),
    build: async (args, identity) => {
      const userId = id(args.userId, 'userId');
      const user = await findUser(userId, identity);
      assertManagerScope(user, identity);
      return {
        method: 'PATCH',
        path: `/auth/users/${userId}/reject`,
        body: {},
        preview: { name: user.name, email: user.email, role: user.role, currentStatus: user.approvalStatus },
        summary: `Reject/deactivate ${user.role} account ${user.email}`,
      };
    },
  });

  registerWriteOperation(server, services, {
    name: 'update_user_profile',
    title: 'Update User Profile (Admin)',
    description:
      'Admin only. Update another user\'s name, email, phone, address or profile picture URL. Role, approval status and password can never be changed here.',
    inputSchema: z.object({
      userId: oid,
      name: z.string().trim().min(2).max(80).optional(),
      email: z.string().trim().email().optional(),
      phone: z.string().trim().max(20).optional(),
      address: z.string().trim().max(300).optional(),
      profilePicture: z.string().trim().url().max(2000).optional(),
    }),
    build: async (args, identity) => {
      const userId = id(args.userId, 'userId');
      const user = await findUser(userId, identity);
      const { userId: _omit, ...changes } = args;
      return {
        method: 'PATCH',
        path: `/auth/users/${userId}`,
        body: changes,
        preview: { user: { name: user.name, email: user.email, role: user.role }, changes },
        summary: `Update profile of ${user.role} ${user.email}`,
      };
    },
  });

  // ---------------- Customers ----------------
  server.registerTool(
    'get_customers',
    {
      title: 'List Customers',
      description: 'Paginated customer list with optional type and search filters.',
      inputSchema: z.object({
        ...pageLimit,
        customerType: CUSTOMER_TYPES.optional(),
        search: z.string().trim().max(100).optional(),
      }),
      annotations: READ_ONLY,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_customers', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/customers',
          { page, limit, customerType: args.customerType, search: args.search },
          identity
        );
        return { summary: `Retrieved ${data?.customers?.length || 0} customer(s).`, data };
      })
  );

  server.registerTool(
    'get_customer_details',
    {
      title: 'Get Customer Details',
      description: 'Customer profile with order history.',
      inputSchema: z.object({ customerId: oid }),
      annotations: READ_ONLY,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_customer_details', ctx, services }, async (identity) => {
        const data = await backendClient.get(`/customers/${id(args.customerId, 'customerId')}`, undefined, identity);
        return { summary: `Retrieved customer ${data?.customer?.name || args.customerId}.`, data };
      })
  );

  registerWriteOperation(server, services, {
    name: 'create_customer',
    title: 'Create Customer',
    description: 'Create a new customer record.',
    inputSchema: z.object(customerBase),
    build: async (args) => ({
      method: 'POST',
      path: '/customers',
      body: args,
      preview: args,
      summary: `Create customer '${args.name}'`,
    }),
  });

  registerWriteOperation(server, services, {
    name: 'update_customer',
    title: 'Update Customer',
    description: 'Update fields on an existing customer (unspecified fields are kept).',
    inputSchema: z.object({ customerId: oid, ...partial(customerBase) }),
    build: async (args, identity) => {
      const cid = id(args.customerId, 'customerId');
      const current = (await backendClient.get(`/customers/${cid}`, undefined, identity))?.customer;
      return {
        method: 'PUT',
        path: `/customers/${cid}`,
        body: mergeFields(current, args, CUSTOMER_FIELDS),
        preview: { customer: current?.name, changes: changedFields(args, ['customerId']) },
        summary: `Update customer '${current?.name || cid}'`,
      };
    },
  });

  registerWriteOperation(server, services, {
    name: 'delete_customer',
    title: 'Delete Customer',
    description: 'Permanently delete a customer. The ERP refuses if the customer has orders.',
    destructive: true,
    inputSchema: z.object({ customerId: oid }),
    build: async (args, identity) => {
      const cid = id(args.customerId, 'customerId');
      const current = (await backendClient.get(`/customers/${cid}`, undefined, identity))?.customer;
      return {
        method: 'DELETE',
        path: `/customers/${cid}`,
        preview: { customer: current?.name, phone: current?.phone },
        summary: `DELETE customer '${current?.name || cid}'`,
      };
    },
  });

  // ---------------- Products ----------------
  server.registerTool(
    'get_products',
    {
      title: 'List Products',
      description: 'Product catalogue with material recipes. Filter by category, active flag, or search.',
      inputSchema: z.object({
        ...pageLimit,
        category: z.string().trim().max(60).optional(),
        isActive: z.boolean().optional(),
        search: z.string().trim().max(100).optional(),
      }),
      annotations: READ_ONLY,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_products', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/products',
          {
            page,
            limit,
            category: args.category,
            isActive: args.isActive !== undefined ? String(args.isActive) : undefined,
            search: args.search,
          },
          identity
        );
        return { summary: `Retrieved ${data?.products?.length || 0} product(s).`, data };
      })
  );

  server.registerTool(
    'get_product_details',
    {
      title: 'Get Product Details',
      description: 'Single product with its material recipe.',
      inputSchema: z.object({ productId: oid }),
      annotations: READ_ONLY,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_product_details', ctx, services }, async (identity) => {
        const data = await backendClient.get(`/products/${id(args.productId, 'productId')}`, undefined, identity);
        return { summary: `Retrieved product ${data?.product?.name || args.productId}.`, data };
      })
  );

  registerWriteOperation(server, services, {
    name: 'create_product',
    title: 'Create Product',
    description: 'Create a catalogue product (image must be an existing URL; file upload is not supported over MCP).',
    inputSchema: z.object(productBase),
    build: async (args) => ({
      method: 'POST',
      path: '/products',
      body: args,
      preview: args,
      summary: `Create product '${args.name}' @ ${args.sellingPrice}`,
    }),
  });

  registerWriteOperation(server, services, {
    name: 'update_product',
    title: 'Update Product',
    description: 'Update fields on an existing product (unspecified fields are kept).',
    inputSchema: z.object({ productId: oid, ...partial(productBase) }),
    build: async (args, identity) => {
      const pid = id(args.productId, 'productId');
      const current = (await backendClient.get(`/products/${pid}`, undefined, identity))?.product;
      const existing = {
        ...current,
        materialRecipe: (current?.materialRecipe || []).map((r) => ({
          material: r.material?._id || r.material,
          quantityPerUnit: r.quantityPerUnit,
        })),
      };
      return {
        method: 'PUT',
        path: `/products/${pid}`,
        body: mergeFields(existing, args, PRODUCT_FIELDS),
        preview: { product: current?.name, changes: changedFields(args, ['productId']) },
        summary: `Update product '${current?.name || pid}'`,
      };
    },
  });

  registerWriteOperation(server, services, {
    name: 'delete_product',
    title: 'Delete Product',
    description: 'Delete a product (the ERP deactivates it instead when it is referenced by orders).',
    destructive: true,
    inputSchema: z.object({ productId: oid }),
    build: async (args, identity) => {
      const pid = id(args.productId, 'productId');
      const current = (await backendClient.get(`/products/${pid}`, undefined, identity))?.product;
      return {
        method: 'DELETE',
        path: `/products/${pid}`,
        preview: { product: current?.name, sku: current?.sku },
        summary: `DELETE product '${current?.name || pid}'`,
      };
    },
  });
}
