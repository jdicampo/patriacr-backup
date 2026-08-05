import "dotenv/config";
const TK = process.env.META_PAGE_TOKEN!;
const V = "v21.0";
const id = process.argv[2];
const p = await (await fetch(`https://graph.facebook.com/${V}/${id}?fields=id,message,permalink_url,created_time,full_picture,comments{message,from,created_time}&access_token=${TK}`)).json() as any;
console.log(JSON.stringify(p, null, 2));
