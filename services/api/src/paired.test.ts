import { afterEach, expect, it } from 'vitest';
import { PLANS, formatInr, monthlyPriceInr, referralCodeFor } from '@kidpc/shared';
import {
  emailedCode,
  adultApproval,
  createHarness,
  ist,
  onboard,
  type Harness,
} from './testing/harness.js';
import { emailOutbox, planOrders } from './db/schema.js';

let h: Harness;
const now = () => ist('2026-03-14T10:00:00');
const child = { displayName: 'Mira', birthYear: 2018, birthMonth: 5, pin: '1234' };
afterEach(async () => {
  await h?.close();
});
const auth = (token: string) => ({ authorization: 'Bearer ' + token });
const post = (token: string, path: string, payload: Record<string, unknown> = {}) =>
  h.app.inject({ method: 'POST', url: '/v1' + path, headers: auth(token), payload });
const get = async (token: string, path: string) =>
  (await h.app.inject({ method: 'GET', url: '/v1' + path, headers: auth(token) })).json();

it('pairs parent stop with TV acknowledgment after Paint → Typing → Numbers', async () => {
  h = await createHarness(now());
  const { guardian, kid, childId } = await onboard(h, 'paired@example.com', child, {
    dailyMinutes: 30,
    allowedAppIds: ['paint', 'typing', 'numbers'],
    sessionSummaries: true,
  });
  const start = async (appId: string) => (await post(kid, '/sessions', { appId })).json();
  const paint = await start('paint');
  expect(paint.localRoute).toBe('/play/paint');
  for (const appId of ['typing', 'numbers']) {
    h.advanceMinutes(2);
    const switched = await start(appId);
    expect(switched).toMatchObject({
      id: paint.id,
      deadline: paint.deadline,
      localRoute: '/play/' + appId,
      autoLaunchAppId: appId,
    });
    expect(
      (await post(kid, '/sessions/' + paint.id + '/heartbeat', { active: true })).statusCode,
    ).toBe(200);
  }
  expect((await post(kid, '/sessions', { appId: 'memory' })).statusCode).toBe(403);
  expect((await get(kid, '/home')).time.usedTodayMinutes).toBe(4);
  const url = '/sessions/' + paint.id;
  expect((await post(kid, url + '/ack')).statusCode).toBe(404);
  const stop = await post(guardian, '/children/' + childId + '/reset', { scope: 'session' });
  expect(stop.json().stoppedId).toBe(paint.id);
  expect((await get(guardian, '/stops/' + paint.id)).acknowledged).toBe(false);
  expect((await post(kid, url + '/heartbeat')).statusCode).toBe(404);
  expect(await get(kid, '/sessions/current')).toBeNull();
  expect((await post(kid, url + '/ack')).statusCode).toBe(200);
  expect((await get(guardian, '/stops/' + paint.id)).acknowledged).toBe(true);
  const history = '/children/' + childId + '/usage';
  expect((await get(guardian, history)).sessions).toMatchObject([
    { app: 'numbers', minutes: 4, endReason: 'parent_ended' },
  ]);
  await h.setPolicy(guardian, childId, {
    dailyMinutes: 30,
    allowedAppIds: ['paint'],
    sessionSummaries: false,
  });
  expect(await get(guardian, history)).toMatchObject({ sessions: [], progress: [] });
});

it('passive polls neither bill nor keep an idle TV alive', async () => {
  h = await createHarness(now());
  const { kid } = await onboard(h, 'idle-tv@example.com', child, {
    dailyMinutes: 30,
    allowedAppIds: ['paint'],
    idleTimeoutMinutes: 2,
  });
  const session = (await post(kid, '/sessions', { appId: 'paint' })).json();
  const beat = '/sessions/' + session.id + '/heartbeat';
  h.advanceMinutes(1);
  expect((await post(kid, beat, { active: false })).json().idleDeadline).toBe(session.idleDeadline);
  h.advanceMinutes(1);
  expect((await post(kid, beat, { active: false })).json()).toMatchObject({
    state: 'terminated',
    endReason: 'idle_timeout',
  });
  expect((await post(kid, beat, { active: true })).statusCode).toBe(404);
  expect((await get(kid, '/home')).time.usedTodayMinutes).toBe(0);
});

