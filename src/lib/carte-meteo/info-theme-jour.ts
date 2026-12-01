const JOUR = 86400000;
/** Pâques grégorien (algorithme de Meeus). */
function paques(y: number): number {
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
  const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  return Date.UTC(y,Math.floor((h+l-7*m+114)/31)-1,(h+l-7*m+114)%31+1);
}
function dimanche(y:number, mois:number, rang:number):number {
  const d=Date.UTC(y,mois-1,1);
  return d+((7-new Date(d).getUTCDay())%7+(rang-1)*7)*JOUR;
}
const FIXES: Record<string,string> = {
  '01-01':'Jour de l’an','02-02':'Chandeleur','02-14':'Saint-Valentin',
  '03-08':'Journée internationale des droits des femmes','03-17':'Saint-Patrick',
  '04-01':'Poisson d’avril','04-22':'Jour de la Terre','05-01':'Fête du Travail et du muguet',
  '05-08':'Commémoration du 8 Mai 1945','06-21':'Fête de la musique','07-14':'Fête nationale',
  '10-31':'Halloween','11-01':'Toussaint','11-11':'Armistice du 11 Novembre',
  '12-06':'Saint-Nicolas','12-24':'Réveillon de Noël','12-25':'Noël','12-31':'Réveillon du Nouvel An',
};
/** Information du calendrier français, sans sélection automatique du thème.
 * Saisons météorologiques : education.meteofrance.fr/meteo-a-z/lhiver.
 * Fête des mères : article D215-2 du Code de l’action sociale et des familles.
 */
export function infoThemeDuJour(iso:string):string {
  const [y,mois,jour]=iso.split('-').map(Number);
  const instant=Date.UTC(y,mois-1,jour), date=new Date(instant);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)||!Number.isFinite(instant)||date.toISOString().slice(0,10)!==iso) return '';
  const p=paques(y), finMai=Date.UTC(y,4,31);
  let meres=finMai-new Date(finMai).getUTCDay()*JOUR;
  if (meres===p+49*JOUR) meres=dimanche(y,6,1);
  const mobiles:[number,string][] = [
    [dimanche(y,3,1),'Fête des grands-mères'],[meres,'Fête des mères'],[dimanche(y,6,3),'Fête des pères'],
    [p-47*JOUR,'Mardi gras'],[p,'Pâques'],[p+JOUR,'Lundi de Pâques'],[p+39*JOUR,'Ascension'],
    [p+49*JOUR,'Pentecôte'],[p+50*JOUR,'Lundi de Pentecôte'],
  ];
  const evenements=[FIXES[iso.slice(5)],...mobiles.filter(([t])=>t===instant).map(([,nom])=>nom)].filter(Boolean);
  const saison=mois===12||mois<3?'hiver':mois<6?'printemps':mois<9?'été':'automne';
  const info=evenements.length?evenements.join(' · '):jour===1&&[3,6,9,12].includes(mois)?'Début '+(saison==='printemps'?'du printemps':'de l’'+saison)+' météorologique':'Saison : '+saison+' météorologique';
  return date.toLocaleDateString('fr-FR',{day:'numeric',month:'long',timeZone:'UTC'})+' — '+info;
}
