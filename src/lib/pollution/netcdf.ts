/**
 * Lecture minimale du format NetCDF « classique » (CDF-1 et CDF-2, 64 bits pour les décalages), celui des fichiers CAMS Europe.
 * Spécification : https://docs.unidata.ucar.edu/netcdf-c/current/file_format_specifications.html
 * Seules les variables float (type 5) et double (type 6) sont lues ; les attributs sont décodés pour les noms et la valeur manquante.
 */

export interface VariableNc {
  nom: string;
  dimensions: string[];
  attributs: Record<string, string | number[]>;
  type: number;
  /** Octets d'une valeur de la variable (un enregistrement pour une variable d'enregistrement). */
  vsize: number;
  debut: number;
  enregistrement: boolean;
}

export interface FichierNc {
  dimensions: { nom: string; taille: number }[];
  variables: Map<string, VariableNc>;
  nEnregistrements: number;
  /** Taille d'un enregistrement : somme des vsize des variables d'enregistrement. */
  tailleEnregistrement: number;
  /** Valeurs d'une variable (un enregistrement donné pour une variable d'enregistrement). */
  lire(nom: string, enregistrement?: number): Float32Array;
}

const TAILLE_TYPE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 4, 6: 8 };
const bourrage = (n: number) => (4 - (n % 4)) % 4;

export function lireNetcdf(b: Buffer): FichierNc {
  if (b.toString('latin1', 0, 3) !== 'CDF' || (b[3] !== 1 && b[3] !== 2)) throw new Error('Fichier NetCDF classique attendu (CDF-1 ou CDF-2)');
  const decalage64 = b[3] === 2;
  let o = 4;
  const u32 = () => {
    const v = b.readUInt32BE(o);
    o += 4;
    return v;
  };
  const nom = () => {
    const n = u32();
    const s = b.toString('utf8', o, o + n);
    o += n + bourrage(n);
    return s;
  };
  const valeurs = (type: number, n: number): string | number[] => {
    const lu: number[] = [];
    for (let i = 0; i < n; i++) {
      if (type === 1 || type === 2) lu.push(b[o + i]);
      else if (type === 3) lu.push(b.readInt16BE(o + 2 * i));
      else if (type === 4) lu.push(b.readInt32BE(o + 4 * i));
      else if (type === 5) lu.push(b.readFloatBE(o + 4 * i));
      else if (type === 6) lu.push(b.readDoubleBE(o + 8 * i));
    }
    const l = n * (TAILLE_TYPE[type] ?? 1);
    o += l + bourrage(l);
    return type === 2 ? String.fromCharCode(...lu).replace(/\0+$/, '') : lu;
  };
  const attributs = () => {
    u32(); // étiquette (0 ou NC_ATTRIBUTE)
    const n = u32();
    const a: Record<string, string | number[]> = {};
    for (let i = 0; i < n; i++) {
      const k = nom();
      const type = u32();
      a[k] = valeurs(type, u32());
    }
    return a;
  };

  const nEnregistrements = u32();
  u32();
  const nd = u32();
  const dimensions: { nom: string; taille: number }[] = [];
  for (let i = 0; i < nd; i++) dimensions.push({ nom: nom(), taille: u32() });
  attributs();
  u32();
  const nv = u32();
  const variables = new Map<string, VariableNc>();
  for (let i = 0; i < nv; i++) {
    const n = nom();
    const ids = Array.from({ length: u32() }, () => u32());
    const a = attributs();
    const type = u32();
    const vsize = u32();
    const debut = decalage64 ? Number(b.readBigUInt64BE(o)) : b.readUInt32BE(o);
    o += decalage64 ? 8 : 4;
    // Dimension de taille 0 = dimension illimitée (enregistrements).
    const enregistrement = ids.length > 0 && dimensions[ids[0]].taille === 0;
    variables.set(n, { nom: n, dimensions: ids.map((x) => dimensions[x].nom), attributs: a, type, vsize, debut, enregistrement });
  }
  const enregistrees = [...variables.values()].filter((v) => v.enregistrement);
  // Cas particulier de la spécification : une seule variable d'enregistrement n'est pas complétée à 4 octets.
  const tailleEnregistrement = enregistrees.length === 1 ? enregistrees[0].vsize : enregistrees.reduce((s, v) => s + v.vsize, 0);

  return {
    dimensions,
    variables,
    nEnregistrements,
    tailleEnregistrement,
    lire(n: string, enregistrement = 0) {
      const v = variables.get(n);
      if (!v) throw new Error(`Variable ${n} absente du fichier NetCDF`);
      if (v.type !== 5 && v.type !== 6) throw new Error(`Variable ${n} : type ${v.type} non lu`);
      const taille = v.type === 6 ? 8 : 4;
      // vsize est arrondi à 4 octets : le nombre de valeurs vient des dimensions.
      const nValeurs = v.dimensions.reduce((p, d) => {
        const t = dimensions.find((x) => x.nom === d)!.taille;
        return t === 0 ? p : p * t;
      }, 1);
      const depart = v.debut + (v.enregistrement ? enregistrement * tailleEnregistrement : 0);
      const sortie = new Float32Array(nValeurs);
      for (let i = 0; i < nValeurs; i++) sortie[i] = taille === 8 ? b.readDoubleBE(depart + 8 * i) : b.readFloatBE(depart + 4 * i);
      return sortie;
    },
  };
}
