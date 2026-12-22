import { ZONES_MASSIFS, ZONES_MENU, type GrandeZone } from '@/lib/carte-meteo/grandes-zones';
import { ANCIENNES_REGIONS, REGIONS_FR } from '@/lib/carte-meteo/regions-fr';

/**
 * Régions de France d'un menu de zone, présentées de la même façon partout : « Grandes zones » (avec le pourtour méditerranéen et la
 * Corse), « Massifs » (Alpes, Pyrénées, Cévennes, Massif central), « Régions » (les 13 actuelles) et « Anciennes régions (avant 2016) ».
 * - `grandesZones` : `'gz'` si la page comprend les zones « gz:<id> » (moitiés, quarts, pourtour méditerranéen) ; `'reg'` si elle
 *   ne connaît que les régions, auquel cas seul le pourtour méditerranéen est ajouté, comme une région ; `false` : aucune.
 * - `zones` : grandes zones proposées en mode `'gz'` (par défaut les moitiés, les quarts et le pourtour méditerranéen).
 * - `prefixe` : début de la valeur d'une région (« reg: » ou rien).
 */
export default function OptionsZonesFrance({ grandesZones = 'gz', prefixe = '', zones = ZONES_MENU }: { grandesZones?: 'gz' | 'reg' | false; prefixe?: '' | 'reg:'; zones?: GrandeZone[] }) {
  return (
    <>
      {grandesZones === 'gz' && (
        <optgroup label="Grandes zones">
          {zones.map((z) => (
            <option key={z.id} value={`gz:${z.id}`}>
              {z.nom}
            </option>
          ))}
        </optgroup>
      )}
      {grandesZones === 'reg' && (
        <optgroup label="Grandes zones">
          {zones.map((z) => (
            <option key={z.id} value={`${prefixe}${z.nom}`}>
              {z.nom}
            </option>
          ))}
        </optgroup>
      )}
      {grandesZones && (
        <optgroup label="Massifs">
          {ZONES_MASSIFS.map((z) => (
            <option key={z.id} value={grandesZones === 'gz' ? `gz:${z.id}` : `${prefixe}${z.nom}`}>
              {z.nom}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Régions">
        {REGIONS_FR.map((r) => (
          <option key={r} value={`${prefixe}${r}`}>
            {r}
          </option>
        ))}
      </optgroup>
      <optgroup label="Anciennes régions (avant 2016)">
        {ANCIENNES_REGIONS.map((r) => (
          <option key={r} value={`${prefixe}${r}`}>
            {r}
          </option>
        ))}
      </optgroup>
    </>
  );
}
