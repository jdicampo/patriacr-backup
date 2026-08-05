import "dotenv/config";
const PAGE = process.env.META_PAGE_ID!;
const TK = process.env.META_PAGE_TOKEN!;
const V = "v21.0";

const j = async (u: string) => {
  const r = await fetch(u);
  return { status: r.status, body: await r.text() };
};

console.log("=== debug_token ===");
const d = await j(`https://graph.facebook.com/${V}/debug_token?input_token=${TK}&access_token=${TK}`);
console.log(d.body.slice(0, 900));

console.log("\n=== /me?fields=id,name ===");
console.log((await j(`https://graph.facebook.com/${V}/me?fields=id,name&access_token=${TK}`)).body.slice(0,300));

console.log("\n=== tareas de la Pagina ===");
console.log((await j(`https://graph.facebook.com/${V}/${PAGE}?fields=name,tasks,access_token&access_token=${TK}`)).body.slice(0,600));
