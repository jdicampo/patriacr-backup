import { getArticleById } from "../server/newsroomDb";
const a = (await getArticleById(11970001))!;
const text = `${a.title}\n${a.description}\n${a.body}`;
const phrases = text.match(/\b(?:[A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:\s+(?:de|del|la|las|los|y))?\s+){1,3}[A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+\b/g) ?? [];
const acr = text.match(/\b[A-ZÁÉÍÓÚÜÑ]{2,}(?:\s+[A-ZÁÉÍÓÚÜÑ]{2,})*\b/g) ?? [];
console.log("frases:", phrases.length, "acronimos:", acr.length);
console.log([...new Set(phrases)].slice(0, 25));
console.log([...new Set(acr)].slice(0, 25));
process.exit(0);
