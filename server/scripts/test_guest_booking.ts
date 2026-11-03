async function main() {
  try {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const res = await fetch('http://localhost:5000/api/v1/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branchId: 'branch-001',
        guestName: 'Nguyen Van Khach',
        guestPhone: '0912345678',
        guestEmail: 'khach.vanglai@example.com',
        guestCount: 2,
        reservationTime: `${tomorrow}T19:00:00.000Z`,
        durationMinutes: 90,
        specialRequests: 'Ban view dep gan san vuon'
      })
    });
    const body = await res.json().catch(() => ({}));
    console.log('HTTP Status:', res.status);
    console.log('Reservation Code:', body?.data?.reservationCode || body?.reservationCode);
  } catch (err) {
    console.error('Fetch error:', err);
  }
}
main();
