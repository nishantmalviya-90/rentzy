import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { db, initDb } from '../src/db.ts';
import { refreshDemo, seedCatalog } from '../src/seed.ts';
import { runAutopilot } from '../src/services/bookings.ts';
import { addDays, today } from '../src/services/pricing.ts';

const app = createApp();
type Agent = ReturnType<typeof request.agent>;
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const day = (n: number) => addDays(today(), n);

async function signup(name: string, admin = false): Promise<Agent> {
  const agent = request.agent(app);
  const email = `${name.toLowerCase()}@real.test`;
  await agent.post('/api/auth/signup').send({ name, email, password: 'password123' }).expect(201);
  if (admin) await db.query(`UPDATE users SET role = 'admin' WHERE email = $1`, [email]);
  return agent;
}
async function demo(as: string): Promise<Agent> {
  const agent = request.agent(app);
  await agent.post('/api/auth/demo').send({ as }).expect(200);
  return agent;
}
const idOf = async (key: string) => (await db.query<{ id: number }>('SELECT id FROM listings WHERE seed_key = $1', [key])).rows[0]!.id;

async function newListing(who: Agent, extra = {}) {
  const { body } = await who.post('/api/images').set('Content-Type', 'image/jpeg').send(JPG).expect(201);
  return who.post('/api/listings').send({
    title: 'Real tripod', category: 'cameras', description: 'A sturdy tripod that I use every month.', condition: 'good', price_per_day: 100,
    deposit: 1000, retail_price: 5000, min_days: 1, max_days: 20, instant_book: false, city: 'Indore', area: 'Palasia', lat: 22.72, lng: 75.88,
    photos: [body.url], included: ['Tripod'], ...extra,
  });
}
async function book(who: Agent, listingId: number, start: string, end: string, extra = {}) {
  const order = await who.post('/api/orders').send({ items: [{ listingId, start, end }], phone: '9876543210', ...extra });
  if (order.status !== 201) return order;
  const pay = await who.post(`/api/orders/${order.body.orderId}/test-charge`).send({ succeed: true }).expect(200);
  const done = await who.post(`/api/orders/${order.body.orderId}/verify`).send(pay.body).expect(200);
  return { ...done, orderId: order.body.orderId as number, booking: done.body.bookings[0] as { id: number; status: string } };
}

let renter: Agent, owner: Agent, stranger: Agent, admin: Agent, demoRenter: Agent, demoOwner: Agent, demoAdmin: Agent, tripod: number;

beforeAll(async () => {
  await initDb({ inMemory: true });
  await seedCatalog();
  await refreshDemo();
  [renter, owner, stranger] = [await signup('Renter'), await signup('Owner'), await signup('Stranger')];
  admin = await signup('Boss', true);
  [demoRenter, demoOwner, demoAdmin] = [await demo('renter'), await demo('owner'), await demo('admin')];
});

describe('accounts', () => {
  it('ignores a role sent during signup', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: 'Sneaky', email: 'sneaky@real.test', password: 'password123', role: 'admin' });
    expect(res.body.user.role).toBe('user');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
  });
  it('does not accept a live-update pass as a login', async () => {
    const { body } = await renter.get('/api/auth/socket-pass').expect(200);
    const res = await request(app).get('/api/auth/me').set('Cookie', `session=${body.pass}`);
    expect(res.body.user).toBeNull();
  });
  it('blocks visitors and non-admins', async () => {
    await request(app).get('/api/bookings').expect(401);
    await renter.get('/api/admin/overview').expect(403);
  });
});

