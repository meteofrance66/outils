/** Département d'un titre : « sur les Pyrénées-Orientales » → « dans les Pyrénées-Orientales », « sur la Gironde » → « en Gironde », « sur Paris » → « à Paris ». */
export const dansLieu = (lieu: string) => lieu.replace(/^sur la (?=[A-ZÉ])/, 'en ').replace(/^sur (?=les? [A-ZÉ]|l[’'])/, 'dans ').replace(/^sur (?=[A-ZÉ])/, 'à ');
/** « A, B et C ». */
export const listeEnClair = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : (l[0] ?? ''));
