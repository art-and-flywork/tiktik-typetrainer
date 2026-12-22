import { EXTRA_WORDS, WORDS } from "./words";

export type LanguageId = "en" | "nl" | "fr" | "es" | "de";

export interface Language {
  id: LanguageId;
  name: string; // in its own language
  icon: string; // inner SVG markup for a 24×24 line icon (feather style)
  words: readonly string[];
}

/*
 * Common words per language. Only plain a–z words are used (see `plain` below), so
 * every word can be typed on any keyboard layout without dead keys.
 */

const NL = `
de het een en van ik te dat die in je is niet op hij zijn er met maar om ze we wat als bij nog
dan ook al aan voor zo uit kan was wel naar of hoe hier daar zijn heb heeft hebben moet moeten
wil willen gaan gaat ging komt komen kom doen doet deed zien zag weet weten zeggen zegt zei
maken maakt maakte kijken kijk vinden vind denk denken laten laat staan staat zitten zit liggen
werken werk spelen lopen loopt fiets fietsen huis tuin straat stad dorp land water lucht zon maan
regen wind boom bloem gras dag nacht morgen avond week jaar tijd uur keer man vrouw kind kinderen
vader moeder broer zus vriend vriendin hond kat paard koe vis vogel brood kaas melk koffie thee
appel boter suiker zout soep eten drinken slapen lezen schrijven boek woord zin taal brief
tafel stoel bed deur raam muur dak trap kamer keuken school klas les werkt geld markt winkel
groot klein lang kort hoog laag oud nieuw jong goed slecht mooi lelijk warm koud snel langzaam
blij moe ziek sterk zwak licht donker zwart wit rood blauw groen geel bruin grijs vol leeg
een twee drie vier vijf zes zeven acht negen tien honderd veel weinig alle iets niets niemand
iedereen altijd nooit soms vaak vandaag gisteren straks samen alleen bijna zeker misschien
omdat want toen terwijl totdat zodat welke wie waar waarom wanneer zonder tegen tussen onder
boven achter naast door over langs binnen buiten thuis weg terug verder vooral echt heel
gezellig fijn lekker graag dank zeker kijkje jas schoen trui broek pet sjaal fiets trein bus
auto boot vliegtuig zee strand duin dijk kanaal molen polder klompen tulp haring stroopwafel
vrijdag zaterdag zondag maandag dinsdag woensdag donderdag januari maart juni juli augustus
`;

const FR = `
le la les un une des de du et est en que qui ne pas pour dans sur avec ce il elle on nous vous
ils elles son sa ses mon ma mes ton ta tes leur leurs au aux par plus mais ou donc car si comme
tout tous toute bien aussi encore toujours jamais souvent parfois ici maintenant demain hier
avoir faire dire aller voir savoir pouvoir vouloir venir prendre donner parler aimer manger boire
dormir lire jouer chanter danser marcher courir trouver penser croire mettre partir sortir
rester passer porter tenir ouvrir fermer chercher regarder appeler travailler habiter
maison jardin rue ville village pays mer plage montagne foret arbre fleur soleil lune pluie vent
jour nuit matin soir semaine mois an temps heure fois homme femme enfant pere mere frere soeur
ami amie chien chat cheval vache poisson oiseau pain fromage lait vin eau sucre sel soupe pomme
beurre table chaise lit porte fenetre mur toit chambre cuisine salle livre mot phrase langue
lettre argent marche magasin voiture train bateau avion velo route chemin pont gare port
grand petit long court haut bas vieux nouveau jeune bon mauvais beau joli chaud froid vite lent
content fatigue malade fort faible clair noir blanc rouge bleu vert jaune gris plein vide
deux trois quatre cinq six sept huit neuf dix cent mille beaucoup peu rien personne chaque
quand pourquoi comment combien quel quelle avant apres pendant sans contre entre sous dessus
derriere devant pres loin dedans dehors ensemble seul presque vraiment peut assez trop tres
merci bonjour salut voila alors puis enfin chose monde vie coeur main tete oeil bouche nez
lundi mardi mercredi jeudi vendredi samedi dimanche juin juillet mars avril octobre baguette
croissant bistro terrasse cafe musique chanson jazz quiz zero zoo
`;

const ES = `
el la los las un una unos unas de del y en que es por con para no se su sus lo al como mas pero
o si ya muy tambien todo todos toda hay este esta estos estas ese esa eso aqui alli ahora hoy
manana ayer siempre nunca bien mal mucho poco nada algo alguien nadie cada otro otra mismo
ser estar tener hacer decir ir ver dar saber querer llegar pasar deber poner parecer quedar
creer hablar llevar dejar seguir encontrar llamar venir pensar salir volver tomar conocer vivir
sentir tratar mirar contar empezar esperar buscar entrar trabajar escribir perder comer beber
dormir leer jugar cantar bailar andar correr abrir cerrar comprar vender ayudar
casa jardin calle ciudad pueblo pais mar playa monte campo arbol flor sol luna lluvia viento
dia noche tarde semana mes tiempo hora vez hombre mujer nino nina padre madre hermano hermana
amigo amiga perro gato caballo vaca pez pajaro pan queso leche vino agua azucar sal sopa
manzana mesa silla cama puerta ventana pared techo cuarto cocina libro palabra frase lengua
carta dinero mercado tienda coche tren barco avion bici camino puente plaza fiesta musica
grande pequeno largo corto alto bajo viejo nuevo joven bueno malo bonito caliente frio rapido
lento feliz cansado enfermo fuerte debil claro oscuro negro blanco rojo azul verde amarillo
uno dos tres cuatro cinco seis siete ocho nueve diez cien mil cuando donde porque quien cual
antes despues durante sin contra entre bajo sobre detras delante cerca lejos dentro fuera
juntos solo casi verdad bastante demasiado gracias hola adios vale bueno entonces luego
cosa mundo vida corazon mano cabeza ojo boca lunes martes jueves viernes sabado domingo
guitarra flamenco abanico paella tapas siesta sangria toro sombrero zapato jamon queso
`;