describe('listings', () => {
  it('goes live only after a review', async () => {
    const res = await newListing(owner);
    expect(res.body.status).toBe('review');
    tripod = res.body.id;
    await request(app).get(`/api/listings/${tripod}`).expect(404);
    await demoAdmin.post(`/api/admin/listings/${tripod}/review`).send({ approve: true }).expect(409);
    await admin.post(`/api/admin/listings/${tripod}/review`).send({ approve: true }).expect(200);
    await request(app).get(`/api/listings/${tripod}`).expect(200);
  });
  it('rejects fake photos and photos of other people', async () => {
    await owner.post('/api/images').set('Content-Type', 'image/png').send(Buffer.from('<script>')).expect(400);
    const { body } = await stranger.post('/api/images').set('Content-Type', 'image/jpeg').send(JPG);
    const res = await newListing(owner, { photos: [body.url] });
    expect(res.status).toBe(400);
  });
  it('keeps items added in the demo away from the public', async () => {
    const { body } = await newListing(demoOwner, { title: 'Demo only item' });
    await demoAdmin.post(`/api/admin/listings/${body.id}/review`).send({ approve: true }).expect(200);
    await request(app).get(`/api/listings/${body.id}`).expect(404);
    await demoRenter.get(`/api/listings/${body.id}`).expect(200);
    await demoOwner.put(`/api/listings/${await idOf('camping-tent')}`).send({}).expect(403);
  });
  it('searches safely, and by free dates', async () => {
    const find = async (query: string) => (await request(app).get(`/api/listings?size=60&${query}`).expect(200)).body.listings.map((l: any) => l.title);
    expect(await find('q=drone')).toContain('Camera drone with 3 batteries');
    expect(await find(`q=${encodeURIComponent("' OR 1=1 --")}`)).toEqual([]);
    expect(await find('q=%25')).toEqual([]);
    expect(await find(`q=acoustic&start=${day(1)}&end=${day(2)}`)).toEqual([]); // rented out in the sample data
    expect(await find(`q=acoustic&start=${day(20)}&end=${day(21)}`)).toHaveLength(1);
  });
});

describe('booking', () => {
  let id: number;
  it('takes prices from the server and applies coupon and delivery', async () => {
    const res = await request(app).post('/api/orders/quote').send({ items: [{ listingId: tripod, start: day(10), end: day(16), price: 1 }], coupon: 'welcome10', delivery: true });
    expect(res.body).toMatchObject({ rent: 630, discount: 63, delivery: 99, deposit: 1000, total: 1666 });
  });
  it('asks the owner after the payment', async () => {
    const res = await book(renter, tripod, day(0), day(2));
    expect((res as any).booking.status).toBe('requested');
    id = (res as any).booking.id;
    await stranger.get(`/api/bookings/${id}`).expect(404);
    await renter.get(`/api/orders/${(res as any).orderId}/invoice.pdf`).expect(200).expect('Content-Type', /pdf/);
    await stranger.get(`/api/orders/${(res as any).orderId}/invoice.pdf`).expect(404);
  });
  it('refuses the same dates, one after the other and at the same moment', async () => {
    expect((await book(stranger, tripod, day(2), day(4))).status).toBe(409);
    const both = await Promise.all([renter, stranger].map((who) => who.post('/api/orders').send({ items: [{ listingId: tripod, start: day(30), end: day(31) }], phone: '9876543210' })));
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });
  it('has a database rule behind the checks', async () => {
    const copy = 'INSERT INTO bookings (order_id, listing_id, start_date, end_date, price_per_day, rent, deposit) SELECT order_id, listing_id, start_date, end_date, price_per_day, rent, deposit FROM bookings WHERE id = $1';
    await expect(db.query(copy, [id])).rejects.toMatchObject({ code: '23P01' });
  });
  it('runs through handover, damage report and settlement', async () => {
    const act = (who: Agent, action: string, body = {}) => who.post(`/api/bookings/${id}/actions/${action}`).send(body);
    expect((await act(renter, 'accept')).status).toBe(409);
    expect((await act(owner, 'accept')).body.status).toBe('accepted');
    expect((await act(owner, 'handover')).body.status).toBe('active');
    await act(owner, 'report-damage', { amount: 5000, note: 'Broken leg' }).then((r) => expect(r.status).toBe(400));
    await act(owner, 'report-damage', { amount: 400, note: 'Broken leg' }).then((r) => expect(r.body.status).toBe('disputed'));
    await act(demoAdmin, 'resolve', { amount: 0 }).then((r) => expect(r.status).toBe(404));
    await act(admin, 'resolve', { amount: 250 }).then((r) => expect(r.body.status).toBe('completed'));
    const { body } = await renter.get(`/api/bookings/${id}`);
    expect(body.booking).toMatchObject({ refund: 750, owner_payout: 270 + 250, damage_amount: 250 });
    expect((await act(admin, 'resolve', { amount: 0 })).status).toBe(409);
  });
  it('allows one review, after the return', async () => {
    await renter.post(`/api/bookings/${id}/review`).send({ rating: 5, body: 'Very steady tripod.' }).expect(201);
    await renter.post(`/api/bookings/${id}/review`).send({ rating: 1, body: 'Changed my mind.' }).expect(409);
    expect((await request(app).get(`/api/listings/${tripod}`)).body.listing).toMatchObject({ rating: 5, reviews: 1 });
  });
  it('accepts only a genuine payment, and only once', async () => {
    const order = await renter.post('/api/orders').send({ items: [{ listingId: tripod, start: day(40), end: day(41) }], phone: '9876543210' }).expect(201);
    const path = `/api/orders/${order.body.orderId}`;
    await renter.post(`${path}/test-charge`).send({ succeed: false }).expect(402);
    await renter.post(`${path}/verify`).send({ paymentId: 'pay_fake', signature: 'fake' }).expect(400);
    const pay = await renter.post(`${path}/test-charge`).send({ succeed: true });
    await renter.post(`${path}/verify`).send(pay.body).expect(200);
    await renter.post(`${path}/verify`).send(pay.body).expect(200);
    const { rows } = await db.query('SELECT 1 FROM booking_events e JOIN bookings b ON b.id = e.booking_id WHERE b.order_id = $1', [order.body.orderId]);
    expect(rows).toHaveLength(1);
  });
  it('frees the dates when nobody pays in time', async () => {
    const order = await renter.post('/api/orders').send({ items: [{ listingId: tripod, start: day(50), end: day(51) }], phone: '9876543210' }).expect(201);
    const pay = await renter.post(`/api/orders/${order.body.orderId}/test-charge`).send({ succeed: true });
    await db.query(`UPDATE orders SET created_at = now() - interval '11 minutes' WHERE id = $1`, [order.body.orderId]);
    await renter.post(`/api/orders/${order.body.orderId}/verify`).send(pay.body).expect(409);
    expect((await book(stranger, tripod, day(50), day(51)) as any).booking.status).toBe('requested');
  });
});

