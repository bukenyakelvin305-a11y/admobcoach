const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const randomHex = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const passwordHash = async (password, salt) => {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256));
};
const json = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers: { 'Cache-Control': 'no-store', ...headers }
});
const html = (body, status = 200) => new Response(body, {
  status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
});
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const prices = { master: 15000, launch: 150000 };
const packageNames = { master: 'Master Course', launch: 'App Launch Package' };
const cookieHeader = token => `session=${token}; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Lax`;
const clearCookie = 'session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax';

async function currentUser(request, db) {
  const match = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)session=([a-f0-9]{64})/);
  if (!match) return null;
  const tokenHash = await digest(match[1]);
  return db.prepare(
    'SELECT u.phone,u.name,u.email,u.master,u.launch FROM users u JOIN sessions s ON s.phone=u.phone WHERE s.token=? AND s.expires>?'
  ).bind(tokenHash, Date.now()).first();
}

function originIsValid(request, url) {
  return request.headers.get('Origin') === url.origin;
}

async function createNardoPayLink(env, payload) {
  if (!env.NARDOPAY_API_KEY) throw new Error('NardoPay is not configured yet.');
  const response = await fetch('https://mczqwqsvumfsneoknlep.supabase.co/functions/v1/create-payment-link-api', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.NARDOPAY_API_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify(payload)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success !== true || typeof result.url !== 'string') {
    throw new Error(result.message || result.error || 'NardoPay could not create the checkout link.');
  }
  const checkoutUrl = new URL(result.url);
  if (checkoutUrl.protocol !== 'https:' || !['nardopay.com', 'www.nardopay.com'].includes(checkoutUrl.hostname)) {
    throw new Error('NardoPay returned an unexpected checkout address.');
  }
  return result;
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false;
  const aa = a.toLowerCase(), bb = b.toLowerCase();
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= aa.charCodeAt(i) ^ bb.charCodeAt(i);
  return diff === 0;
}

async function verifyNardoPaySignature(rawBody, signature, secret) {
  if (!secret || !safeEqualHex(signature, signature)) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = hex(await crypto.subtle.sign('HMAC', key, rawBody));
  return safeEqualHex(expected, signature);
}

async function handleNardoPayWebhook(request, env, db) {
  if (!db || !env.NARDOPAY_WEBHOOK_SECRET || !env.NARDOPAY_API_KEY) {
    return json({ error: 'NardoPay webhook is not configured.' }, 503);
  }
  const rawBody = await request.arrayBuffer();
  const signature = request.headers.get('X-NardoPay-Signature') || '';
  if (!await verifyNardoPaySignature(rawBody, signature, env.NARDOPAY_WEBHOOK_SECRET)) {
    return json({ error: 'Invalid NardoPay webhook signature.' }, 401);
  }
  let event;
  try { event = JSON.parse(new TextDecoder().decode(rawBody)); }
  catch { return json({ error: 'Invalid webhook payload.' }, 400); }

  const headerEvent = request.headers.get('X-NardoPay-Event');
  if (!event || !['payment.completed', 'payment.failed'].includes(event.event) || event.event !== headerEvent) {
    return json({ received: true });
  }
  const expectedLiveMode = String(env.NARDOPAY_LIVE_MODE || '').toLowerCase() === 'true';
  if (event.livemode !== expectedLiveMode) return json({ error: 'Payment environment does not match.' }, 400);

  const orderId = String(event.metadata?.order_id || '');
  const transactionId = String(event.transaction_id || '');
  if (!orderId || !transactionId) return json({ error: 'Missing order or transaction reference.' }, 400);
  const order = await db.prepare('SELECT * FROM orders WHERE tx_ref=?').bind(orderId).first();
  if (!order) return json({ error: 'Order not found.' }, 404);

  if (event.event === 'payment.completed') {
    const paidAmount = Number(event.amount);
    if (event.status !== 'completed' || String(event.currency || '').toUpperCase() !== order.currency ||
        !Number.isFinite(paidAmount) || paidAmount !== Number(order.amount)) {
      return json({ error: 'Payment does not match the expected order.' }, 400);
    }
  }

  const insert = await db.prepare(
    'INSERT OR IGNORE INTO payment_events(transaction_id,event,order_id,received_at) VALUES(?,?,?,?)'
  ).bind(transactionId, event.event, orderId, Date.now()).run();
  if (!insert.meta || insert.meta.changes === 0) return json({ received: true, duplicate: true });

  if (event.event === 'payment.completed') {
    await db.batch([
      db.prepare("UPDATE orders SET status='paid',provider_id=?,paid_at=? WHERE tx_ref=? AND status='pending'")
        .bind(transactionId, Date.now(), orderId),
      db.prepare(`UPDATE users SET ${order.package}=1 WHERE phone=? AND EXISTS (SELECT 1 FROM orders WHERE tx_ref=? AND status='paid')`)
        .bind(order.phone, orderId)
    ]);
  } else {
    await db.prepare("UPDATE orders SET status='failed',provider_id=? WHERE tx_ref=? AND status='pending'")
      .bind(transactionId, orderId).run();
  }
  return json({ received: true });
}

