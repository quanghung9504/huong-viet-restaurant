async function main() {
  const res = await fetch('http://localhost:5000/api/v1/tables');
  const json = await res.json();
  console.log('HTTP Status:', res.status);
  console.log('Success:', json.success);
  console.log('Table count:', json.data?.length);
  json.data?.forEach((t: any) => {
    console.log(`- ${t.code} (${t.area?.name}): capacity=${t.capacity}, status=${t.status}`);
  });
}
main();
