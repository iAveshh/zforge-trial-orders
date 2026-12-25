// Makes one account for each role and prints a signed-in session of each. Called by start-review.sh.
const base = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
const password = process.env.ADMIN_PASSWORD;

async function call(path, body, cookie = '') {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`POST ${path} answered ${response.status}: ${await response.text()}`);
  return response;
}

async function signIn(email) {
  const response = await call('/api/sign-in', { email, password });
  return response.headers.getSetCookie()[0].split(';')[0];
}

async function started() {
  for (let i = 0; i < 300; i += 1) {
    const response = await fetch(`${base}/sign-in`).catch(() => undefined);
    if (response?.ok) return;
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error('the application did not start');
}

await started();
const admin = await signIn(process.env.ADMIN_EMAIL);
const address = { addressLine1: '1 Quay Street', city: 'Portmouth', postcode: 'PM1 2AB', country: 'United Kingdom' };
const customer = await (
  await call('/api/customers', { name: 'Review customer', email: 'review-customer@example.com', ...address }, admin)
).json();
await call('/api/accounts', { email: 'review-staff@example.com', password, role: 'staff' }, admin);
await call('/api/accounts', { email: 'review-customer@example.com', password, role: 'customer', customerId: customer.id }, admin);

console.log(`Try-out accounts, all with the password ${password}. Send the cookie as a header, for example --header "Cookie: ${admin}"`);
console.log(`- admin review-admin@example.com: Cookie: ${admin}`);
console.log(`- staff review-staff@example.com: Cookie: ${await signIn('review-staff@example.com')}`);
console.log(`- customer review-customer@example.com (customer ${customer.id}): Cookie: ${await signIn('review-customer@example.com')}`);
