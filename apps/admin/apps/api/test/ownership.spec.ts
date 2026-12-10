import { bootHarness, type Harness } from './harness';

/**
 * Ownership transfer, over HTTP.
 *
 * The Owner is the one super_admin who can appoint other super_admins, and
 * until now there was no product path to move that flag: the self-delete
 * refusal told the Owner to "transfer ownership first" about a capability
 * that did not exist. These tests pin the transfer endpoint that closes it.
 */
describe('ownership transfer', () => {
  let h: Harness;
  let ownerId: number;
  let secondId: number;
  let plainId: number;

  const password = 'OwnerPass123';

  const signin = async (email: string) => {
    const agent = h.agent();
    await agent
      .post('/api/auth/local/signin')
      .set('X-Fingerprint', `fp-${email}`)
      .send({ user: { email, password } })
      .expect(200);
    return agent;
  };

  beforeAll(async () => {
    h = await bootHarness();
    ownerId = await h.seedUser({
      name: 'Owner',
      email: 'owner@example.com',
      password,
      role: 'super_admin',
    });
    h.users.setOwner(ownerId);
    secondId = await h.seedUser({
      name: 'Second',
      email: 'second@example.com',
      password,
      role: 'super_admin',
    });
    await h.seedUser({ name: 'Admin', email: 'admin@example.com', password, role: 'admin' });
    plainId = await h.seedUser({ name: 'Plain', email: 'plain@example.com', password });
    await h.seedUser({
      name: 'Retired',
      email: 'retired@example.com',
      password,
      role: 'super_admin',
      status: 'disabled',
    });
  });

  afterAll(async () => {
    await h.close();
  });

  const transfer = (agent: ReturnType<Harness['agent']>, id: number) =>
    agent.post(`/api/admin/users/${id}/transfer-ownership`);

  it('refuses a plain admin and a non-owner super_admin', async () => {
    const admin = await signin('admin@example.com');
    await transfer(admin, secondId).expect(403);

    const second = await signin('second@example.com');
    await transfer(second, plainId).expect(403);
  });

  it('refuses a transfer to the Owner themself, a non-super_admin, a missing or a disabled account', async () => {
    const owner = await signin('owner@example.com');

    await transfer(owner, ownerId).expect(400);
    await transfer(owner, plainId).expect(400);

    const adminId = h.users.getByEmail('admin@example.com')?.id as number;
    await transfer(owner, adminId).expect(400);

    await transfer(owner, 99999).expect(404);

    const retiredId = h.users.getByEmail('retired@example.com')?.id as number;
    await transfer(owner, retiredId).expect(400);
  });

  it('moves ownership in one step and audits it', async () => {
    const owner = await signin('owner@example.com');
    const res = await transfer(owner, secondId).expect(200);

    expect(res.body.id).toBe(secondId);
    expect(res.body.role).toBe('super_admin');
    expect(res.body.isOwner).toBe(true);

    expect(h.users.getOwner()?.id).toBe(secondId);
    expect(h.users.getById(ownerId)?.isOwner).toBe(false);
    expect(h.users.getAll().filter((user) => user.isOwner)).toHaveLength(1);

    const audit = h.db
      .prepare(
        "SELECT * FROM audit_log WHERE action = 'admin:owner_transfer' ORDER BY id DESC LIMIT 1",
      )
      .get() as { actor_id: number; user_id: number; target: string } | undefined;
    expect(audit?.actor_id).toBe(ownerId);
    expect(audit?.target).toBe('second@example.com');
  });

  it('gives the powers (and only the new Owner has them) to the successor', async () => {
    // The old Owner is now a plain super_admin: appointing another super_admin
    // is refused…
    const oldOwner = await signin('owner@example.com');
    await oldOwner
      .post(`/api/admin/users/${plainId}/role`)
      .send({ role: 'super_admin' })
      .expect(403);

    // …and the new Owner can do it.
    const owner = await signin('second@example.com');
    const promoted = await owner
      .post(`/api/admin/users/${plainId}/role`)
      .send({ role: 'super_admin' })
      .expect(200);
    expect(promoted.body.role).toBe('super_admin');
  });

  it('lets the former Owner delete their own account afterwards', async () => {
    const oldOwner = await signin('owner@example.com');
    await oldOwner.delete('/api/me').expect(200);
    expect(h.users.getByEmail('owner@example.com')).toBeFalsy();
  });
});
