/** Lecture minimale d'une archive zip (répertoire central, entrées « stockées » ou « deflate »), sans dépendance. */
import { inflateRawSync } from 'node:zlib';

export interface EntreeZip {
  nom: string;
  taille: number;
  extraire(): Buffer;
}

export function lireZip(b: Buffer): EntreeZip[] {
  // Fin du répertoire central : signature 0x06054b50, cherchée depuis la fin (commentaire de 65 535 octets au plus).
  let fin = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i--) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error('Archive zip illisible (fin du répertoire central absente)');
  let n = b.readUInt16LE(fin + 10);
  let taille = b.readUInt32LE(fin + 12);
  let o = b.readUInt32LE(fin + 16);
  // Zip64 : les champs valent 0xFFFF / 0xFFFFFFFF, les vraies valeurs sont dans l'enregistrement zip64.
  if (o === 0xffffffff || n === 0xffff) {
    const loc = fin - 20;
    if (loc >= 0 && b.readUInt32LE(loc) === 0x07064b50) {
      const z = Number(b.readBigUInt64LE(loc + 8));
      n = Number(b.readBigUInt64LE(z + 32));
      taille = Number(b.readBigUInt64LE(z + 40));
      o = Number(b.readBigUInt64LE(z + 48));
    }
  }
  void taille;
  const entrees: EntreeZip[] = [];
  for (let k = 0; k < n; k++) {
    if (b.readUInt32LE(o) !== 0x02014b50) throw new Error('Archive zip illisible (répertoire central)');
    const methode = b.readUInt16LE(o + 10);
    let compresse = b.readUInt32LE(o + 20);
    let brut = b.readUInt32LE(o + 24);
    const lNom = b.readUInt16LE(o + 28);
    const lExtra = b.readUInt16LE(o + 30);
    const lCom = b.readUInt16LE(o + 32);
    let local = b.readUInt32LE(o + 42);
    const nom = b.toString('utf8', o + 46, o + 46 + lNom);
    // Champ supplémentaire zip64 (id 0x0001) : tailles et décalage sur 64 bits, dans cet ordre, pour les champs saturés.
    let e = o + 46 + lNom;
    const finExtra = e + lExtra;
    while (e + 4 <= finExtra) {
      const id = b.readUInt16LE(e);
      const l = b.readUInt16LE(e + 2);
      if (id === 0x0001) {
        let p = e + 4;
        if (brut === 0xffffffff) (brut = Number(b.readBigUInt64LE(p))), (p += 8);
        if (compresse === 0xffffffff) (compresse = Number(b.readBigUInt64LE(p))), (p += 8);
        if (local === 0xffffffff) local = Number(b.readBigUInt64LE(p));
      }
      e += 4 + l;
    }
    const [c, debutLocal] = [compresse, local];
    entrees.push({
      nom,
      taille: brut,
      extraire() {
        if (b.readUInt32LE(debutLocal) !== 0x04034b50) throw new Error(`Archive zip illisible (${nom})`);
        const donnees = debutLocal + 30 + b.readUInt16LE(debutLocal + 26) + b.readUInt16LE(debutLocal + 28);
        const morceau = b.subarray(donnees, donnees + c);
        if (methode === 0) return Buffer.from(morceau);
        if (methode === 8) return inflateRawSync(morceau);
        throw new Error(`Archive zip : méthode de compression ${methode} non lue (${nom})`);
      },
    });
    o += 46 + lNom + lExtra + lCom;
  }
  return entrees;
}