it('rejects missing, expired and reused adult confirmations', async () => {
  h = await createHarness(now());
  const { guardian, childId } = await onboard(h, 'adult@example.com', child);
  const reset = (headers = {}) =>
    h.app.inject({
      method: 'POST',
      url: '/v1/children/' + childId + '/reset',
      headers: { ...auth(guardian), ...headers },
      payload: { scope: 'pin', pin: '2323' },
    });
  expect((await reset()).statusCode).toBe(403);
  expect(
    (await post(guardian, '/auth/adult', { action: true, password: 'incorrect' })).statusCode,
  ).toBe(403);
  const expired = await adultApproval(h.app, guardian);
  h.advanceMinutes(1);
  expect((await reset(expired)).statusCode).toBe(403);
  const fresh = await adultApproval(h.app, guardian);
  expect((await reset(fresh)).statusCode).toBe(200);
  expect((await reset(fresh)).statusCode).toBe(403);
});

it('stores no child when verification is unavailable', async () => {
  h = await createHarness(now(), { CONSENT_VERIFIER: 'unavailable' });
  const token = await h.registerGuardian('paused@example.com');
  expect((await post(token, '/children', child)).statusCode).toBe(409);
  expect(await get(token, '/me')).toMatchObject({ verification: null, children: [] });
});

it('quotes identical integer rates for 1–8 children, including invitations and email', async () => {
  h = await createHarness(now());
  for (const plan of PLANS)
    for (let n = 1; n <= 8; n++)
      for (const invited of [false, true]) {
        const email = plan.id + n + Number(invited) + '@example.com';
        const expected =
          plan.id === 'lite' ? 299 + 150 * Math.max(0, n - 2) : 999 + 500 * Math.max(0, n - 2);
        expect(monthlyPriceInr(plan, n)).toBe(expected);
        const res = await h.app.inject({
          method: 'POST',
          url: '/v1/orders',
          payload: {
            email,
            planId: plan.id,
            children: n,
            referralCode: invited ? referralCodeFor('gdn_sample') : undefined,
          },
        });
        expect(res.json()).toMatchObject({ quotedInr: expected, trialDays: 0, referred: invited });
      }
  const db = h.runtime.ctx.database.db;
  const emails = await db.select().from(emailOutbox);
  const orders = await db.select().from(planOrders);
  expect(orders).toHaveLength(32);
  for (const order of orders) {
    const text = emails.find((m) => m.toAddress === order.email)?.bodyText;
    expect(text).toContain(formatInr(order.quotedInr));
    expect(text).toContain('waitlist');
    expect(text).not.toMatch(/payment link|free days/i);
  }
});

it('requires inbox proof for a first password even on a signed-in TV', async () => {
  h = await createHarness(now());
  const email = 'passwordless@example.com';
  await h.app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: { email, displayName: 'Parent' },
  });
  const verified = await h.app.inject({
    method: 'POST',
    url: '/v1/auth/email/verify',
    payload: { email, code: await emailedCode(h.runtime, email, 'verify_email') },
  });
  const refreshed = await h.app.inject({
    method: 'POST',
    url: '/v1/auth/refresh',
    cookies: { kidpc_rt: verified.cookies.find((c) => c.name === 'kidpc_rt')!.value },
  });
  expect(refreshed.statusCode).toBe(200);
  const set = (token: string) =>
    post(token, '/auth/password/set', { password: 'a-long-enough-password' });
  expect((await set(refreshed.json().accessToken)).statusCode).toBe(403);
  expect((await set(verified.json().accessToken)).statusCode).toBe(200);
});

it('banks the final active minute exactly once when the cutoff precedes the next poll', async () => {
  h = await createHarness(now());
  const { kid } = await onboard(h, 'cutoff@example.com', child, {
    dailyMinutes: 1,
    allowedAppIds: ['paint'],
  });
  const session = (await post(kid, '/sessions', { appId: 'paint' })).json();
  const path = '/sessions/' + session.id;
  const deadline = new Date(session.deadline);
  h.setClock(new Date(+deadline - 2000));
  await post(kid, path + '/heartbeat', { active: true });
  h.setClock(deadline);
  await Promise.all([
    post(kid, path + '/end', { reason: 'budget_exhausted' }),
    h.runtime.ctx.manager.reap(),
  ]);
  expect((await get(kid, '/home')).time.usedTodayMinutes).toBe(1);
  expect((await post(kid, '/sessions', { appId: 'paint' })).statusCode).toBe(403);
});
