import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { loadConfig } from '../src/config/env.js';
import { ALL_SCOPES, ROLE_SCOPES } from '../src/auth/role-scopes.js';
import { TOOL_PERMISSIONS } from '../src/auth/permissions.js';
import { createMcpServerInstance } from '../src/server.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendSrc = path.resolve(here, '../../backend/src');
const mcpSrc = path.resolve(here, '../src');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );
}
const norm = (p) => p.replace(/\$\{[^}]+\}/g, ':id').replace(/:[A-Za-z]+/g, ':id').replace(/\/+$/, '') || '/';

// Backend operations deliberately NOT exposed over MCP (documented in docs/MCP_TOOLS.md).
const INTENTIONALLY_EXCLUDED = new Set([
  'POST /auth/register', // public self-registration: not an AI operation
  'POST /auth/login', // credential entry happens in the OAuth login page, never via the model
  'POST /auth/managers', // would pass a new password through the LLM transcript
  'POST /products/upload-image', // multipart binary upload is not representable as an MCP tool
  'POST /auth/me/profile-picture', // multipart image upload (use update_my_profile with a picture URL)
  'POST /auth/users/:id/profile-picture', // multipart image upload (use update_user_profile with a picture URL)
]);

function backendOperations() {
  const mounts = {};
  const appJs = fs.readFileSync(path.join(backendSrc, 'app.js'), 'utf8');
  for (const m of appJs.matchAll(/app\.use\('(\/api\/[^']+)',\s*(?:\w+,\s*)?(\w+Routes)\)/g)) {
    mounts[m[2]] = m[1].replace('/api', '');
  }
  const importMap = {};
  for (const m of appJs.matchAll(/import (\w+Routes) from '\.\/routes\/(\w+)\.js'/g)) importMap[m[2]] = m[1];

  const ops = new Set();
  for (const file of fs.readdirSync(path.join(backendSrc, 'routes'))) {
    const base = mounts[importMap[file.replace('.js', '')]];
    if (!base) continue;
    const src = fs.readFileSync(path.join(backendSrc, 'routes', file), 'utf8');
    for (const m of src.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)) {
      ops.add(`${m[1].toUpperCase()} ${norm(base + (m[2] === '/' ? '' : m[2]))}`);
    }
    for (const m of src.matchAll(/router\.route\('([^']+)'\)((?:\s*\.\w+\([^)]*\))+)/g)) {
      for (const v of m[2].matchAll(/\.(get|post|put|patch|delete)\(/g)) {
        ops.add(`${v[1].toUpperCase()} ${norm(base + (m[1] === '/' ? '' : m[1]))}`);
      }
    }
  }
  return ops;
}

function mcpOperations() {
  const ops = new Set();
  for (const file of walk(mcpSrc).filter((f) => f.endsWith('.js'))) {
    const src = fs.readFileSync(file, 'utf8');
    // A path literal is either '...' / "..." or a `template` (which may embed quotes inside ${...}).
    const PATH = "((?:'[^']*')|(?:\"[^\"]*\")|(?:`[^`]*`))";
    const strip = (lit) => lit.slice(1, -1);
    for (const m of src.matchAll(new RegExp(`backendClient\\.(get|post|put|patch|delete)\\(\\s*${PATH}`, 'g'))) {
      ops.add(`${m[1].toUpperCase()} ${norm(strip(m[2]))}`);
    }
    for (const m of src.matchAll(new RegExp(`method:\\s*'(GET|POST|PUT|PATCH|DELETE)',\\s*path:\\s*${PATH}`, 'g'))) {
      ops.add(`${m[1]} ${norm(strip(m[2]))}`);
    }
  }
  return ops;
}

test('Every backend REST operation is reachable through an MCP tool (or explicitly excluded)', () => {
  const backend = backendOperations();
  const mcp = mcpOperations();
  assert.ok(backend.size > 50, `route scan looks broken (found ${backend.size})`);
  const missing = [...backend].filter((op) => !mcp.has(op) && !INTENTIONALLY_EXCLUDED.has(op));
  assert.deepEqual(missing, [], `Backend operations with no MCP tool: ${missing.join(', ')}`);
  for (const ex of INTENTIONALLY_EXCLUDED) assert.ok(backend.has(ex), `stale exclusion: ${ex}`);
});

test('Tool registry and authorization policy are in exact parity; write tools come in prepare/execute pairs', () => {
  const names = [];
  const orig = McpServer.prototype.registerTool;
  McpServer.prototype.registerTool = function patched(n, ...rest) {
    names.push(n);
    return orig.call(this, n, ...rest);
  };
  try {
    createMcpServerInstance({ config: loadConfig({ nodeEnv: 'test' }) });
  } finally {
    McpServer.prototype.registerTool = orig;
  }
  assert.deepEqual(names.filter((n) => !TOOL_PERMISSIONS[n]), [], 'tools without an authorization policy');
  assert.deepEqual(Object.keys(TOOL_PERMISSIONS).filter((n) => !names.includes(n)), [], 'policies without a tool');
  for (const n of names.filter((x) => x.startsWith('prepare_'))) {
    assert.ok(names.includes(n.replace('prepare_', 'execute_')), `${n} has no execute_ counterpart`);
  }
  assert.equal(new Set(names).size, names.length, 'duplicate tool names');
});

test('RBAC matrix: Artisan is self-service only; payments and other-user edits are Admin-only', () => {
  const allowedFor = (role) =>
    Object.entries(TOOL_PERMISSIONS)
      .filter(([, p]) => p.roles.includes(role) && p.scopes.every((s) => ROLE_SCOPES[role].includes(s)))
      .map(([n]) => n)
      .sort();

  const artisan = allowedFor('Artisan');
  assert.ok(artisan.every((n) => !n.startsWith('prepare_') && !n.startsWith('execute_')), 'Artisan has no approval-flow writes');
  assert.deepEqual(artisan.filter((n) => /^(prepare|execute|update|create|delete|mark)/.test(n)), ['update_my_assignment_progress', 'update_my_profile']);

  const manager = allowedFor('Manager');
  // Backend: Admin-only payments and Admin-only editing of other users' profiles.
  for (const n of ['prepare_create_payment', 'prepare_payment_status_update', 'prepare_update_user_profile']) {
    assert.ok(!manager.includes(n), `Manager must not be able to use ${n}`);
  }
  // Backend now lets Managers list users and approve/reject Artisan accounts.
  for (const n of ['get_users', 'prepare_approve_user', 'prepare_reject_user']) {
    assert.ok(manager.includes(n), `Manager should be able to use ${n}`);
  }
  assert.ok(!artisan.includes('get_users'), 'Artisan must not list users');
  const admin = allowedFor('Admin');
  for (const n of ['get_users', 'prepare_approve_user', 'prepare_create_payment', 'prepare_create_customer']) {
    assert.ok(admin.includes(n), `Admin should be able to use ${n}`);
  }
  // Every defined scope is granted to at least one role (no dead scopes).
  const granted = new Set(Object.values(ROLE_SCOPES).flat());
  assert.deepEqual(ALL_SCOPES.filter((s) => !granted.has(s)), []);
});
