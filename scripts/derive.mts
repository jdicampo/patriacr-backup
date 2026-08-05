import "dotenv/config";
const TK = process.env.META_PAGE_TOKEN!;
const PAGE = process.env.META_PAGE_ID!;
const V = "v21.0";
const r = await fetch(`https://graph.facebook.com/${V}/me/accounts?fields=id,name,access_token,tasks,instagram_business_account{id,username}&access_token=${TK}`);
const body = await r.json() as any;
if (body.error) { console.log("ERROR:", JSON.stringify(body.error)); process.exit(1); }
for (const p of body.data ?? []) {
  console.log("Pagina:", p.id, p.name);
  console.log("  tasks:", JSON.stringify(p.tasks));
  console.log("  ig:", JSON.stringify(p.instagram_business_account ?? null));
  if (p.id === PAGE) {
    const pt = p.access_token;
    const dbg = await (await fetch(`https://graph.facebook.com/${V}/debug_token?input_token=${pt}&access_token=${TK}`)).json() as any;
    console.log("  token type:", dbg.data?.type, "expires_at:", dbg.data?.expires_at);
    const fs = await import("node:fs");
    fs.writeFileSync("/home/ubuntu/.page_token_final", pt);
    console.log("  GUARDADO len:", pt.length);
  }
}
