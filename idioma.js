// En qué idioma está lo que se ha leído: español o portugués. El lector solo escribe las letras del idioma
// con que lee (el español no conoce «ç» ni «ã»: DILATAÇÃO sale DILATAGÁO), así que se mira también por ahí.

const PALABRAS = {
  por: "das não nao náo uma com aos são sao pela pelo pelos pelas ou sem até nível após seção folha folhas",
  spa: "del los las con una sin hasta por según segun hoja hojas nivel y el en",
};
const FINALES = {
  por: /(?:[çcg][aáã]a?o|[cçg][oóõ]es|agem|dade)$|[ãõç]|.[ln]h[aeo]/, // -ção (y como lo ve el español), -dade, detalhe, linha
  spa: /ci[oó]n(?:es)?$|dad(?:es)?$|ñ|^ll|[aeiou]ll[aeo]|ue(?:rt|nt|bl|st|lt)/, // -ción, -dad, señal, muro de ladrillo, puerta
};
const SON = Object.fromEntries(Object.entries(PALABRAS).map(([k, v]) => [k, new Set(v.split(" "))]));

/** Cuenta señales distintas de cada idioma en `textos`: { por, spa }. */
export function senales(textos) {
  const V = { por: new Set(), spa: new Set() };
  for (const t of textos) for (const [p] of t.toLowerCase().matchAll(/\p{L}+/gu)) for (const k of ["por", "spa"]) if (SON[k].has(p) || (p.length > 3 && FINALES[k].test(p))) V[k].add(p);
  return { por: V.por.size, spa: V.spa.size, V };
}
/** El idioma, si se ve claro; si no, null. */
export function idiomaDe(textos) {
  const { por, spa } = senales(textos);
  return por >= 3 && por > 1.5 * spa ? "por" : spa >= 3 && spa > 1.5 * por ? "spa" : null;
}