describe('demo', () => {
  it('answers for sample owners and hides real people from the demo owner', async () => {
    const res = await book(renter, await idOf('party-speaker'), day(20), day(21)) as any;
    expect(res.booking.status).toBe('accepted');
    await demoOwner.get(`/api/bookings/${res.booking.id}`).expect(404);
    const list = (await demoOwner.get('/api/bookings?as=owner')).body.bookings;
    expect(list.map((b: any) => b.renter_name)).not.toContain('Renter');
    await db.query('UPDATE bookings SET start_date = $2, end_date = $3 WHERE id = $1', [res.booking.id, day(-5), day(-4)]);
    await runAutopilot();
    expect((await renter.get(`/api/bookings/${res.booking.id}`)).body.booking).toMatchObject({ status: 'completed', refund: 3500 });
  });
  it('lets the demo renter and owner play both sides, but not touch real items', async () => {
    const res = await book(demoRenter, await idOf('mirrorless-camera'), day(40), day(41)) as any;
    expect(res.booking.status).toBe('requested');
    await demoOwner.post(`/api/bookings/${res.booking.id}/actions/accept`).expect(200);
    expect((await book(demoRenter, tripod, day(60), day(61))).status).toBe(409);
    await demoRenter.post('/api/chats').send({ listingId: tripod }).expect(403);
  });
  it('resets without touching real accounts', async () => {
    const count = async () => (await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM bookings b JOIN orders o ON o.id = b.order_id JOIN users u ON u.id = o.renter_id WHERE NOT u.is_demo')).rows[0]!.n;
    const before = await count();
    await refreshDemo(true);
    expect(await count()).toBe(before);
  });
  it('keeps admin views apart', async () => {
    const names = (await demoAdmin.get('/api/admin/users')).body.users.map((u: any) => u.name);
    expect(names).toContain('Riya Sharma');
    expect(names).not.toContain('Renter');
    await demoAdmin.get('/api/admin/overview').expect(200);
    await demoOwner.get('/api/owner/summary').expect(200);
    await demoAdmin.post('/api/admin/coupons/WELCOME10/active').send({ active: false }).expect(403);
  });
});

describe('chat', () => {
  it('is private to two people, and sample owners answer by themselves', async () => {
    const { body } = await renter.post('/api/chats').send({ listingId: tripod }).expect(200);
    await renter.post(`/api/chats/${body.id}/messages`).send({ body: 'Is it still free?' }).expect(201);
    expect((await owner.get('/api/notifications')).body.unreadChats).toBe(1);
    expect((await owner.get(`/api/chats/${body.id}`)).body.messages).toHaveLength(1);
    await stranger.get(`/api/chats/${body.id}`).expect(404);
    const sample = await renter.post('/api/chats').send({ listingId: await idOf('sewing-machine') });
    await renter.post(`/api/chats/${sample.body.id}/messages`).send({ body: 'Hello' }).expect(201);
    expect((await renter.get(`/api/chats/${sample.body.id}`)).body.messages).toHaveLength(2);
  });
});