function paymentResultPage(title, message, success) {
  return html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment status · AdMob Giants</title><link rel="stylesheet" href="/style.css"><main class="result"><div class="resultMark">${success ? '✓' : '!'}</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><a class="button" href="/member">Go to my account</a><p><a href="/payment.html">Return to checkout</a></p></main></html>`);
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const path = url.pathname;
  const db = env.DB;

  // Public website files do not depend on the database being configured.
  const publicFiles = new Set([
    '/', '/index.html', '/login.html', '/payment.html', '/starter.html',
    '/day1.html', '/day2.html', '/day3.html', '/master.html', '/launch.html',
    '/about.html', '/style.css', '/site.js', '/checkout.js', '/progress.js',
    '/favicon.ico', '/robots.txt'
  ]);
  if (publicFiles.has(path) || path.startsWith('/assets/')) return next();

  if (path === '/api/nardopay-webhook') {
    if (request.method !== 'POST') return json({ error: 'POST required' }, 405);
    return handleNardoPayWebhook(request, env, db);
  }

  if (path.startsWith('/api/')) {
    if (!db) return json({ error: 'Database is not configured. Complete the Cloudflare D1 setup first.' }, 503);
    if (request.method !== 'POST') return json({ error: 'POST required' }, 405);
    if (!originIsValid(request, url)) return json({ error: 'Invalid request origin.' }, 403);
    let body;
    try { body = await request.json(); } catch { return json({ error: 'Invalid request body.' }, 400); }

    if (path === '/api/logout') {
      const match = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)session=([a-f0-9]{64})/);
      if (match) await db.prepare('DELETE FROM sessions WHERE token=?').bind(await digest(match[1])).run();
      return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
    }

    if (path === '/api/register' || path === '/api/login') {
      const phone = String(body.phone || '').replace(/[+\s()-]/g, '');
      const password = String(body.password || '');
      if (!/^\d{9,15}$/.test(phone) || password.length < 8 || password.length > 128) {
        return json({ error: 'Enter a valid international phone number and a password of 8–128 characters.' }, 400);
      }

      if (path === '/api/register') {
        const name = String(body.name || '').trim().slice(0, 100);
        const email = String(body.email || '').trim().toLowerCase().slice(0, 190);
        if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: 'Enter your name and a valid email address.' }, 400);
        }
        const salt = randomHex();
        try {
          await db.prepare('INSERT INTO users(phone,name,email,salt,pass,approved) VALUES(?,?,?,?,?,1)')
            .bind(phone, name, email, salt, await passwordHash(password, salt)).run();
        } catch (error) {
          const message = String(error?.message || error || '');
          if (/UNIQUE constraint failed:\s*users\.phone/i.test(message) ||
              /UNIQUE constraint failed.*users\.phone/i.test(message)) {
            return json({ error: 'This phone number is already registered. Please sign in instead.' }, 409);
          }
          console.error('AdMob Giants registration database error:', message);
          return json({ error: 'We could not create your account because of a database problem. Please try again later or contact support.' }, 500);
        }
      }

      const account = await db.prepare('SELECT phone,salt,pass,approved FROM users WHERE phone=?').bind(phone).first();
      if (!account || await passwordHash(password, account.salt) !== account.pass) {
        return json({ error: 'Incorrect phone number or password.' }, 401);
      }
      const sessionToken = randomHex();
      await db.prepare('INSERT INTO sessions(token,phone,expires) VALUES(?,?,?)')
        .bind(await digest(sessionToken), phone, Date.now() + 7 * 86400000).run();
      return json({ ok: true }, 200, { 'Set-Cookie': cookieHeader(sessionToken) });
    }

    const user = await currentUser(request, db);
    if (!user) return json({ error: 'Please sign in before continuing.' }, 401);

    if (path === '/api/checkout') {
      if (!env.NARDOPAY_API_KEY || !env.NARDOPAY_WEBHOOK_SECRET || !env.NARDOPAY_LIVE_MODE) {
        return json({ error: 'Secure NardoPay checkout is not configured yet. Please try again later.' }, 503);
      }
      const selected = String(body.package || '');
      if (!Object.hasOwn(prices, selected)) return json({ error: 'Choose a valid package.' }, 400);
      if (!user.email) return json({ error: 'Add an email address to your account before paying.' }, 400);
      const amount = prices[selected];
      const txRef = `AG-${Date.now()}-${randomHex().slice(0, 12)}`;
      await db.prepare('INSERT INTO orders(tx_ref,phone,package,amount,currency,status,created_at) VALUES(?,?,?,?,?,?,?)')
        .bind(txRef, user.phone, selected, amount, 'UGX', 'pending', Date.now()).run();
      try {
        const result = await createNardoPayLink(env, {
          link_type: 'payment',
          product_name: packageNames[selected],
          amount_mode: 'fixed',
          amount,
          currency: 'UGX',
          description: selected === 'master' ? 'AdMob Giants Master Course access' : 'AdMob Giants App Launch Package',
          metadata: { order_id: txRef, package: selected, customer_phone: user.phone },
          webhook_url: `${url.origin}/api/nardopay-webhook`,
          redirect_url: `${url.origin}/payment-return?order_id=${encodeURIComponent(txRef)}`,
          thank_you_message: 'Thank you for choosing AdMob Giants. Your course access will activate after payment confirmation.'
        });
        return json({ link: result.url });
      } catch (error) {
        await db.prepare('UPDATE orders SET status=? WHERE tx_ref=?').bind('failed', txRef).run();
        return json({ error: error.message || 'Could not connect to NardoPay. Please try again.' }, 502);
      }
    }

    if (path === '/api/admin') {
      if (!env.ADMIN_KEY || request.headers.get('Authorization') !== `Bearer ${env.ADMIN_KEY}`) return json({ error: 'Forbidden.' }, 403);
      const targetPhone = String(body.phone || '').replace(/[+\s()-]/g, '');
      if (!/^\d{9,15}$/.test(targetPhone)) return json({ error: 'Invalid phone number.' }, 400);
      if (body.action === 'approve') await db.prepare('UPDATE users SET approved=1 WHERE phone=?').bind(targetPhone).run();
      else if (['master', 'launch'].includes(body.action)) await db.prepare(`UPDATE users SET ${body.action}=1 WHERE phone=?`).bind(targetPhone).run();
      else return json({ error: 'Invalid action.' }, 400);
      return json({ ok: true });
    }
    return json({ error: 'Not found.' }, 404);
  }

  if (path === '/payment-return') {
    if (!db) return paymentResultPage('Payment processing', 'Your payment is being checked. Please contact support if your account does not update.', false);
    const user = await currentUser(request, db);
    if (!user) return Response.redirect(`${url.origin}/login.html?next=%2Fmember`, 302);
    const orderId = url.searchParams.get('order_id') || '';
    const order = await db.prepare('SELECT package,status FROM orders WHERE tx_ref=? AND phone=?').bind(orderId, user.phone).first();
    if (!order) return paymentResultPage('Payment status unavailable', 'We could not find that order on your account. Please contact support.', false);
    if (order.status === 'paid') return paymentResultPage('Payment confirmed', `${packageNames[order.package]} is active on your account.`, true);
    if (order.status === 'failed') return paymentResultPage('Payment not completed', 'The payment was not completed. You can return to checkout and try again.', false);
    return paymentResultPage('Payment is being confirmed', 'NardoPay has returned you to the site. Your course access will activate automatically after the signed payment confirmation arrives. You can check your account shortly.', false);
  }

  if (path === '/member') {
    if (!db) return Response.redirect(`${url.origin}/login.html`, 302);
    const user = await currentUser(request, db);
    if (!user) return Response.redirect(`${url.origin}/login.html?next=%2Fmember`, 302);
    const recentOrders = await db.prepare('SELECT package,amount,status,created_at FROM orders WHERE phone=? ORDER BY created_at DESC LIMIT 5').bind(user.phone).all();
    const ordersHtml = (recentOrders.results || []).map(order =>
      `<li>${escapeHtml(packageNames[order.package] || order.package)} — UGX ${Number(order.amount).toLocaleString('en-UG')} — ${escapeHtml(order.status)}</li>`
    ).join('');
    return html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>My account · AdMob Giants</title><link rel="stylesheet" href="/style.css"><main class="member"><a class="brand" href="/index.html">◈ AdMob Giants</a><h1>My account</h1><p>Welcome, ${escapeHtml(user.name || user.phone)}.</p><p class="muted">${escapeHtml(user.email || '')} · ${escapeHtml(user.phone)}</p><section class="panel"><h2>Your access</h2><p>Master Course: <strong>${user.master ? 'Active' : 'Not active'}</strong></p><p>App Launch: <strong>${user.launch ? 'Active' : 'Not active'}</strong></p><a class="button" href="/payment.html">Choose a package</a></section><section class="panel"><h2>Recent payments</h2>${ordersHtml ? `<ul>${ordersHtml}</ul>` : '<p>No payments yet.</p>'}</section><p><a href="/starter.html">Free lessons</a> · <a href="/index.html">Home</a> · <a href="https://wa.me/256741169506?text=Hello%20AdMob%20Giants%2C%20I%20need%20account%20support." target="_blank" rel="noopener">WhatsApp support</a></p><button id="logout">Sign out</button></main><script>document.getElementById('logout').onclick=async()=>{await fetch('/api/logout',{method:'POST'});location.href='/login.html'}</script></html>`);
  }

  return next();
}
