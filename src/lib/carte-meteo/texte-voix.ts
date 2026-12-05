/**
 * Texte envoyé à la voix de synthèse : les températures sont dites en « degrés », jamais en « degrés Celsius »
 * (Azure lit « 14 °C » « quatorze degrés Celsius »).
 */
export function texteVoix(texte: string): string {
  return (
    texte
      // 14 °C, 14°C, -3 ° C, 2,5ºC, 14° → « 14 degrés » (« 1 degré » au singulier).
      .replace(/(-?\d+(?:[.,]\d+)?)\s*[°º](?:\s*C\b)?/g, (_, n: string) => `${n} ${Math.abs(Number(n.replace(',', '.'))) < 2 && !/[.,]/.test(n) ? 'degré' : 'degrés'}`)
      // °C ou ° seuls (sans nombre devant).
      .replace(/[°º]\s*C\b/g, 'degrés')
      .replace(/[°º]/g, ' degrés')
      // « Celsius » écrit en toutes lettres.
      .replace(/\s*\bcelsius\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
}
