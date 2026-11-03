async function main() {
  try {
    const res = await fetch('http://localhost:5000/api/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [] })
    });
    const body = await res.json().catch(() => ({}));
    console.log('HTTP Status:', res.status);
    console.log('Body:', body);
  } catch (err) {
    console.error('Fetch error:', err);
  }
}
main();
