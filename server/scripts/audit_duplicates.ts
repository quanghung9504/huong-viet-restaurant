import { prisma } from '../src/lib/prisma.js';

async function audit() {
  console.log('=== KHẢO SÁT DỮ LIỆU POSTGRESQL ===\n');

  // 1. Menu Categories
  const categories = await prisma.menuCategory.findMany();
  console.log(`1. Danh mục món ăn (${categories.length} bản ghi):`);
  const catNames = new Map<string, any[]>();
  for (const c of categories) {
    const list = catNames.get(c.name.trim().toLowerCase()) || [];
    list.push(c);
    catNames.set(c.name.trim().toLowerCase(), list);
  }
  for (const [name, list] of catNames.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG LẶP] Danh mục "${name}":`, list.map(l => ({ id: l.id, slug: l.slug })));
    }
  }

  // 2. Menu Items
  const items = await prisma.menuItem.findMany({ include: { category: true } });
  console.log(`\n2. Món ăn (${items.length} bản ghi):`);
  const itemCodes = new Map<string, any[]>();
  const itemNames = new Map<string, any[]>();
  for (const i of items) {
    const codeList = itemCodes.get(i.code.trim().toUpperCase()) || [];
    codeList.push(i);
    itemCodes.set(i.code.trim().toUpperCase(), codeList);

    const nameList = itemNames.get(i.name.trim().toLowerCase()) || [];
    nameList.push(i);
    itemNames.set(i.name.trim().toLowerCase(), nameList);
  }
  for (const [code, list] of itemCodes.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG MÃ] Món mã "${code}":`, list.map(l => ({ id: l.id, name: l.name })));
    }
  }
  for (const [name, list] of itemNames.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG TÊN] Món tên "${name}":`, list.map(l => ({ id: l.id, code: l.code, category: l.category?.name })));
    }
  }

  // 3. Users
  const users = await prisma.user.findMany();
  console.log(`\n3. Người dùng (${users.length} bản ghi):`);
  const userEmails = new Map<string, any[]>();
  const userPhones = new Map<string, any[]>();
  for (const u of users) {
    const emailList = userEmails.get(u.email.trim().toLowerCase()) || [];
    emailList.push(u);
    userEmails.set(u.email.trim().toLowerCase(), emailList);

    if (u.phone) {
      const phoneList = userPhones.get(u.phone.trim()) || [];
      phoneList.push(u);
      userPhones.set(u.phone.trim(), phoneList);
    }
  }
  for (const [email, list] of userEmails.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG EMAIL] "${email}":`, list.map(l => ({ id: l.id, role: l.role })));
    }
  }
  for (const [phone, list] of userPhones.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG PHONE] "${phone}":`, list.map(l => ({ id: l.id, email: l.email })));
    }
  }

  // 4. Tables
  const tables = await prisma.restaurantTable.findMany({ include: { area: true } });
  console.log(`\n4. Bàn ăn (${tables.length} bản ghi):`);
  const tableCodes = new Map<string, any[]>();
  for (const t of tables) {
    const key = `${t.branchId}_${t.code.trim().toUpperCase()}`;
    const list = tableCodes.get(key) || [];
    list.push(t);
    tableCodes.set(key, list);
  }
  for (const [key, list] of tableCodes.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG MÃ BÀN] "${key}":`, list.map(l => ({ id: l.id, area: l.area?.name })));
    }
  }

  // 5. Reservations
  const reservations = await prisma.reservation.findMany();
  console.log(`\n5. Đặt bàn (${reservations.length} bản ghi):`);
  const resCodes = new Map<string, any[]>();
  for (const r of reservations) {
    const list = resCodes.get(r.reservationCode.trim().toUpperCase()) || [];
    list.push(r);
    resCodes.set(r.reservationCode.trim().toUpperCase(), list);
  }
  for (const [code, list] of resCodes.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG MÃ ĐẶT BÀN] "${code}":`, list.map(l => ({ id: l.id, guestName: l.guestName })));
    }
  }

  // 6. Ingredients
  const ingredients = await prisma.ingredient.findMany();
  console.log(`\n6. Nguyên liệu kho (${ingredients.length} bản ghi):`);
  const ingCodes = new Map<string, any[]>();
  const ingNames = new Map<string, any[]>();
  for (const ing of ingredients) {
    const codeList = ingCodes.get(ing.code.trim().toUpperCase()) || [];
    codeList.push(ing);
    ingCodes.set(ing.code.trim().toUpperCase(), codeList);

    const nameList = ingNames.get(ing.name.trim().toLowerCase()) || [];
    nameList.push(ing);
    ingNames.set(ing.name.trim().toLowerCase(), nameList);
  }
  for (const [code, list] of ingCodes.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG MÃ NGUYÊN LIỆU] "${code}":`, list.map(l => ({ id: l.id, name: l.name })));
    }
  }
  for (const [name, list] of ingNames.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG TÊN NGUYÊN LIỆU] "${name}":`, list.map(l => ({ id: l.id, code: l.code })));
    }
  }

  // 7. Orders & Invoices
  const orders = await prisma.order.findMany();
  console.log(`\n7. Đơn hàng (${orders.length} bản ghi) & Hóa đơn:`);
  const orderNums = new Map<string, any[]>();
  for (const o of orders) {
    const list = orderNums.get(o.orderNumber.trim().toUpperCase()) || [];
    list.push(o);
    orderNums.set(o.orderNumber.trim().toUpperCase(), list);
  }
  for (const [num, list] of orderNums.entries()) {
    if (list.length > 1) {
      console.log(`   [TRÙNG MÃ ĐƠN HÀNG] "${num}":`, list.map(l => ({ id: l.id, sessionId: l.sessionId })));
    }
  }

  // 8. Test Fixtures (e.g. ITEM-*, TEST-*)
  const fixtureItems = items.filter(i => i.code.startsWith('ITEM-') || i.name.includes('[TEST]'));
  console.log(`\n8. Dữ liệu thử nghiệm / synthetic fixtures:`);
  console.log(`   - Món fixture (bắt đầu bằng ITEM- hoặc [TEST]): ${fixtureItems.length} món`);
  if (fixtureItems.length > 0) {
    console.log('     Danh sách:', fixtureItems.map(f => ({ id: f.id, code: f.code, name: f.name })));
  }

  console.log('\n=== HOÀN TẤT KHẢO SÁT ===');
}

audit().catch(console.error).finally(() => process.exit(0));
