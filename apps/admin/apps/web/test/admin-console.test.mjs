import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/**
 * The admin console's write verbs.
 *
 * Public registration is closed, so creating an account moved here: the form
 * posts to the operator-only endpoint, role offers follow the signed-in
 * account's rank, and ownership transfer (the only exit from being the
 * Owner) is guarded by the same type-the-email confirm as deletion. The API
 * enforces every rule again server-side; these pins keep the screen from
 * offering a verb the account cannot complete, or hiding one it can.
 */
const ROOT = new URL('../src/', import.meta.url).pathname;
const read = (path) => readFileSync(join(ROOT, path), 'utf-8');

const console_ = read('routes/AdminConsole.tsx');

describe('creating an account from the console', () => {
  it('posts to the operator endpoint with an optional password', () => {
    assert.match(console_, /api\('\/admin\/users', \{\s*method: 'POST'/);
    assert.match(console_, /\.\.\.\(newPassword \? \{ password: newPassword \} : \{\}\)/);
    assert.match(console_, /t\('admin\.create\.passwordHint'\)/);
  });

  it('offers only the roles the signed-in account may create', () => {
    assert.match(
      console_,
      /currentUser\?\.isOwner === true\s*\n\s*\? \['user', 'admin', 'super_admin'\]/,
    );
    assert.match(console_, /: isSuper\s*\n\s*\? \['user', 'admin'\]\s*\n\s*: \['user'\]/);
  });
});

describe('role and delete buttons follow the API', () => {
  it('shows change-role to any super_admin, super_admin rows to the Owner only', () => {
    assert.match(console_, /const canChangeRole =[\s\S]*?isSuper &&/);
    assert.match(console_, /\(iAmOwner \|\| entry\.role !== 'super_admin'\)/);
  });

  it('shows delete to any super_admin except on protected rows', () => {
    assert.match(console_, /\{isSuper && !self && !protectedEntry \? \(/);
  });

  it('offers every assignable role in the dialog, super_admin to the Owner only', () => {
    assert.match(
      console_,
      /assignableRoles[\s\S]*?currentUser\?\.isOwner === true \? \['user', 'admin', 'super_admin'\] : \['user', 'admin'\]/,
    );
  });
});

describe('transferring ownership', () => {
  it('posts to the transfer endpoint and refreshes the session', () => {
    assert.match(console_, /transfer-ownership/);
    assert.match(console_, /void refresh\(\)/);
  });

  it('is offered only to the Owner, on active super_admin rows', () => {
    assert.match(
      console_,
      /const canTransfer =[\s\S]*?iAmOwner &&[\s\S]*?entry\.role === 'super_admin' &&[\s\S]*?entry\.status === 'active'/,
    );
  });

  it('requires typing the recipient email, like deletion', () => {
    assert.match(console_, /disabled=\{transferTyped !== pendingTransfer\.email\}/);
  });
});