const DE = `
der die das und ist in zu den von mit sich des auf nicht ein eine als auch es an er hat aus bei
sie nach wird um noch wie einem uber einen so zum war haben nur oder aber vor zur bis mehr durch
man sein wurde wenn kann dass wir ich du ihr was wer wo wann warum wie hier dort jetzt heute
morgen gestern immer nie oft manchmal schon sehr viel wenig alles nichts etwas jemand niemand
machen sagen gehen kommen sehen wissen geben stehen finden bleiben liegen nehmen bringen denken
heissen lassen halten spielen arbeiten wohnen leben lesen schreiben essen trinken schlafen
laufen fahren kaufen helfen fragen antworten lernen kennen suchen zeigen rufen singen tanzen
haus garten strasse stadt dorf land wasser luft sonne mond regen wind baum blume gras tag
nacht abend woche jahr zeit stunde mal mann frau kind kinder vater mutter bruder schwester
freund freundin hund katze pferd kuh fisch vogel brot milch kaffee tee apfel butter zucker salz
suppe tisch stuhl bett tur fenster wand dach zimmer buch wort satz sprache brief geld markt
laden auto zug schiff flugzeug fahrrad weg brucke bahnhof hafen berg wald see meer strand
gross klein lang kurz hoch tief alt neu jung gut schlecht schon warm kalt schnell langsam
froh mude krank stark schwach hell dunkel schwarz weiss rot blau grun gelb braun grau voll leer
eins zwei drei vier funf sechs sieben acht neun zehn hundert tausend jeder jede welche
ohne gegen zwischen unter neben hinter vorne nah fern drinnen draussen zusammen allein fast
wirklich ziemlich danke bitte hallo tschuss also dann endlich ding welt leben herz hand kopf
auge mund montag dienstag mittwoch donnerstag freitag samstag sonntag bier brezel wurst
krug fest jazz quatsch zwar ziel zug zoo
`;

// Words whose real spelling has accents or umlauts; left out rather than misspelled.
const ACCENTED = new Set(
  `pere mere frere fenetre derriere apres tres cafe foret fatigue voila
   manana nino nina pequeno tambien arbol jardin pais dia despues adios azucar avion corazon
   sabado jamon musica rapido debil alli aqui
   uber tur brucke grun funf mude tschuss`.split(/\s+/),
);

const plain = (list: string): string[] =>
  [...new Set(list.split(/\s+/).filter((w) => /^[a-z]+$/.test(w) && !ACCENTED.has(w)))];

/* Line icons, drawn on a 24×24 grid in the style of Feather icons. */
const ICONS: Record<LanguageId, string> = {
  // A cup of tea with a string and tag
  en: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M10 9V5"/><rect x="8.5" y="2.5" width="3" height="3" rx="0.5"/><path d="M3 22h14"/>',
  // A wedge of cheese: front face with holes and a bite, curved top face (mirrored so it points left)
  nl: '<path d="M3 12H21V20H14.2A1.7 1.7 0 0 0 10.8 20H3Z"/><path d="M21 12L12.5 4.5Q4.5 6 3 12"/><path d="M19 12v2"/><path d="M4.8 12v2.6"/><path d="M7 17.6V20"/><circle cx="17.9" cy="17.6" r="1"/><circle cx="15" cy="14.6" r="0.7"/><circle cx="8.3" cy="15.3" r="1"/>',
  // A glass of red wine
  fr: '<path d="M8 2h8l-.6 6a3.4 3.4 0 0 1-6.8 0z"/><path d="M8.5 6h7"/><path d="M12 11.5V21"/><path d="M8 21h8"/>',
  // An open Spanish fan
  es: '<path d="M12 20L3.5 9.5A11 11 0 0 1 20.5 9.5z"/><path d="M12 20L8 6.8"/><path d="M12 20V6"/><path d="M12 20l4-13.2"/><circle cx="12" cy="20" r="1"/>',
  // A beer mug with foam
  de: '<path d="M5 8h10v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M15 10h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2"/><path d="M4.5 8a2.5 2.5 0 0 1 2-4 3 3 0 0 1 5 0 2.5 2.5 0 0 1 3.5 3.5"/><path d="M8.5 12v5"/><path d="M11.5 12v5"/>',
};

export const LANGUAGES: readonly Language[] = [
  { id: "en", name: "English", icon: ICONS.en, words: [...new Set([...WORDS, ...EXTRA_WORDS])] },
  { id: "nl", name: "Nederlands", icon: ICONS.nl, words: plain(NL) },
  { id: "fr", name: "Français", icon: ICONS.fr, words: plain(FR) },
  { id: "es", name: "Español", icon: ICONS.es, words: plain(ES) },
  { id: "de", name: "Deutsch", icon: ICONS.de, words: plain(DE) },
];

export function languageById(id: string | undefined): Language {
  return LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0];
}

export function iconSvg(language: Language): string {
  return `<svg class="language-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${language.icon}</svg>`;
}
