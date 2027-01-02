import type { Locale } from '../i18n.ts';

export type ChangelogKind = 'feature' | 'tech';

export interface ChangelogText {
  title: string;
  items: string[];
}

export interface ChangelogEntry {
  id: string;
  version: string;
  date: string;
  kind: ChangelogKind;
  /** Title and items in every supported app language. */
  text: Record<Locale, ChangelogText>;
}

/** Shipped product milestones for the real app, newest first. */
export const VERSION_HISTORY: ChangelogEntry[] = [
  {
    "id": "americano-move-games",
    "version": "0.13.29",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "en": {
        "title": "Move games in the Americano schedule",
        "items": [
          "Organizers can now move unplayed games in the Americano schedule before the start and during a running tournament, via drag and drop or the Move button.",
          "Every move asks for confirmation in a popup showing the target court, day and approximate time, and clearly stating that the schedule will be changed.",
          "When the target slot is occupied, you can swap the two games (default) or push the games on that court one slot later with a preview of all affected games and an overflow warning if play would run past the end of the day.",
          "Moved games are persisted and synced to spectators and TV views, and the tournament plays the exact moved schedule. Moves that would double-book a player or a court in the same round are blocked."
        ]
      },
      "de": {
        "title": "Spiele im Americano-Spielplan verschieben",
        "items": [
          "Organisatoren können ungespielte Spiele im Americano-Spielplan vor dem Start und während des laufenden Turniers per Drag-and-Drop oder über den Knopf «Verschieben» umplatzieren.",
          "Jedes Verschieben muss in einem Popup bestätigt werden, das Zielplatz, Tag und ungefähre Zeit zeigt und klar festhält, dass der Spielplan geändert wird.",
          "Ist das Ziel-Zeitfenster belegt, kann man die beiden Spiele tauschen (vorausgewählt) oder die Spiele auf diesem Platz um ein Zeitfenster nach hinten schieben, inkl. Liste der betroffenen Spiele und Warnung bei Überschreitung des Tagesendes.",
          "Verschobene Spiele werden gespeichert, mit Zuschauern und TV synchronisiert und exakt so gespielt. Verschiebungen mit doppelter Spieler- oder Platzbelegung in derselben Runde werden blockiert."
        ]
      },
      "pt-BR": {
        "title": "Mover jogos na programação do Americano",
        "items": [
          "Organizadores agora podem mover jogos não disputados na programação do Americano antes do início e durante o torneio, arrastando ou usando o botão Mover.",
          "Cada movimentação exige confirmação em uma janela que mostra a quadra, o dia e o horário aproximado de destino e informa que a programação será alterada.",
          "Se o horário de destino estiver ocupado, é possível trocar os dois jogos (padrão) ou empurrar os jogos dessa quadra um horário para depois, com lista dos jogos afetados e aviso se ultrapassar o fim do dia.",
          "Os jogos movidos são salvos e sincronizados com espectadores e TV, e o torneio segue exatamente a nova programação. Movimentações que escalem um jogador ou uma quadra duas vezes na mesma rodada são bloqueadas."
        ]
      },
      "es": {
        "title": "Mover partidos en el calendario de Americano",
        "items": [
          "Los organizadores ahora pueden mover partidos sin jugar en el calendario de Americano antes del inicio y durante el torneo, arrastrando o con el botón Mover.",
          "Cada cambio requiere confirmación en una ventana que muestra la pista, el día y la hora aproximada de destino y aclara que el calendario cambiará.",
          "Si el hueco está ocupado, se pueden intercambiar los dos partidos (predeterminado) o aplazar los partidos de esa pista una franja, con la lista de partidos afectados y aviso si se supera el fin del día.",
          "Los cambios se guardan y sincronizan con espectadores y TV, y el torneo juega exactamente el calendario modificado. Se bloquean los movimientos que pongan a un jugador o una pista dos veces en la misma ronda."
        ]
      },
      "fr": {
        "title": "Déplacer des matchs dans le programme Americano",
        "items": [
          "Les organisateurs peuvent désormais déplacer des matchs non joués dans le programme Americano avant le début et pendant le tournoi, par glisser-déposer ou via le bouton Déplacer.",
          "Chaque déplacement demande une confirmation dans une fenêtre indiquant le terrain, le jour et l’heure approximative, et précisant que le programme sera modifié.",
          "Si le créneau cible est occupé, vous pouvez échanger les deux matchs (par défaut) ou décaler les matchs de ce terrain d’un créneau plus tard, avec la liste des matchs concernés et une alerte en cas de dépassement de fin de journée.",
          "Les déplacements sont enregistrés et synchronisés avec les spectateurs et la TV, et le tournoi joue exactement le programme déplacé. Les déplacements plaçant un joueur ou un terrain deux fois dans le même tour sont bloqués."
        ]
      },
      "it": {
        "title": "Spostare partite nel programma Americano",
        "items": [
          "Gli organizzatori possono ora spostare le partite non giocate nel programma Americano prima dell’inizio e durante il torneo, trascinandole o usando il pulsante Sposta.",
          "Ogni spostamento richiede conferma in una finestra che mostra campo, giorno e orario approssimativo di destinazione e indica chiaramente che il programma verrà modificato.",
          "Se lo slot è occupato, è possibile scambiare le due partite (predefinito) oppure spostare più tardi di uno slot le partite su quel campo, con l’elenco delle partite coinvolte e un avviso se si supera la fine della giornata.",
          "Le partite spostate vengono salvate e sincronizzate con spettatori e TV, e il torneo gioca esattamente il programma aggiornato. Gli spostamenti che assegnano un giocatore o un campo due volte nello stesso turno vengono bloccati."
        ]
      },
      "nl": {
        "title": "Wedstrijden verplaatsen in het Americano-schema",
        "items": [
          "Organisatoren kunnen ongespeelde wedstrijden in het Americano-schema voor de start en tijdens het toernooi verplaatsen via slepen of de knop Verplaatsen.",
          "Elke verplaatsing vraagt bevestiging in een pop-up met doelbaan, dag en geschatte tijd en vermeldt duidelijk dat het schema wordt aangepast.",
          "Als het tijdvak bezet is, kun je de twee wedstrijden omruilen (standaard) of de wedstrijden op die baan één tijdvak opschuiven, met een overzicht van alle betrokken wedstrijden en een waarschuwing bij overschrijding van het dageinde.",
          "Verplaatste wedstrijden worden opgeslagen en gesynchroniseerd met toeschouwers en tv, en het toernooi speelt exact het verplaatste schema. Verplaatsingen waarbij een speler of baan dubbel staat in dezelfde ronde worden geblokkeerd."
        ]
      },
      "pl": {
        "title": "Przenoszenie meczów w harmonogramie Americano",
        "items": [
          "Organizatorzy mogą teraz przenosić nierozegrane mecze w harmonogramie Americano przed startem i w trakcie turnieju przez przeciąganie lub przycisk Przenieś.",
          "Każde przeniesienie wymaga potwierdzenia w oknie z docelowym kortem, dniem i przybliżoną godziną oraz wyraźną informacją o zmianie harmonogramu.",
          "Gdy miejsce jest zajęte, można zamienić dwa mecze (domyślnie) lub przesunąć mecze na tym korcie o jeden slot później, z listą dotkniętych meczów i ostrzeżeniem o przekroczeniu końca dnia.",
          "Przeniesione mecze są zapisywane i synchronizowane z widzami i TV, a turniej rozgrywa dokładnie zmodyfikowany harmonogram. Przeniesienia, które przypisałyby gracza lub kort dwa razy w tej samej rundzie, są blokowane."
        ]
      },
      "ru": {
        "title": "Перенос матчей в расписании Americano",
        "items": [
          "Организаторы теперь могут переносить несыгранные матчи в расписании Americano до старта и во время турнира перетаскиванием или кнопкой «Перенести».",
          "Каждый перенос требует подтверждения в окне с указанием целевого корта, дня и примерного времени и предупреждением об изменении расписания.",
          "Если слот занят, можно поменять два матча местами (по умолчанию) или сдвинуть матчи на этом корте на один слот позже со списком затронутых матчей и предупреждением о выходе за конец дня.",
          "Перенесённые матчи сохраняются, синхронизируются со зрителями и ТВ, и турнир играется точно по обновлённому расписанию. Переносы, при которых игрок или корт оказываются заняты дважды в одном раунде, блокируются."
        ]
      },
      "sv": {
        "title": "Flytta matcher i Americano-spelschemat",
        "items": [
          "Arrangörer kan nu flytta ospelade matcher i Americano-spelschemat före start och under turneringen via dra och släpp eller knappen Flytta.",
          "Varje flytt kräver bekräftelse i en popup som visar målbana, dag och ungefärlig tid samt tydligt anger att spelschemat ändras.",
          "Om platsen är upptagen kan du byta plats på de två matcherna (förvalt) eller skjuta matcherna på banan ett steg framåt, med lista över berörda matcher och varning om spelet går över dagens slut.",
          "Flyttade matcher sparas och synkroniseras med åskådare och TV, och turneringen spelar exakt det ändrade schemat. Flyttar som dubbelbokar en spelare eller en bana i samma omgång blockeras."
        ]
      },
      "ht": {
        "title": "Deplase match nan pwogram Americano a",
        "items": [
          "Òganizatè yo kapab kounye a deplase match ki poko jwe nan pwogram Americano a anvan kòmansman ak pandan tounwa a, lè yo trennen oswa peze bouton Deplase.",
          "Chak deplasman mande konfimasyon nan yon fenèt ki montre teren, jou ak lè apeprè sib la epi ki di klèman pwogram nan ap chanje.",
          "Si plas la okipe, ou ka chanje plas de match yo (chwa pa defo) oswa pouse match sou teren sa a yon lè pi ta, ak lis match ki konsène yo ak avètisman si sa depase fen jounen an.",
          "Match ki deplase yo anrejistre epi senkronize ak espektatè yo ak TV a, epi tounwa a jwe egzakteman nouvo pwogram nan. Deplasman ki ta mete yon jwè oswa yon teren de fwa nan menm wonn lan bloke."
        ]
      }
    }
  },
  {
    "id": "americano-full-schedule",
    "version": "0.13.28",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "en": {
        "title": "Full Americano schedule before the start",
        "items": [
          "Before the start, an Americano tournament now shows the full schedule instead of only the first matches: every planned group-phase game with day, approximate time, court, both teams and the group colour.",
          "A toggle switches between «Chronological» (all groups by time slot and court) and «Per group» (each group's games in time order).",
          "The schedule is generated by the same round generation that the tournament uses, so it shows exactly the games that will be played. Mexicano keeps the previous «First matches» view.",
          "During a running Americano tournament, the full schedule is available as a collapsible section and marks games that have been played."
        ]
      },
      "de": {
        "title": "Ganzer Americano-Spielplan vor dem Start",
        "items": [
          "Vor dem Start zeigt ein Americano-Turnier jetzt den ganzen Spielplan statt nur der ersten Spiele: jedes geplante Gruppenspiel mit Tag, ungefährer Zeit, Platz, beiden Teams und der Gruppenfarbe.",
          "Mit einem Umschalter wechselt man zwischen «Chronologisch» (alle Gruppen nach Zeitfenster und Platz) und «Pro Gruppe» (die Spiele jeder Gruppe in zeitlicher Reihenfolge).",
          "Der Spielplan entsteht mit derselben Rundenerzeugung, die das Turnier verwendet, und zeigt deshalb genau die Spiele, die gespielt werden. Mexicano behält die bisherige Ansicht «Erste Spiele».",
          "Während eines laufenden Americano-Turniers ist der ganze Spielplan als aufklappbarer Bereich verfügbar und markiert bereits gespielte Spiele."
        ]
      },
      "pt-BR": {
        "title": "Programação completa do Americano antes do início",
        "items": [
          "Antes do início, um torneio Americano agora mostra a programação completa em vez de apenas os primeiros jogos: cada jogo planejado da fase de grupos com dia, horário aproximado, quadra, as duas duplas e a cor do grupo.",
          "Um seletor alterna entre «Cronológico» (todos os grupos por horário e quadra) e «Por grupo» (os jogos de cada grupo em ordem de horário).",
          "A programação é gerada pela mesma geração de rodadas usada pelo torneio, portanto mostra exatamente os jogos que serão disputados. O Mexicano mantém a visualização anterior «Primeiros jogos».",
          "Durante um torneio Americano em andamento, a programação completa fica disponível em uma seção recolhível e marca os jogos já disputados."
        ]
      },
      "es": {
        "title": "Programación completa del Americano antes del inicio",
        "items": [
          "Antes del inicio, un torneo Americano ahora muestra la programación completa en lugar de solo los primeros partidos: cada partido planificado de la fase de grupos con día, hora aproximada, pista, las dos parejas y el color del grupo.",
          "Un selector cambia entre «Cronológico» (todos los grupos por franja horaria y pista) y «Por grupo» (los partidos de cada grupo en orden de hora).",
          "La programación se genera con la misma generación de rondas que usa el torneo, por lo que muestra exactamente los partidos que se jugarán. El Mexicano mantiene la vista anterior «Primeros partidos».",
          "Durante un torneo Americano en curso, la programación completa está disponible en una sección desplegable y marca los partidos ya jugados."
        ]
      },
      "fr": {
        "title": "Programme complet de l’Americano avant le début",
        "items": [
          "Avant le début, un tournoi Americano affiche désormais le programme complet au lieu des seuls premiers matchs : chaque match prévu de la phase de groupes avec le jour, l’heure approximative, le terrain, les deux équipes et la couleur du groupe.",
          "Un sélecteur bascule entre « Chronologique » (tous les groupes par créneau et terrain) et « Par groupe » (les matchs de chaque groupe dans l’ordre horaire).",
          "Le programme est généré par la même génération de rondes que celle utilisée par le tournoi ; il montre donc exactement les matchs qui seront joués. Le Mexicano conserve l’ancienne vue « Premiers matchs ».",
          "Pendant un tournoi Americano en cours, le programme complet est disponible dans une section dépliable et marque les matchs déjà joués."
        ]
      },
      "it": {
        "title": "Programma completo dell’Americano prima dell’inizio",
        "items": [
          "Prima dell’inizio, un torneo Americano mostra ora il programma completo invece delle sole prime partite: ogni partita prevista della fase a gironi con giorno, orario approssimativo, campo, le due coppie e il colore del gruppo.",
          "Un selettore passa da «Cronologico» (tutti i gruppi per fascia oraria e campo) a «Per gruppo» (le partite di ogni gruppo in ordine di orario).",
          "Il programma è generato dalla stessa generazione dei turni usata dal torneo, quindi mostra esattamente le partite che verranno giocate. Il Mexicano mantiene la vista precedente «Prime partite».",
          "Durante un torneo Americano in corso, il programma completo è disponibile in una sezione richiudibile e segnala le partite già giocate."
        ]
      },
      "nl": {
        "title": "Volledig Americano-speelschema voor de start",
        "items": [
          "Voor de start toont een Americano-toernooi nu het volledige speelschema in plaats van alleen de eerste wedstrijden: elke geplande groepswedstrijd met dag, geschatte tijd, baan, beide teams en de groepskleur.",
          "Met een schakelaar wissel je tussen «Chronologisch» (alle groepen per tijdslot en baan) en «Per groep» (de wedstrijden van elke groep op tijdvolgorde).",
          "Het schema wordt gemaakt met dezelfde rondegeneratie die het toernooi gebruikt en toont daarom precies de wedstrijden die gespeeld worden. Mexicano behoudt de vorige weergave «Eerste wedstrijden».",
          "Tijdens een lopend Americano-toernooi is het volledige speelschema beschikbaar als inklapbare sectie en markeert het gespeelde wedstrijden."
        ]
      },
      "pl": {
        "title": "Pełny harmonogram Americano przed startem",
        "items": [
          "Przed startem turniej Americano pokazuje teraz pełny harmonogram zamiast tylko pierwszych meczów: każdy zaplanowany mecz fazy grupowej z dniem, przybliżoną godziną, kortem, obiema parami i kolorem grupy.",
          "Przełącznik zmienia widok między «Chronologicznie» (wszystkie grupy według przedziału czasowego i kortu) a «Według grup» (mecze każdej grupy w kolejności czasowej).",
          "Harmonogram powstaje tym samym generowaniem rund, którego używa turniej, więc pokazuje dokładnie te mecze, które zostaną rozegrane. Mexicano zachowuje dotychczasowy widok «Pierwsze mecze».",
          "Podczas trwającego turnieju Americano pełny harmonogram jest dostępny jako zwijana sekcja i oznacza rozegrane mecze."
        ]
      },
      "ru": {
        "title": "Полное расписание Americano перед стартом",
        "items": [
          "Перед стартом турнир Americano теперь показывает полное расписание, а не только первые матчи: каждую запланированную игру группового этапа с днём, примерным временем, кортом, обеими парами и цветом группы.",
          "Переключатель меняет вид между «По времени» (все группы по временному интервалу и корту) и «По группам» (игры каждой группы в порядке времени).",
          "Расписание создаётся той же генерацией раундов, которую использует турнир, поэтому показывает именно те игры, которые будут сыграны. Mexicano сохраняет прежний вид «Первые матчи».",
          "Во время идущего турнира Americano полное расписание доступно в сворачиваемом разделе и отмечает уже сыгранные игры."
        ]
      },
      "sv": {
        "title": "Fullständigt Americano-spelschema före start",
        "items": [
          "Före start visar en Americano-turnering nu hela spelschemat i stället för bara de första matcherna: varje planerad gruppspelsmatch med dag, ungefärlig tid, bana, båda lagen och gruppens färg.",
          "En växlare byter mellan «Kronologiskt» (alla grupper efter tidslucka och bana) och «Per grupp» (varje grupps matcher i tidsordning).",
          "Schemat skapas med samma rundgenerering som turneringen använder och visar därför exakt de matcher som kommer att spelas. Mexicano behåller den tidigare vyn «Första matcherna».",
          "Under en pågående Americano-turnering finns hela spelschemat i en hopfällbar sektion och markerar spelade matcher."
        ]
      },
      "ht": {
        "title": "Pwogram konplè Americano anvan kòmansman",
        "items": [
          "Anvan kòmansman, yon tounwa Americano montre kounye a pwogram konplè a olye sèlman premye match yo: chak match faz gwoup ki planifye ak jou, lè apeprè, teren, tou de ekip yo ak koulè gwoup la.",
          "Yon bouton pèmèt chanje ant «Kwònolojik» (tout gwoup yo selon lè ak teren) ak «Pa gwoup» (match chak gwoup nan lòd lè).",
          "Pwogram nan fèt ak menm jenerasyon wonn tounwa a itilize, kidonk li montre egzakteman match ki pral jwe yo. Mexicano kenbe ansyen afichaj «Premye match» la.",
          "Pandan yon tounwa Americano k ap dewoule, pwogram konplè a disponib nan yon seksyon ki ka pliye epi li make match ki deja jwe."
        ]
      }
    }
  },
  {
    "id": "main-menu-system-status-position",
    "version": "0.13.27",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "en": {
        "title": "System status further down in the main menu",
        "items": [
          "In the main menu, «System status / Limits» now appears directly before «Sign in» or «Sign out». All other menu entries keep their previous order.",
          "In Setup, Mixed groups in modes with changing partners, such as Individual Americano, now count all players when showing the number of finals teams."
        ]
      },
      "de": {
        "title": "Systemstatus weiter unten im Hauptmenü",
        "items": [
          "Im Hauptmenü steht «Systemstatus / Limits» jetzt direkt vor «Anmelden» oder «Abmelden». Alle anderen Menüeinträge behalten ihre bisherige Reihenfolge.",
          "Bei der Einrichtung zählt die Anzeige der Finalteams für Mixed-Gruppen in Modi mit wechselnden Partnern, beispielsweise beim Einzel-Americano, jetzt alle Spieler."
        ]
      },
      "pt-BR": {
        "title": "Estado do sistema mais abaixo no menu principal",
        "items": [
          "No menu principal, «Estado do sistema / Limites» agora aparece diretamente antes de «Entrar» ou «Sair». Todos os outros itens do menu mantêm a ordem anterior.",
          "Na configuração, a contagem de duplas para as finais dos grupos Mistos agora considera todos os jogadores nos modos com parceiros alternados, como o Americano individual."
        ]
      },
      "es": {
        "title": "Estado del sistema más abajo en el menú principal",
        "items": [
          "En el menú principal, «Estado del sistema / Límites» aparece ahora directamente antes de «Entrar» o «Salir». Las demás opciones del menú mantienen su orden anterior.",
          "En la configuración, el recuento de equipos para las finales de los grupos Mixtos ahora tiene en cuenta a todos los jugadores en los modos con parejas cambiantes, como el Americano individual."
        ]
      },
      "fr": {
        "title": "État du système plus bas dans le menu principal",
        "items": [
          "Dans le menu principal, «État du système / Limites» apparaît désormais juste avant «Se connecter» ou «Se déconnecter». Toutes les autres entrées du menu conservent leur ordre précédent.",
          "Dans la configuration, le nombre d’équipes pour les finales des groupes Mixtes tient désormais compte de tous les joueurs dans les modes avec partenaires changeants, comme l’Americano individuel."
        ]
      },
      "it": {
        "title": "Stato del sistema più in basso nel menu principale",
        "items": [
          "Nel menu principale, «Stato del sistema / Limiti» appare ora direttamente prima di «Accedi» o «Esci». Tutte le altre voci del menu mantengono il loro ordine precedente.",
          "Nella configurazione, il conteggio delle squadre per le finali dei gruppi Misti ora considera tutti i giocatori nelle modalità con partner variabili, come l’Americano individuale."
        ]
      },
      "nl": {
        "title": "Systeemstatus verder onderaan in het hoofdmenu",
        "items": [
          "In het hoofdmenu staat «Systeemstatus / Limieten» nu direct voor «Aanmelden» of «Afmelden». Alle andere menu-items behouden hun vorige volgorde.",
          "Bij het instellen telt het aantal finaleteams voor gemengde groepen nu alle spelers in modi met wisselende partners, zoals Individuele Americano."
        ]
      },
      "pl": {
        "title": "Stan systemu niżej w menu głównym",
        "items": [
          "W menu głównym pozycja «Stan systemu / Limity» znajduje się teraz bezpośrednio przed «Zaloguj się» lub «Wyloguj». Wszystkie pozostałe pozycje menu zachowują dotychczasową kolejność.",
          "Podczas konfiguracji liczba drużyn do finałów w grupach mieszanych uwzględnia teraz wszystkich graczy w trybach ze zmiennymi partnerami, na przykład Americano indywidualnym."
        ]
      },
      "ru": {
        "title": "Состояние системы ниже в главном меню",
        "items": [
          "В главном меню пункт «Состояние системы / Лимиты» теперь находится непосредственно перед пунктом «Войти» или «Выйти». Все остальные пункты меню сохраняют прежний порядок.",
          "В настройках подсчёт команд для финалов смешанных групп теперь учитывает всех игроков в режимах со сменой партнёров, например в индивидуальном Американо."
        ]
      },
      "sv": {
        "title": "Systemstatus längre ned i huvudmenyn",
        "items": [
          "I huvudmenyn visas «Systemstatus / Gränser» nu direkt före «Logga in» eller «Logga ut». Alla andra menyalternativ behåller sin tidigare ordning.",
          "Vid inställningen räknar antalet finallag för blandade grupper nu alla spelare i lägen med byten av partner, till exempel Individuell Americano."
        ]
      },
      "ht": {
        "title": "Eta sistèm kounye a pi ba nan meni prensipal la",
        "items": [
          "Nan meni prensipal la, «Eta sistèm / Limit» kounye a parèt dirèkteman anvan «Konekte» oswa «Dekonekte». Tout lòt opsyon meni yo rete nan menm lòd tankou anvan.",
          "Nan konfigirasyon an, kantite ekip pou final gwoup Mixed yo kounye a konte tout jwè yo nan mòd kote patnè yo chanje, tankou Americano endividyèl."
        ]
      }
    }
  },
  {
    "id": "automatic-mixed-fixed-teams",
    "version": "0.13.26",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "en": {
        "title": "Automatic teams in Mixed groups",
        "items": [
          "Fixed teams in Mixed groups now always pair one man and one woman, both in list order and with random pairs.",
          "The preview shows the same teams as the tournament and names players who have no partner. Manual teams must still consist of one man and one woman."
        ]
      },
      "de": {
        "title": "Automatische Teams in Mixed-Gruppen",
        "items": [
          "Feste Teams in Mixed-Gruppen bestehen jetzt immer aus einem Mann und einer Frau, sowohl nach Listenreihenfolge als auch bei zufälligen Paaren.",
          "Die Vorschau zeigt dieselben Teams wie das Turnier und nennt Spieler ohne Partner. Manuell gebildete Teams müssen weiterhin aus einem Mann und einer Frau bestehen."
        ]
      },
      "pt-BR": {
        "title": "Duplas automáticas em grupos Mistos",
        "items": [
          "As duplas fixas em grupos Mistos agora sempre juntam um homem e uma mulher, tanto pela ordem da lista quanto em duplas aleatórias.",
          "A prévia mostra as mesmas duplas do torneio e indica os jogadores sem parceiro. As duplas montadas manualmente continuam precisando de um homem e uma mulher."
        ]
      },
      "es": {
        "title": "Equipos automáticos en grupos Mixtos",
        "items": [
          "Los equipos fijos de los grupos Mixtos ahora siempre emparejan a un hombre y una mujer, tanto por orden de lista como con parejas aleatorias.",
          "La vista previa muestra los mismos equipos que el torneo e indica los jugadores sin pareja. Los equipos manuales siguen teniendo que estar formados por un hombre y una mujer."
        ]
      },
      "fr": {
        "title": "Équipes automatiques dans les groupes Mixtes",
        "items": [
          "Les équipes fixes des groupes Mixtes associent désormais toujours un homme et une femme, selon l’ordre de la liste comme avec les paires aléatoires.",
          "L’aperçu affiche les mêmes équipes que le tournoi et indique les joueurs sans partenaire. Les équipes créées manuellement doivent toujours réunir un homme et une femme."
        ]
      },
      "it": {
        "title": "Coppie automatiche nei gruppi Misti",
        "items": [
          "Le coppie fisse nei gruppi Misti ora abbinano sempre un uomo e una donna, sia secondo l’ordine dell’elenco sia con coppie casuali.",
          "L’anteprima mostra le stesse coppie del torneo e indica i giocatori senza partner. Le coppie create manualmente devono comunque essere formate da un uomo e una donna."
        ]
      },
      "nl": {
        "title": "Automatische teams in Mixed-groepen",
        "items": [
          "Vaste teams in Mixed-groepen koppelen nu altijd één man en één vrouw, zowel op volgorde van de lijst als bij willekeurige paren.",
          "Het voorbeeld toont dezelfde teams als het toernooi en noemt spelers zonder partner. Handmatig gemaakte teams moeten nog steeds uit één man en één vrouw bestaan."
        ]
      },
      "pl": {
        "title": "Automatyczne pary w grupach Mix",
        "items": [
          "Stałe pary w grupach Mix łączą teraz zawsze jednego mężczyznę i jedną kobietę, zarówno według kolejności na liście, jak i przy losowaniu.",
          "Podgląd pokazuje te same pary co turniej i wskazuje graczy bez partnera. Pary tworzone ręcznie nadal muszą składać się z mężczyzny i kobiety."
        ]
      },
      "ru": {
        "title": "Автоматические пары в группах микста",
        "items": [
          "Постоянные пары в группах микста теперь всегда состоят из мужчины и женщины, как по порядку списка, так и при случайном выборе.",
          "Предпросмотр показывает те же пары, что и турнир, и называет игроков без партнёра. Пары, созданные вручную, по-прежнему должны состоять из мужчины и женщины."
        ]
      },
      "sv": {
        "title": "Automatiska lag i Mixed-grupper",
        "items": [
          "Fasta lag i Mixed-grupper parar nu alltid ihop en man och en kvinna, både enligt listordningen och med slumpade par.",
          "Förhandsvisningen visar samma lag som turneringen och anger spelare utan partner. Manuellt skapade lag måste fortfarande bestå av en man och en kvinna."
        ]
      },
      "ht": {
        "title": "Ekip otomatik nan gwoup Mixed",
        "items": [
          "Ekip fiks nan gwoup Mixed yo kounye a toujou mete yon gason ak yon fanm ansanm, kit se selon lòd lis la kit se o aza.",
          "Apèsi a montre menm ekip ak tounwa a epi li nonmen jwè ki pa gen patnè yo. Ekip ou kreye alamen yo dwe toujou gen yon gason ak yon fanm."
        ]
      }
    }
  },
  {
    "id": "compact-finals-dropdown",
    "version": "0.13.25",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "en": {
        "title": "Compact finals selection for each group",
        "items": [
          "Final rounds are now selected in a single dropdown. The first entry, No final round, is the default for new groups; any other entry enables that finals format.",
          "The number of teams is shown to the right of the dropdown. The group name with its category appears directly above the name field and updates while you edit."
        ]
      },
      "de": {
        "title": "Kompakte Auswahl der Finalrunden pro Gruppe",
        "items": [
          "Die Finalrunden werden jetzt über eine einzige Auswahlliste eingestellt. Der erste Eintrag, Keine Finalrunde, ist die Voreinstellung für neue Gruppen; jeder andere Eintrag aktiviert den entsprechenden Modus.",
          "Die Anzahl der Teams steht rechts neben der Auswahlliste. Der Gruppenname mit seiner Kategorie erscheint direkt über dem Namensfeld und wird beim Bearbeiten sofort aktualisiert."
        ]
      },
      "pt-BR": {
        "title": "Seleção compacta das finais em cada grupo",
        "items": [
          "As rodadas finais agora são escolhidas em uma única lista. A primeira opção, Sem rodada final, é o padrão para novos grupos; qualquer outra opção ativa o formato correspondente.",
          "O número de duplas aparece à direita da lista. O nome do grupo com sua categoria aparece diretamente acima do campo de nome e é atualizado durante a edição."
        ]
      },
      "es": {
        "title": "Selección compacta de las finales en cada grupo",
        "items": [
          "Las rondas finales ahora se eligen en una sola lista desplegable. La primera opción, Sin ronda final, es la predeterminada para los grupos nuevos; cualquier otra opción activa el formato correspondiente.",
          "El número de parejas aparece a la derecha de la lista. El nombre del grupo con su categoría aparece directamente encima del campo del nombre y se actualiza al editarlo."
        ]
      },
      "fr": {
        "title": "Sélection compacte des phases finales par groupe",
        "items": [
          "Les phases finales se choisissent désormais dans une seule liste déroulante. La première option, Aucune phase finale, est appliquée par défaut aux nouveaux groupes ; toute autre option active le format correspondant.",
          "Le nombre d’équipes apparaît à droite de la liste. Le nom du groupe avec sa catégorie apparaît directement au-dessus du champ du nom et se met à jour pendant la modification."
        ]
      },
      "it": {
        "title": "Selezione compatta delle fasi finali per gruppo",
        "items": [
          "Le fasi finali ora si scelgono da un unico menu a tendina. La prima voce, Nessuna fase finale, è predefinita per i nuovi gruppi; ogni altra voce attiva il formato corrispondente.",
          "Il numero di coppie appare a destra del menu. Il nome del gruppo con la sua categoria appare direttamente sopra il campo del nome e si aggiorna durante la modifica."
        ]
      },
      "nl": {
        "title": "Compacte keuze van finalerondes per groep",
        "items": [
          "Finalerondes kies je nu in één keuzelijst. De eerste optie, Geen finaleronde, is de standaard voor nieuwe groepen; elke andere optie schakelt het betreffende formaat in.",
          "Het aantal teams staat rechts van de keuzelijst. De groepsnaam met de categorie staat direct boven het naamveld en wordt tijdens het bewerken bijgewerkt."
        ]
      },
      "pl": {
        "title": "Kompaktowy wybór rund finałowych dla grup",
        "items": [
          "Rundy finałowe wybiera się teraz z jednej listy rozwijanej. Pierwsza opcja, Bez rundy finałowej, jest domyślna dla nowych grup; każda inna włącza odpowiedni format.",
          "Liczba par jest wyświetlana po prawej stronie listy. Nazwa grupy wraz z kategorią pojawia się bezpośrednio nad polem nazwy i aktualizuje się podczas edycji."
        ]
      },
      "ru": {
        "title": "Компактный выбор финальных раундов для групп",
        "items": [
          "Финальные раунды теперь выбираются в одном раскрывающемся списке. Первый пункт, Без финального раунда, используется по умолчанию для новых групп; любой другой пункт включает соответствующий формат.",
          "Количество пар отображается справа от списка. Название группы с категорией отображается непосредственно над полем названия и обновляется при редактировании."
        ]
      },
      "sv": {
        "title": "Kompakt val av slutspel för varje grupp",
        "items": [
          "Slutspelet väljs nu i en enda rullgardinslista. Det första alternativet, Inget slutspel, är standard för nya grupper; alla andra alternativ aktiverar motsvarande format.",
          "Antalet lag visas till höger om listan. Gruppens namn med kategori visas direkt ovanför namnfältet och uppdateras medan du redigerar."
        ]
      },
      "ht": {
        "title": "Chwa wonn final ki pi konpak pou chak gwoup",
        "items": [
          "Kounye a, ou chwazi wonn final yo nan yon sèl lis. Premye opsyon an, Pa gen wonn final, se li ki la pa default pou nouvo gwoup yo; nenpòt lòt opsyon aktive fòma korespondan an.",
          "Kantite ekip yo parèt adwat lis la. Non gwoup la ak kategori li parèt dirèkteman anlè chan non an epi li chanje pandan w ap modifye li."
        ]
      }
    }
  },
  {
    "id": "finals-in-group-editor",
    "version": "0.13.24",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "en": {
        "title": "Final rounds directly in each group",
        "items": [
          "The final rounds checkbox and format selection are now in each group in Setup, between the group name and the Women and Men options. Team counts and minimum team hints are shown there too.",
          "The separate final rounds per group section has been removed. Existing settings are unchanged, and tournaments without groups keep the single setting for the whole tournament."
        ]
      },
      "de": {
        "title": "Finalrunden direkt bei jeder Gruppe",
        "items": [
          "Die Checkbox und die Modusauswahl für Finalrunden befinden sich jetzt im Setup bei jeder Gruppe, zwischen dem Gruppennamen und der Auswahl Frauen und Männer. Auch die Anzahl der Teams und die Hinweise zur Mindestanzahl stehen dort.",
          "Der separate Bereich Finalrunden pro Gruppe wurde entfernt. Bestehende Einstellungen bleiben unverändert, und Turniere ohne Gruppen behalten die gemeinsame Einstellung für das ganze Turnier."
        ]
      },
      "pt-BR": {
        "title": "Finais diretamente em cada grupo",
        "items": [
          "A caixa de seleção e o formato das finais agora ficam em cada grupo na configuração, entre o nome do grupo e as opções de mulheres e homens. O número de duplas e os avisos de mínimo de duplas também aparecem ali.",
          "A seção separada de finais por grupo foi removida. As configurações existentes permanecem inalteradas, e torneios sem grupos mantêm a configuração única para todo o torneio."
        ]
      },
      "es": {
        "title": "Rondas finales directamente en cada grupo",
        "items": [
          "La casilla y la selección del formato de las rondas finales ahora están en cada grupo de la configuración, entre el nombre del grupo y las opciones de mujeres y hombres. Allí también aparecen el número de parejas y los avisos del mínimo necesario.",
          "Se eliminó la sección separada de rondas finales por grupo. Los ajustes existentes no cambian y los torneos sin grupos conservan el ajuste único para todo el torneo."
        ]
      },
      "fr": {
        "title": "Phases finales directement dans chaque groupe",
        "items": [
          "La case à cocher et le choix du format des phases finales se trouvent désormais dans chaque groupe de la configuration, entre le nom du groupe et les options femmes et hommes. Le nombre d’équipes et les indications sur le minimum requis y figurent également.",
          "La section séparée des phases finales par groupe a été supprimée. Les réglages existants restent inchangés et les tournois sans groupes conservent le réglage unique pour tout le tournoi."
        ]
      },
      "it": {
        "title": "Fasi finali direttamente in ogni gruppo",
        "items": [
          "La casella e la scelta del formato delle fasi finali ora si trovano in ogni gruppo della configurazione, tra il nome del gruppo e le opzioni donne e uomini. Lì compaiono anche il numero di coppie e gli avvisi sul numero minimo.",
          "La sezione separata delle fasi finali per gruppo è stata rimossa. Le impostazioni esistenti restano invariate e i tornei senza gruppi mantengono l’unica impostazione per l’intero torneo."
        ]
      },
      "nl": {
        "title": "Finalerondes direct bij elke groep",
        "items": [
          "Het selectievakje en de formaatkeuze voor finalerondes staan nu bij elke groep in de instellingen, tussen de groepsnaam en de opties voor vrouwen en mannen. Ook het aantal teams en de meldingen over het minimumaantal staan daar.",
          "Het aparte gedeelte voor finalerondes per groep is verwijderd. Bestaande instellingen blijven ongewijzigd en toernooien zonder groepen behouden de enkele instelling voor het hele toernooi."
        ]
      },
      "pl": {
        "title": "Rundy finałowe bezpośrednio w każdej grupie",
        "items": [
          "Pole wyboru i wybór formatu rund finałowych znajdują się teraz w ustawieniach każdej grupy, między nazwą grupy a opcjami kobiet i mężczyzn. Wyświetlane są tam również liczba par i informacje o wymaganej minimalnej liczbie.",
          "Usunięto osobną sekcję rund finałowych dla grup. Istniejące ustawienia pozostają bez zmian, a turnieje bez grup zachowują jedno ustawienie dla całego turnieju."
        ]
      },
      "ru": {
        "title": "Финальные раунды прямо в каждой группе",
        "items": [
          "Флажок и выбор формата финальных раундов теперь находятся в настройках каждой группы, между названием группы и выбором женщин и мужчин. Там же отображаются количество пар и подсказки о минимальном количестве.",
          "Отдельный раздел финальных раундов по группам удалён. Существующие настройки не изменились, а в турнирах без групп сохранена единая настройка для всего турнира."
        ]
      },
      "sv": {
        "title": "Slutspel direkt i varje grupp",
        "items": [
          "Kryssrutan och formatvalet för slutspel finns nu i varje grupp under inställningarna, mellan gruppens namn och alternativen för kvinnor och män. Där visas också antalet lag och information om minsta antal lag.",
          "Det separata avsnittet för slutspel per grupp har tagits bort. Befintliga inställningar är oförändrade och turneringar utan grupper behåller den gemensamma inställningen för hela turneringen."
        ]
      },
      "ht": {
        "title": "Wonn final yo dirèkteman nan chak gwoup",
        "items": [
          "Kounye a, nan konfigirasyon an, kaz pou aktive wonn final yo ak chwa fòma a nan chak gwoup, ant non gwoup la ak opsyon fi ak gason yo. Kantite ekip yo ak enfòmasyon sou kantite minimòm ekip yo parèt la tou.",
          "Nou retire seksyon apa pou wonn final pa gwoup yo. Paramèt ki te deja la yo pa chanje, epi tounwa ki pa gen gwoup yo kenbe yon sèl paramèt pou tout tounwa a."
        ]
      }
    }
  },
  {
    "id": "unified-30-group-colors",
    "version": "0.13.23",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "en": {
        "title": "Unified palette with 30 group colors",
        "items": [
          "Removed the four similar older colors and the separate previous colors section. Five rows now offer 30 colors, including six new dark colors with white text.",
          "Groups saved with a removed color automatically receive one of the new colors. You can change it at any time.",
          "Fixed: when a tournament is published, each group's category (women, men, Mixed or all) is now saved on the server, applied there, and shown on public pages and TV."
        ]
      },
      "de": {
        "title": "Einheitliche Palette mit 30 Gruppenfarben",
        "items": [
          "Die vier ähnlichen älteren Farben und der separate Bereich für bisherige Farben wurden entfernt. Fünf Reihen bieten jetzt 30 Farben, darunter sechs neue dunkle Farben mit weissem Text.",
          "Gruppen, die mit einer entfernten Farbe gespeichert wurden, erhalten automatisch eine der neuen Farben. Du kannst sie jederzeit ändern.",
          "Behoben: Beim Veröffentlichen eines Turniers wird die Kategorie jeder Gruppe (Frauen, Männer, Mixed oder alle) jetzt auf dem Server gespeichert, dort angewendet und auf öffentlichen Seiten und am TV angezeigt."
        ]
      },
      "pt-BR": {
        "title": "Paleta única com 30 cores para os grupos",
        "items": [
          "As quatro cores antigas semelhantes e a seção separada de cores anteriores foram removidas. Cinco linhas agora oferecem 30 cores, incluindo seis novas cores escuras com texto branco.",
          "Os grupos salvos com uma cor removida recebem automaticamente uma das novas cores. Você pode alterá-la a qualquer momento.",
          "Corrigido: ao publicar um torneio, a categoria de cada grupo (mulheres, homens, Misto ou todos) agora é salva no servidor, aplicada nele e exibida nas páginas públicas e na TV."
        ]
      },
      "es": {
        "title": "Paleta única con 30 colores de grupo",
        "items": [
          "Se eliminaron los cuatro colores antiguos similares y la sección separada de colores anteriores. Cinco filas ofrecen ahora 30 colores, incluidos seis nuevos colores oscuros con texto blanco.",
          "Los grupos guardados con un color eliminado reciben automáticamente uno de los nuevos colores. Puedes cambiarlo en cualquier momento.",
          "Corregido: al publicar un torneo, la categoría de cada grupo (mujeres, hombres, mixto o todos) ahora se guarda en el servidor, se aplica allí y se muestra en las páginas públicas y en la TV."
        ]
      },
      "fr": {
        "title": "Palette unique de 30 couleurs de groupe",
        "items": [
          "Les quatre anciennes couleurs similaires et la section séparée des couleurs précédentes ont été supprimées. Cinq rangées proposent désormais 30 couleurs, dont six nouvelles couleurs foncées avec du texte blanc.",
          "Les groupes enregistrés avec une couleur supprimée reçoivent automatiquement l’une des nouvelles couleurs. Vous pouvez la modifier à tout moment.",
          "Correction : lors de la publication d'un tournoi, la catégorie de chaque groupe (femmes, hommes, mixte ou tous) est désormais enregistrée sur le serveur, appliquée par celui-ci et affichée sur les pages publiques et à la télévision."
        ]
      },
      "it": {
        "title": "Tavolozza unica con 30 colori per i gruppi",
        "items": [
          "I quattro colori precedenti simili e la sezione separata dei colori precedenti sono stati rimossi. Cinque righe offrono ora 30 colori, tra cui sei nuovi colori scuri con testo bianco.",
          "I gruppi salvati con un colore rimosso ricevono automaticamente uno dei nuovi colori. Puoi cambiarlo in qualsiasi momento.",
          "Correzione: quando si pubblica un torneo, la categoria di ogni gruppo (donne, uomini, misto o tutti) ora viene salvata sul server, applicata dal server e mostrata nelle pagine pubbliche e in TV."
        ]
      },
      "nl": {
        "title": "Eén palet met 30 groepskleuren",
        "items": [
          "De vier vergelijkbare oudere kleuren en het aparte gedeelte met vorige kleuren zijn verwijderd. Vijf rijen bieden nu 30 kleuren, waaronder zes nieuwe donkere kleuren met witte tekst.",
          "Groepen die met een verwijderde kleur zijn opgeslagen, krijgen automatisch een van de nieuwe kleuren. Je kunt deze op elk moment wijzigen.",
          "Opgelost: bij het publiceren van een toernooi wordt de categorie van elke groep (vrouwen, mannen, Mixed of iedereen) nu op de server opgeslagen, daar toegepast en getoond op openbare pagina's en tv."
        ]
      },
      "pl": {
        "title": "Jedna paleta z 30 kolorami grup",
        "items": [
          "Usunięto cztery podobne starsze kolory oraz osobną sekcję poprzednich kolorów. Pięć rzędów oferuje teraz 30 kolorów, w tym sześć nowych ciemnych kolorów z białym tekstem.",
          "Grupy zapisane z usuniętym kolorem automatycznie otrzymują jeden z nowych kolorów. Możesz go zmienić w dowolnym momencie.",
          "Naprawiono: podczas publikowania turnieju kategoria każdej grupy (kobiety, mężczyźni, mieszana lub wszyscy) jest teraz zapisywana na serwerze, tam egzekwowana i wyświetlana na stronach publicznych oraz w telewizorze."
        ]
      },
      "ru": {
        "title": "Единая палитра из 30 цветов групп",
        "items": [
          "Четыре похожих старых цвета и отдельный раздел предыдущих цветов удалены. Теперь в пяти рядах доступны 30 цветов, включая шесть новых тёмных цветов с белым текстом.",
          "Группы, сохранённые с удалённым цветом, автоматически получают один из новых цветов. Его можно изменить в любое время.",
          "Исправлено: при публикации турнира категория каждой группы (женщины, мужчины, смешанная или все) теперь сохраняется на сервере, применяется им и отображается на общедоступных страницах и телевизоре."
        ]
      },
      "sv": {
        "title": "En samlad palett med 30 gruppfärger",
        "items": [
          "De fyra liknande äldre färgerna och det separata avsnittet med tidigare färger har tagits bort. Fem rader erbjuder nu 30 färger, däribland sex nya mörka färger med vit text.",
          "Grupper som sparats med en borttagen färg får automatiskt en av de nya färgerna. Du kan ändra den när som helst.",
          "Rättat: när en turnering publiceras sparas nu varje grupps kategori (kvinnor, män, Mixad eller alla) på servern, tillämpas där och visas på offentliga sidor och på TV."
        ]
      },
      "ht": {
        "title": "Yon sèl palèt ak 30 koulè pou gwoup yo",
        "items": [
          "Nou retire kat ansyen koulè ki te sanble yo ansanm ak seksyon apa pou koulè anvan yo. Senk ran kounye a ofri 30 koulè, ak sis nouvo koulè fonse ki gen tèks blan.",
          "Gwoup ki te anrejistre ak yon koulè nou retire a resevwa youn nan nouvo koulè yo otomatikman. Ou ka chanje l nenpòt lè.",
          "Korije: lè w pibliye yon tounwa, kategori chak gwoup (fi, gason, Miks oswa tout moun) kounye a anrejistre sou sèvè a, sèvè a aplike li, epi li parèt sou paj piblik yo ak sou televizyon an."
        ]
      }
    }
  },
  {
    "id": "group-gender-categories",
    "version": "0.13.22",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Categorias de gênero por grupo e Misto rigoroso",
        "items": [
          "Cada grupo agora tem duas caixas de seleção, Feminino e Masculino, com uma breve explicação. Sem seleção, todos podem participar; uma caixa permite apenas aquele gênero; ambas criam um grupo Misto. A categoria aparece entre parênteses depois do nome do grupo, apenas na exibição. Os jogadores só mostram o botão M/F quando existe pelo menos um grupo com categoria de gênero.",
          "Nos grupos Mistos, o pareamento forma rigorosamente duplas de 1 homem e 1 mulher em Americano e Mexicano (incluindo variantes de ranking, desempate e finais), e o sistema impede mover jogadores com gênero definido para o grupo de gênero oposto.",
          "Para emergências durante o torneio, o organizador pode ativar uma exceção única na substituição para permitir qualquer gênero naquela troca, mantendo a regra contra dois jogos ao mesmo tempo e registrando tudo no histórico de exceções.",
          "O gênero de cada jogador não aparece nas páginas públicas nem na TV. Se nenhum grupo aceitar um jogador, ele fica sem grupo com um aviso. Equipes fixas inválidas em grupos Mistos são recusadas, e cada substituição de emergência vale somente para o jogador registrado."
        ]
      },
      "de": {
        "title": "Geschlechter-Kategorien pro Gruppe und striktes Mixed",
        "items": [
          "Jede Gruppe hat nun zwei Kontrollkästchen, Frauen und Männer, mit einer kurzen Erläuterung. Ohne Auswahl dürfen alle mitspielen, eine Auswahl erlaubt nur dieses Geschlecht, beide ergeben eine Mixed-Gruppe. Die Kategorie wird nur zur Anzeige in Klammern an den Gruppennamen angehängt. Der M/F-Schalter bei den Spielenden erscheint erst, sobald mindestens eine Gruppe eine Geschlechter-Kategorie nutzt.",
          "In Mixed-Gruppen bildet die Paarung im Americano und Mexicano (inklusive aller Varianten und Finals) strikt Teams aus 1 Mann und 1 Frau; Spielende mit gesetztem Geschlecht können nicht in die entgegengesetzte Einzelgeschlechter-Gruppe verschoben werden.",
          "Für echte Notfälle im laufenden Turnier kann der Organisator bei einer einzelnen Einwechslung eine Ausnahme für jedes Geschlecht freischalten; die Doppelspiel-Sperre bleibt aktiv und jede Ausnahme wird im Protokoll festgehalten.",
          "Das Geschlecht einzelner Spielender wird weder auf öffentlichen Seiten noch auf dem TV angezeigt. Passt keine Gruppe zu einer Person, bleibt sie mit einem Hinweis ohne Gruppe. Ungültige feste Teams in Mixed-Gruppen werden abgelehnt, und jede Notfall-Einwechslung gilt nur für die protokollierte Person."
        ]
      },
      "en": {
        "title": "Group gender categories and strict Mixed pairing",
        "items": [
          "Each group now has two checkboxes, Women and Men, with a short explanation. No selection allows everyone, one checkbox allows only that gender, and both create a Mixed group. The category is appended in parentheses to the displayed group name without changing the stored name. The lightweight M/F toggle on players only appears when at least one group uses a gender category.",
          "Mixed groups strictly pair 1 man + 1 woman per team in both Americano and Mexicano (including all variants and finals), and players with a set gender cannot be moved into an opposite single-gender group.",
          "For real emergencies during live play, the organizer can toggle a one-off any-gender override on a single substitution; the two-courts-at-once clash rule still applies and every override is recorded in the append-only override log.",
          "Individual player gender is not shown on public pages or TV. If no group accepts a player, the player remains unassigned with a hint. Invalid fixed teams in Mixed groups are rejected, and each emergency substitution applies only to the logged player."
        ]
      },
      "es": {
        "title": "Categorías de género por grupo y Mixto estricto",
        "items": [
          "Cada grupo tiene ahora dos casillas, Mujeres y Hombres, con una breve explicación. Sin selección pueden participar todos, una casilla permite solo ese género y ambas crean un grupo Mixto. La categoría se añade entre paréntesis al nombre del grupo solo para mostrarlo. El botón M/F en los jugadores solo aparece cuando al menos un grupo usa categoría de género.",
          "En los grupos Mixtos el emparejamiento forma estrictamente parejas de 1 hombre y 1 mujer en Americano y Mexicano (incluidas todas las variantes y finales), y no se puede mover a jugadores con género definido al grupo del género opuesto.",
          "Para emergencias reales durante el torneo, el organizador puede activar una excepción puntual para permitir cualquier género en una sustitución, manteniendo la regla contra jugar en dos pistas a la vez y registrándola en el historial.",
          "El género de cada jugador no se muestra en las páginas públicas ni en la TV. Si ningún grupo admite a un jugador, este queda sin asignar con un aviso. Se rechazan los equipos fijos no válidos en grupos Mixtos y cada sustitución de emergencia solo se aplica al jugador registrado."
        ]
      },
      "fr": {
        "title": "Catégories de genre par groupe et Mixte strict",
        "items": [
          "Chaque groupe comporte désormais deux cases à cocher, Femmes et Hommes, avec une courte explication. Sans sélection, tout le monde peut jouer ; une seule case autorise uniquement ce genre ; les deux créent un groupe Mixte. La catégorie est ajoutée entre parenthèses au nom du groupe uniquement à l'affichage. Le bouton M/F n'apparaît sur les joueurs que lorsqu'au moins un groupe utilise une catégorie de genre.",
          "Dans les groupes Mixtes, le tirage associe strictement 1 homme et 1 femme par équipe en Americano et Mexicano (y compris toutes les variantes et finales), et un joueur au genre défini ne peut pas être déplacé vers le groupe du genre opposé.",
          "En cas d'urgence réelle pendant le tournoi, l'organisateur peut activer une exception ponctuelle pour autoriser tout genre lors d'un remplacement ; la règle des deux terrains simultanés reste active et chaque exception est journalisée.",
          "Le genre de chaque joueur n'est affiché ni sur les pages publiques ni sur la TV. Si aucun groupe n'accepte un joueur, celui-ci reste non assigné avec une indication. Les équipes fixes non valides dans les groupes Mixtes sont refusées, et chaque remplacement d'urgence ne concerne que le joueur enregistré."
        ]
      },
      "it": {
        "title": "Categorie di genere per gruppo e Misto rigoroso",
        "items": [
          "Ogni gruppo ora ha due caselle di selezione, Donne e Uomini, con una breve spiegazione. Senza selezione possono partecipare tutti, una casella ammette solo quel genere ed entrambe creano un gruppo Misto. La categoria viene aggiunta tra parentesi al nome del gruppo solo nella visualizzazione. Il selettore M/F sui giocatori compare solo quando almeno un gruppo usa una categoria di genere.",
          "Nei gruppi Misti l'abbinamento forma rigorosamente coppie di 1 uomo e 1 donna in Americano e Mexicano (incluse tutte le varianti e le finali), e non è possibile spostare giocatori con genere impostato nel gruppo del genere opposto.",
          "Per vere emergenze durante il torneo, l'organizzatore può attivare un'eccezione singola per consentire qualsiasi genere in una sostituzione, mantenendo il divieto di due campi contemporanei e registrando tutto nel registro delle eccezioni.",
          "Il genere dei singoli giocatori non viene mostrato nelle pagine pubbliche né sulla TV. Se nessun gruppo accetta un giocatore, questi resta non assegnato con un avviso. Le squadre fisse non valide nei gruppi Misti vengono rifiutate e ogni sostituzione d'emergenza vale solo per il giocatore registrato."
        ]
      },
      "nl": {
        "title": "Geslachtscategorieën per groep en strikt Gemengd",
        "items": [
          "Elke groep heeft nu twee selectievakjes, Vrouwen en Mannen, met een korte uitleg. Zonder selectie mag iedereen meedoen, één vakje staat alleen dat geslacht toe en beide maken een Gemengde groep. De categorie wordt alleen voor de weergave tussen haakjes achter de groepsnaam gezet. De M/F-knop bij spelers verschijnt alleen wanneer minstens één groep een geslachtscategorie gebruikt.",
          "In Gemengde groepen worden in Americano en Mexicano (inclusief alle varianten en finales) strikt koppels van 1 man en 1 vrouw gevormd, en spelers met een ingesteld geslacht kunnen niet naar de tegenovergestelde groep worden verplaatst.",
          "Voor echte noodgevallen tijdens het toernooi kan de organisator bij een enkele wissel elk geslacht toestaan; het verbod op twee banen tegelijk blijft gelden en elke uitzondering wordt vastgelegd in het logboek.",
          "Het geslacht van individuele spelers wordt niet getoond op openbare pagina's of op tv. Als geen enkele groep een speler toelaat, blijft die speler niet-toegewezen met een melding. Ongeldige vaste teams in Gemengde groepen worden geweigerd en elke noodwissel geldt alleen voor de geregistreerde speler."
        ]
      },
      "pl": {
        "title": "Kategorie płci w grupach i ścisły Mikst",
        "items": [
          "Każda grupa ma teraz dwa pola wyboru, Kobiety i Mężczyźni, wraz z krótkim wyjaśnieniem. Bez wyboru mogą grać wszyscy, jedno pole dopuszcza tylko tę płeć, a oba tworzą grupę Mikst. Kategoria jest dodawana w nawiasie do wyświetlanej nazwy grupy. Przełącznik M/F przy graczach pojawia się tylko wtedy, gdy co najmniej jedna grupa korzysta z kategorii płci.",
          "W grupach Mikst pary w Americano i Mexicano (w tym wszystkie warianty i finały) są tworzone ściśle z 1 mężczyzny i 1 kobiety, a graczy z ustawioną płcią nie można przenieść do grupy przeciwnej płci.",
          "W nagłych sytuacjach podczas turnieju organizator może włączyć jednorazowy wyjątek dla dowolnej płci przy jednej zmianie; zakaz gry na dwóch kortach naraz nadal obowiązuje, a każdy wyjątek trafia do dziennika.",
          "Płeć poszczególnych graczy nie jest wyświetlana na stronach publicznych ani w telewizji. Jeśli żadna grupa nie przyjmuje gracza, pozostaje on nieprzypisany z odpowiednią informacją. Nieprawidłowe stałe drużyny w grupach Mikst są odrzucane, a każda awaryjna zmiana dotyczy tylko zapisanego gracza."
        ]
      },
      "ru": {
        "title": "Категории по полу в группах и строгий Микст",
        "items": [
          "У каждой группы теперь два флажка, Женщины и Мужчины, с кратким пояснением. Если ничего не выбрано, могут играть все; один флажок разрешает только этот пол; оба создают группу Микст. Категория добавляется в скобках только к отображаемому названию группы. Переключатель M/F у игроков показывается только тогда, когда хотя бы в одной группе задана категория по полу.",
          "В группах Микст пары в Американо и Мексикано (включая все варианты и финалы) строго формируются из 1 мужчины и 1 женщины, а игроков с указанным полом нельзя перенести в группу противоположного пола.",
          "В экстренном случае во время турнира организатор может включить разовое исключение для любого пола при одной замене; запрет игры на двух кортах одновременно сохраняется, а каждое исключение записывается в журнал.",
          "Пол отдельных игроков не отображается на общедоступных страницах и на экране телевизора. Если ни одна группа не принимает игрока, он остаётся нераспределённым, и показывается подсказка. Недопустимые постоянные пары в группах Микст отклоняются, а каждая экстренная замена действует только для записанного игрока."
        ]
      },
      "sv": {
        "title": "Könskategorier per grupp och strikt Mixed",
        "items": [
          "Varje grupp har nu två kryssrutor, Damer och Herrar, med en kort förklaring. Utan val får alla vara med, en kryssruta tillåter endast det könet och båda skapar en Mixed-grupp. Kategorin läggs till inom parentes efter gruppnamnet endast vid visning. M/F-knappen på spelare visas bara när minst en grupp använder en könskategori.",
          "I Mixed-grupper paras lagen strikt som 1 man och 1 kvinna i både Americano och Mexicano (inklusive alla varianter och finaler), och spelare med angivet kön kan inte flyttas till gruppen för motsatt kön.",
          "Vid verkliga nödfall under turneringen kan arrangören slå på ett engångsundantag för valfritt kön vid ett enskilt byte; spärren mot två banor samtidigt gäller fortfarande och varje undantag loggas.",
          "Enskilda spelares kön visas inte på offentliga sidor eller på TV. Om ingen grupp tar emot en spelare förblir spelaren otilldelad med en förklaring. Ogiltiga fasta lag i Mixed-grupper avvisas och varje nödsättning gäller endast den registrerade spelaren."
        ]
      },
      "ht": {
        "title": "Kategori sèks pa gwoup ak Miks strik",
        "items": [
          "Chak gwoup gen de kaz pou tcheke kounye a, Fi ak Gason, ak yon ti eksplikasyon. Si ou pa chwazi anyen, tout moun ka jwe; yon sèl kaz pèmèt sèlman sèks sa a; tou de kaz yo kreye yon gwoup Miks. Kategori a parèt ant paranèz apre non gwoup la sèlman nan affichage. Bouton M/F sou jwè yo parèt sèlman lè omwen yon gwoup itilize yon kategori sèks.",
          "Nan gwoup Miks yo, pè yo fòme strikteman ak 1 gason ak 1 fi nan Americano ak Mexicano (ansanm ak tout varyant ak final yo), epi ou pa ka deplase yon jwè ki gen sèks li defini nan gwoup sèks opoze a.",
          "Pou vrè ijans pandan tounwa a, òganizatè a ka aktive yon eksepsyon pou yon sèl ranplasman pou pèmèt nenpòt sèks; règ kont jwe sou de teren an menm tan rete aktif epi chak eksepsyon anrejistre nan jounal la.",
          "Sèks chak jwè pa parèt sou paj piblik yo ni sou televizyon. Si pa gen okenn gwoup ki aksepte yon jwè, li rete san gwoup ak yon avètisman. Ekip fiks ki pa valab nan gwoup Miks yo rejte, epi chak ranplasman ijans valab sèlman pou jwè ki anrejistre a."
        ]
      }
    }
  },
  {
    "id": "expanded-group-colors",
    "version": "0.13.21",
    "date": "02.01.2027",
    "kind": "feature",
    "text": {
      "en": {
        "title": "More distinct group colors",
        "items": [
          "The color picker now offers 24 main colors with dark, easy-to-read badge text. All previous colors remain available unchanged.",
          "A number on a color shows which other group already uses it. You can still choose the same color for several groups.",
          "New groups automatically receive colors that are easier to tell apart."
        ]
      },
      "de": {
        "title": "Mehr und besser unterscheidbare Gruppenfarben",
        "items": [
          "Die Farbauswahl bietet jetzt 24 Hauptfarben mit dunklem, gut lesbarem Text auf den Gruppenabzeichen. Alle bisherigen Farben bleiben unverändert verfügbar.",
          "Eine Nummer auf einer Farbe zeigt, welche andere Gruppe sie bereits verwendet. Mehrere Gruppen können weiterhin dieselbe Farbe erhalten.",
          "Neue Gruppen erhalten automatisch Farben, die sich leichter voneinander unterscheiden lassen."
        ]
      },
      "pt-BR": {
        "title": "Mais cores distintas para os grupos",
        "items": [
          "O seletor de cores agora oferece 24 cores principais com texto escuro e fácil de ler nas etiquetas. Todas as cores anteriores continuam disponíveis sem alterações.",
          "Um número em uma cor mostra qual outro grupo já a utiliza. Você ainda pode escolher a mesma cor para vários grupos.",
          "Novos grupos recebem automaticamente cores mais fáceis de distinguir."
        ]
      },
      "es": {
        "title": "Más colores distintos para los grupos",
        "items": [
          "El selector de colores ahora ofrece 24 colores principales con texto oscuro y fácil de leer en las etiquetas. Todos los colores anteriores siguen disponibles sin cambios.",
          "Un número en un color muestra qué otro grupo ya lo utiliza. Aún puedes elegir el mismo color para varios grupos.",
          "Los nuevos grupos reciben automáticamente colores más fáciles de distinguir."
        ]
      },
      "fr": {
        "title": "Des couleurs de groupe plus nombreuses et distinctes",
        "items": [
          "Le sélecteur propose maintenant 24 couleurs principales avec un texte sombre et lisible sur les badges. Toutes les couleurs précédentes restent disponibles sans modification.",
          "Un numéro sur une couleur indique quel autre groupe l’utilise déjà. Vous pouvez toujours choisir la même couleur pour plusieurs groupes.",
          "Les nouveaux groupes reçoivent automatiquement des couleurs plus faciles à distinguer."
        ]
      },
      "it": {
        "title": "Più colori distinti per i gruppi",
        "items": [
          "Il selettore ora offre 24 colori principali con testo scuro e leggibile sulle etichette. Tutti i colori precedenti rimangono disponibili senza modifiche.",
          "Un numero su un colore indica quale altro gruppo lo utilizza già. Puoi comunque scegliere lo stesso colore per più gruppi.",
          "I nuovi gruppi ricevono automaticamente colori più facili da distinguere."
        ]
      },
      "nl": {
        "title": "Meer en beter te onderscheiden groepskleuren",
        "items": [
          "De kleurenkiezer biedt nu 24 hoofdkleuren met donkere, goed leesbare tekst op de labels. Alle vorige kleuren blijven ongewijzigd beschikbaar.",
          "Een nummer op een kleur toont welke andere groep deze al gebruikt. Je kunt nog steeds dezelfde kleur voor meerdere groepen kiezen.",
          "Nieuwe groepen krijgen automatisch kleuren die gemakkelijker van elkaar te onderscheiden zijn."
        ]
      },
      "pl": {
        "title": "Więcej wyraźnie różnych kolorów grup",
        "items": [
          "Selektor kolorów oferuje teraz 24 główne kolory z ciemnym, czytelnym tekstem na etykietach. Wszystkie poprzednie kolory pozostają dostępne bez zmian.",
          "Numer na kolorze wskazuje, która inna grupa już go używa. Nadal można wybrać ten sam kolor dla kilku grup.",
          "Nowe grupy automatycznie otrzymują kolory, które łatwiej od siebie odróżnić."
        ]
      },
      "ru": {
        "title": "Больше хорошо различимых цветов групп",
        "items": [
          "Теперь доступно 24 основных цвета с тёмным, хорошо читаемым текстом на метках. Все предыдущие цвета остаются доступны без изменений.",
          "Цифра на цвете показывает, какая другая группа уже его использует. По-прежнему можно выбрать один цвет для нескольких групп.",
          "Новые группы автоматически получают цвета, которые легче отличить друг от друга."
        ]
      },
      "sv": {
        "title": "Fler och tydligare gruppfärger",
        "items": [
          "Färgväljaren har nu 24 huvudfärger med mörk, lättläst text på etiketter. Alla tidigare färger finns kvar oförändrade.",
          "En siffra på en färg visar vilken annan grupp som redan använder den. Du kan fortfarande välja samma färg för flera grupper.",
          "Nya grupper får automatiskt färger som är lättare att skilja åt."
        ]
      },
      "ht": {
        "title": "Plis koulè diferan pou gwoup yo",
        "items": [
          "Chwa koulè a kounye a gen 24 koulè prensipal ak tèks fonse ki fasil pou li sou etikèt yo. Tout koulè anvan yo rete disponib san chanjman.",
          "Yon nimewo sou yon koulè montre ki lòt gwoup ki deja itilize l. Ou toujou ka chwazi menm koulè a pou plizyè gwoup.",
          "Nouvo gwoup yo resevwa otomatikman koulè ki pi fasil pou distenge."
        ]
      }
    }
  },
  {
    "id": "override-log-privacy",
    "version": "0.13.20",
    "date": "01.01.2027",
    "kind": "tech",
    "text": {
      "pt-BR": {
        "title": "Privacidade do registro de exceções",
        "items": [
          "O registro das exceções à regra de pausa entre grupos, incluindo o nome do organizador, não aparece mais na visualização pública do torneio. Ele continua visível apenas para o organizador.",
          "O registro salvo no servidor só recebe novas entradas. Uma publicação não pode mais apagar nem alterar entradas existentes."
        ]
      },
      "de": {
        "title": "Datenschutz des Ausnahme-Protokolls",
        "items": [
          "Das Protokoll der Ausnahmen von der Pausenregel zwischen Gruppen, einschliesslich des Namens des Organisators, erscheint nicht mehr in der öffentlichen Turnieransicht. Es bleibt nur für den Organisator sichtbar.",
          "Das gespeicherte Protokoll auf dem Server wird nur noch ergänzt. Eine Veröffentlichung kann bestehende Einträge nicht mehr löschen oder ändern."
        ]
      },
      "en": {
        "title": "Privacy of the override log",
        "items": [
          "The log of overrides of the rest rule between groups, including the organizer's name, is no longer included in the public tournament view. It stays visible to the organizer only.",
          "The stored log on the server is now append-only. A publish can no longer erase or change existing entries."
        ]
      },
      "es": {
        "title": "Privacidad del registro de excepciones",
        "items": [
          "El registro de las excepciones a la regla de pausa entre grupos, incluido el nombre del organizador, ya no aparece en la vista pública del torneo. Solo sigue visible para el organizador.",
          "El registro guardado en el servidor ahora solo admite nuevas entradas. Una publicación ya no puede borrar ni modificar entradas existentes."
        ]
      },
      "fr": {
        "title": "Confidentialité du journal des exceptions",
        "items": [
          "Le journal des exceptions à la règle de pause entre groupes, y compris le nom de l'organisateur, n'apparaît plus dans la vue publique du tournoi. Il reste visible uniquement pour l'organisateur.",
          "Le journal enregistré sur le serveur ne fait plus qu'ajouter des entrées. Une publication ne peut plus effacer ni modifier les entrées existantes."
        ]
      },
      "it": {
        "title": "Riservatezza del registro delle eccezioni",
        "items": [
          "Il registro delle eccezioni alla regola di pausa tra gruppi, compreso il nome dell'organizzatore, non compare più nella vista pubblica del torneo. Resta visibile solo all'organizzatore.",
          "Il registro salvato sul server ora accetta solo nuove voci. Una pubblicazione non può più cancellare o modificare le voci esistenti."
        ]
      },
      "nl": {
        "title": "Privacy van het uitzonderingenlogboek",
        "items": [
          "Het logboek van uitzonderingen op de pauzeregel tussen groepen, inclusief de naam van de organisator, staat niet meer in de openbare toernooiweergave. Het blijft alleen zichtbaar voor de organisator.",
          "Het opgeslagen logboek op de server wordt alleen nog aangevuld. Een publicatie kan bestaande vermeldingen niet meer wissen of wijzigen."
        ]
      },
      "pl": {
        "title": "Prywatność dziennika wyjątków",
        "items": [
          "Dziennik wyjątków od zasady przerwy między grupami, wraz z nazwiskiem organizatora, nie pojawia się już w publicznym widoku turnieju. Pozostaje widoczny tylko dla organizatora.",
          "Dziennik zapisany na serwerze jest teraz tylko uzupełniany. Publikacja nie może już usunąć ani zmienić istniejących wpisów."
        ]
      },
      "ru": {
        "title": "Конфиденциальность журнала исключений",
        "items": [
          "Журнал исключений из правила паузы между группами, включая имя организатора, больше не отображается в публичном представлении турнира. Он остаётся видимым только организатору.",
          "Сохранённый на сервере журнал теперь только дополняется. Публикация больше не может удалить или изменить существующие записи."
        ]
      },
      "sv": {
        "title": "Sekretess för undantagsloggen",
        "items": [
          "Loggen över undantag från pausregeln mellan grupper, inklusive organisatörens namn, visas inte längre i den offentliga turneringsvyn. Den syns bara för organisatören.",
          "Den sparade loggen på servern fylls nu bara på. En publicering kan inte längre radera eller ändra befintliga poster."
        ]
      },
      "ht": {
        "title": "Konfidansyalite jounal eksepsyon yo",
        "items": [
          "Jounal eksepsyon yo pou règ poz ant gwoup yo, ansanm ak non òganizatè a, pa parèt ankò nan vi piblik tounwa a. Se sèlman òganizatè a ki ka wè l.",
          "Jounal ki sove sou sèvè a sèlman ajoute nouvo antre kounye a. Yon piblikasyon pa ka efase ni chanje antre ki deja egziste ankò."
        ]
      }
    }
  },
  {
    "id": "multi-group-players",
    "version": "0.13.19",
    "date": "01.01.2027",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Jogador em vários grupos",
        "items": [
          "Na configuração do torneio, o menu de um jogador agora se chama «Grupos de …» e permite marcar vários grupos. Toque em um grupo para ativá-lo ou desativá-lo; «Aplicar» salva a seleção e «Cancelar» ou o X descartam as alterações.",
          "Pelo menos um grupo precisa continuar marcado. Quem joga em vários grupos nunca fica em duas partidas não terminadas ao mesmo tempo, nem por substituição ou ao reabrir uma partida, e entre partidas de grupos diferentes pelo menos uma outra partida realmente jogada precisa terminar antes, na ordem real em que as partidas terminam. Se essa pausa faltar e nada mais puder avançar, o organizador pode iniciar a rodada ou fazer a substituição mesmo assim, após um aviso; cada exceção fica registrada com nome e horário. Essa exceção nunca permite duas quadras ao mesmo tempo."
        ]
      },
      "de": {
        "title": "Spieler in mehreren Gruppen",
        "items": [
          "Im Turnier-Setup heisst das Menü eines Spielers jetzt «Gruppen für …» und erlaubt mehrere Gruppen. Antippen aktiviert oder deaktiviert eine Gruppe; «Übernehmen» speichert die Auswahl, «Abbrechen» oder das X verwerfen die Änderungen.",
          "Mindestens eine Gruppe muss markiert bleiben. Wer in mehreren Gruppen spielt, ist nie gleichzeitig in zwei unbeendeten Spielen, auch nicht durch eine Einwechslung oder das Wiederöffnen eines Spiels, und zwischen Spielen in verschiedenen Gruppen muss zuerst mindestens ein anderes wirklich gespieltes Spiel beendet sein, in der tatsächlichen Reihenfolge der Spielenden. Fehlt diese Pause und kann sonst nichts weitergehen, kann der Organisator die Runde oder die Einwechslung nach einer Warnung trotzdem starten; jede Ausnahme wird mit Name und Uhrzeit protokolliert. Zwei Plätze gleichzeitig erlaubt auch diese Ausnahme nie."
        ]
      },
      "en": {
        "title": "Players in several groups",
        "items": [
          "In tournament setup, a player's menu is now called «Groups for …» and allows several groups. Tapping a group turns it on or off; «Apply» saves the selection, while «Cancel» or the X discards the changes.",
          "At least one group must stay selected. A person who plays in several groups is never in two unfinished matches at the same time, not even through a substitution or by reopening a match, and between matches in different groups at least one other actually played match must finish first, in the real order in which matches finish. If that rest break is missing and nothing else can progress, the organizer can start the round or make the substitution anyway after a warning; every override is logged with name and time. The override never allows two courts at the same time."
        ]
      },
      "es": {
        "title": "Jugador en varios grupos",
        "items": [
          "En la configuración del torneo, el menú de un jugador ahora se llama «Grupos de …» y permite marcar varios grupos. Tocar un grupo lo activa o desactiva; «Aplicar» guarda la selección y «Cancelar» o la X descartan los cambios.",
          "Al menos un grupo debe seguir marcado. Quien juega en varios grupos nunca está en dos partidos sin terminar al mismo tiempo, tampoco por una sustitución o al reabrir un partido, y entre partidos de grupos distintos primero debe terminar al menos otro partido realmente jugado, en el orden real en que terminan los partidos. Si falta ese descanso y nada más puede avanzar, el organizador puede iniciar la ronda o hacer la sustitución de todos modos tras una advertencia; cada excepción queda registrada con nombre y hora. Esa excepción nunca permite dos pistas al mismo tiempo."
        ]
      },
      "fr": {
        "title": "Joueur dans plusieurs groupes",
        "items": [
          "Dans la configuration du tournoi, le menu d’un joueur s’appelle désormais « Groupes de … » et permet de cocher plusieurs groupes. Toucher un groupe l’active ou le désactive ; « Appliquer » enregistre la sélection, tandis que « Annuler » ou le X abandonnent les modifications.",
          "Au moins un groupe doit rester coché. Une personne qui joue dans plusieurs groupes n’est jamais dans deux matchs non terminés en même temps, même par un remplacement ou en rouvrant un match, et entre des matchs de groupes différents, au moins un autre match réellement joué doit d’abord se terminer, dans l’ordre réel des fins de match. Si ce repos manque et que rien d’autre ne peut avancer, l’organisateur peut lancer la ronde ou effectuer le remplacement quand même après un avertissement ; chaque exception est enregistrée avec le nom et l’heure. Cette exception n’autorise jamais deux terrains en même temps."
        ]
      },
      "it": {
        "title": "Giocatore in più gruppi",
        "items": [
          "Nella configurazione del torneo, il menu di un giocatore ora si chiama «Gruppi di …» e consente di selezionare più gruppi. Toccando un gruppo lo si attiva o disattiva; «Applica» salva la selezione, mentre «Annulla» o la X annullano le modifiche.",
          "Almeno un gruppo deve restare selezionato. Chi gioca in più gruppi non è mai in due partite non terminate contemporaneamente, nemmeno per una sostituzione o riaprendo una partita, e tra partite di gruppi diversi deve prima terminare almeno un’altra partita realmente giocata, nell’ordine reale in cui le partite finiscono. Se manca quella pausa e nient’altro può proseguire, l’organizzatore può avviare il turno o effettuare la sostituzione comunque dopo un avviso; ogni eccezione viene registrata con nome e ora. Questa eccezione non consente mai due campi contemporaneamente."
        ]
      },
      "nl": {
        "title": "Speler in meerdere groepen",
        "items": [
          "Bij het instellen van een toernooi heet het menu van een speler nu «Groepen voor …» en kun je meerdere groepen aanvinken. Tik op een groep om die in of uit te schakelen; «Toepassen» bewaart de selectie, «Annuleren» of het kruisje verwerpt de wijzigingen.",
          "Minstens één groep moet aangevinkt blijven. Wie in meerdere groepen speelt, staat nooit tegelijk in twee niet-afgelopen wedstrijden, ook niet door een vervanging of het heropenen van een wedstrijd, en tussen wedstrijden in verschillende groepen moet eerst minstens één andere echt gespeelde wedstrijd zijn afgelopen, in de werkelijke volgorde waarin wedstrijden aflopen. Ontbreekt die rust en kan verder niets doorgaan, dan kan de organisator de ronde of de vervanging na een waarschuwing toch starten; elke uitzondering wordt vastgelegd met naam en tijd. Twee banen tegelijk staat ook deze uitzondering nooit toe."
        ]
      },
      "pl": {
        "title": "Gracz w kilku grupach",
        "items": [
          "W ustawieniach turnieju menu gracza nazywa się teraz «Grupy dla …» i pozwala zaznaczyć kilka grup. Dotknięcie grupy włącza ją lub wyłącza; «Zastosuj» zapisuje wybór, a «Anuluj» lub X odrzuca zmiany.",
          "Co najmniej jedna grupa musi pozostać zaznaczona. Osoba grająca w kilku grupach nigdy nie jest jednocześnie w dwóch niezakończonych meczach, także przez zmianę lub ponowne otwarcie meczu, a między meczami w różnych grupach najpierw musi zakończyć się co najmniej jeden inny rzeczywiście rozegrany mecz, w rzeczywistej kolejności kończenia meczów. Jeśli tej przerwy brakuje i nic innego nie może być kontynuowane, organizator może po ostrzeżeniu mimo to rozpocząć rundę lub dokonać zmiany; każdy taki wyjątek jest zapisywany z imieniem i godziną. Wyjątek nigdy nie pozwala na grę na dwóch kortach jednocześnie."
        ]
      },
      "ru": {
        "title": "Игрок в нескольких группах",
        "items": [
          "В настройке турнира меню игрока теперь называется «Группы для …» и позволяет отметить несколько групп. Нажатие включает или выключает группу; «Применить» сохраняет выбор, а «Отмена» или крестик отменяют изменения.",
          "Хотя бы одна группа должна оставаться отмеченной. Человек, играющий в нескольких группах, никогда не находится одновременно в двух незавершённых матчах, в том числе из-за замены или повторного открытия матча, а между матчами в разных группах сначала должен завершиться хотя бы один другой действительно сыгранный матч, в реальном порядке завершения матчей. Если этого отдыха нет и больше ничего не может продолжиться, организатор может после предупреждения всё равно начать раунд или сделать замену; каждое такое исключение записывается с именем и временем. Это исключение никогда не разрешает играть на двух кортах одновременно."
        ]
      },
      "sv": {
        "title": "Spelare i flera grupper",
        "items": [
          "I turneringsinställningarna heter en spelares meny nu «Grupper för …» och låter dig markera flera grupper. Tryck på en grupp för att slå på eller av den; «Tillämpa» sparar valet, medan «Avbryt» eller krysset förkastar ändringarna.",
          "Minst en grupp måste förbli markerad. Den som spelar i flera grupper är aldrig i två oavslutade matcher samtidigt, inte heller genom ett byte eller genom att en match öppnas igen, och mellan matcher i olika grupper måste först minst en annan faktiskt spelad match ha avslutats, i den verkliga ordning som matcherna avslutas. Om den vilan saknas och inget annat kan fortsätta kan organisatören efter en varning ändå starta omgången eller göra bytet; varje sådant undantag loggas med namn och tid. Undantaget tillåter aldrig två banor samtidigt."
        ]
      },
      "ht": {
        "title": "Jwè nan plizyè gwoup",
        "items": [
          "Nan konfigirasyon tounwa a, meni yon jwè rele kounye a «Gwoup pou …» epi li pèmèt chwazi plizyè gwoup. Peze yon gwoup pou aktive oswa dezaktive li; «Aplike» anrejistre chwa a, «Anile» oswa X la anile chanjman yo.",
          "Omwen yon gwoup dwe rete make. Yon moun ki jwe nan plizyè gwoup pa janm nan de match ki poko fini an menm tan, menm pa yon ranplasman oswa lè yo louvri yon match ankò, epi ant match nan diferan gwoup, omwen yon lòt match ki jwe toutbon dwe fini anvan, nan lòd reyèl match yo fini. Si repo sa a manke epi pa gen anyen lòt ki ka kontinye, òganizatè a ka kòmanse tou a oswa fè ranplasman an kanmenm apre yon avètisman; chak eksepsyon anrejistre ak non ak lè. Eksepsyon sa a pa janm pèmèt de teren an menm tan."
        ]
      }
    }
  },
  {
    "id": "unified-tournament-day-fields",
    "version": "0.13.18",
    "date": "01.01.2027",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Disposição uniforme das datas e horários",
        "items": [
          "Na configuração do torneio, todos os dias agora exibem a data em uma linha própria e, logo abaixo, o horário de início e o horário final opcional lado a lado."
        ]
      },
      "de": {
        "title": "Einheitliche Anordnung von Datum und Zeiten",
        "items": [
          "Im Turnier-Setup steht jetzt bei jedem Turniertag das Datum in einer eigenen Zeile. Darunter befinden sich die Startzeit und die optionale Endzeit nebeneinander."
        ]
      },
      "en": {
        "title": "Consistent layout for tournament dates and times",
        "items": [
          "In tournament setup, every day now shows the date on its own row, with the start time and optional end time side by side on the row below."
        ]
      },
      "es": {
        "title": "Disposición uniforme de fechas y horarios",
        "items": [
          "En la configuración del torneo, cada día muestra ahora la fecha en una fila propia y, debajo, la hora de inicio y la hora de finalización opcional una junto a otra."
        ]
      },
      "fr": {
        "title": "Disposition uniforme des dates et des horaires",
        "items": [
          "Dans la configuration du tournoi, chaque jour affiche désormais la date sur une ligne distincte, puis l’heure de début et l’heure de fin facultative côte à côte sur la ligne suivante."
        ]
      },
      "it": {
        "title": "Disposizione uniforme di date e orari",
        "items": [
          "Nella configurazione del torneo, ogni giorno mostra ora la data su una riga dedicata e, nella riga sottostante, l’ora di inizio e l’ora di fine facoltativa una accanto all’altra."
        ]
      },
      "nl": {
        "title": "Uniforme indeling van datums en tijden",
        "items": [
          "Bij het instellen van een toernooi staat de datum voor elke dag nu op een eigen regel, met daaronder de starttijd en de optionele eindtijd naast elkaar."
        ]
      },
      "pl": {
        "title": "Jednolity układ dat i godzin",
        "items": [
          "W ustawieniach turnieju data każdego dnia zajmuje teraz osobny wiersz, a poniżej obok siebie znajdują się godzina rozpoczęcia i opcjonalna godzina zakończenia."
        ]
      },
      "ru": {
        "title": "Единое расположение дат и времени",
        "items": [
          "В настройках турнира дата каждого дня теперь отображается в отдельной строке, а ниже рядом расположены время начала и необязательное время окончания."
        ]
      },
      "sv": {
        "title": "Enhetlig placering av datum och tider",
        "items": [
          "När du skapar en turnering visas nu datumet för varje dag på en egen rad, med starttiden och den valfria sluttiden bredvid varandra på raden under."
        ]
      },
      "ht": {
        "title": "Menm dispozisyon pou dat ak lè yo",
        "items": [
          "Nan konfigirasyon tounwa a, chak jou kounye a montre dat la sou yon liy apa, epi lè kòmansman an ak lè fini an, ki opsyonèl, parèt yonn akote lòt sou liy ki anba a."
        ]
      }
    }
  },
  {
    "id": "multi-day-tournaments",
    "version": "0.13.17",
    "date": "30.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Torneios de vários dias com duplas fixas e classificação acumulada",
        "items": [
          "Na configuração do torneio, agora é possível adicionar dias extras (Dia 2, Dia 3, ...) com data, horário de início e horário final opcional para eventos de fim de semana ou ligas curtas.",
          "As duplas fixas (Team Americano e Team Mexicano) permanecem inalteradas em todos os dias, as rodadas são distribuídas nas janelas de horário exibindo o dia previsto e o horário aproximado, e os flyers e gráficos de resultados 9:16 mostram o intervalo de datas.",
          "A visão ao vivo, o link público (/t/:slug), a prévia antes do início e o modo TV (/tv/:slug) mostram o dia atual e a classificação geral acumulada, com opção de alternar a tabela por dia individual (Geral, Dia 1, Dia 2, ...)."
        ]
      },
      "de": {
        "title": "Mehrtägige Turniere mit festen Teams und Gesamtwertung",
        "items": [
          "Im Turnier-Setup lassen sich jetzt weitere Turniertage (Tag 2, Tag 3, ...) mit eigenem Datum, Startzeit und optionaler Endzeit für Wochenend- oder Mehrtagesturniere anlegen.",
          "Feste Teams (Team Americano und Team Mexicano) bleiben über alle Tage erhalten, Runden werden auf die Tages-Zeitfenster verteilt und zeigen den geplanten Tag samt ungefährer Startzeit, und Flyer sowie 9:16-Ergebnisgrafiken zeigen den Datumsbereich.",
          "Live-Ansicht, Zuschauer-Link (/t/:slug), Vorab-Vorschau und TV-Modus (/tv/:slug) zeigen den aktuellen Turniertag und die Gesamtwertung über alle Tage; in der Tabelle lässt sich optional auch die Tageswertung (Gesamt, Tag 1, Tag 2, ...) auswählen."
        ]
      },
      "en": {
        "title": "Multi-day tournaments with persistent teams and cumulative standings",
        "items": [
          "Setup now lets organizers add extra tournament days (Day 2, Day 3, ...) with individual dates, start times, and optional end times for weekend events or short leagues.",
          "Fixed teams (Team Americano and Team Mexicano) persist across every day, rounds are scheduled across day time windows showing planned day and approximate start time, and flyers plus 9:16 results graphics display the full date range.",
          "Live view, spectator link (/t/:slug), pre-start preview, and Club TV mode (/tv/:slug) show the current day and cumulative overall standings, with optional per-day standings filters (Overall, Day 1, Day 2, ...)."
        ]
      },
      "es": {
        "title": "Torneos de varios días con parejas fijas y clasificación acumulada",
        "items": [
          "En la configuración del torneo ahora se pueden añadir días adicionales (Día 2, Día 3, ...) con su propia fecha, hora de inicio y hora de cierre opcional para torneos de fin de semana.",
          "Las parejas fijas (Team Americano y Team Mexicano) se mantienen intactas todos los días, las rondas se reparten en las franjas horarias mostrando el día previsto y la hora aproximada, y los flyers y gráficos 9:16 muestran el rango de fechas.",
          "La vista en vivo, el enlace público (/t/:slug), la vista previa inicial y el modo TV (/tv/:slug) muestran el día actual y la clasificación general acumulada, con filtros opcionales por día (General, Día 1, Día 2, ...)."
        ]
      },
      "fr": {
        "title": "Tournois sur plusieurs jours avec équipes fixes et classement cumulé",
        "items": [
          "La configuration permet désormais d'ajouter des jours supplémentaires (Jour 2, Jour 3, ...) avec date, heure de début et heure de fin optionnelle pour les tournois sur un week-end.",
          "Les équipes fixes (Team Americano et Team Mexicano) restent identiques tous les jours, les tours sont répartis sur les créneaux horaires avec le jour et l'heure estimée, et les flyers ainsi que les visuels 9:16 affichent la plage de dates.",
          "La vue en direct, le lien spectateurs (/t/:slug), l'aperçu avant départ et le mode TV (/tv/:slug) indiquent le jour en cours et le classement général cumulé, avec un filtre optionnel par journée (Général, Jour 1, Jour 2, ...)."
        ]
      },
      "it": {
        "title": "Tornei su più giorni con coppie fisse e classifica cumulativa",
        "items": [
          "Nel setup del torneo ora è possibile aggiungere giorni extra (Giorno 2, Giorno 3, ...) con data, orario di inizio e orario di fine opzionale per tornei del fine settimana.",
          "Le coppie fisse (Team Americano e Team Mexicano) restano invariate in tutti i giorni, i turni vengono distribuiti nelle fasce orarie mostrando giorno previsto e orario indicativo, e volantini e grafiche 9:16 mostrano l'intervallo di date.",
          "Vista live, link spettatori (/t/:slug), anteprima pre-inizio e modalità TV (/tv/:slug) mostrano il giorno corrente e la classifica generale cumulativa, con filtri opzionali per singolo giorno (Generale, Giorno 1, Giorno 2, ...)."
        ]
      },
      "nl": {
        "title": "Meerdaagse toernooien met vaste teams en cumulatieve stand",
        "items": [
          "In de toernooi-instellingen kun je nu extra toernooidagen toevoegen (Dag 2, Dag 3, ...) met eigen datum, starttijd en optionele eindtijd voor weekendtoernooien.",
          "Vaste teams (Team Americano en Team Mexicano) blijven alle dagen behouden, rondes worden over de tijdvakken verdeeld met geplande dag en richttijd, en flyers plus 9:16-uitslagafbeeldingen tonen het datumbereik.",
          "Live-weergave, publiekslink (/t/:slug), voorvertoning en TV-modus (/tv/:slug) tonen de huidige dag en de cumulatieve totaalstand, met optionele dagfilters (Totaal, Dag 1, Dag 2, ...)."
        ]
      },
      "pl": {
        "title": "Turnieje wielodniowe ze stałymi parami i łączną tabelą",
        "items": [
          "W konfiguracji turnieju można teraz dodać kolejne dni (Dzień 2, Dzień 3, ...) z własną datą, godziną startu i opcjonalną godziną zakończenia na turnieje weekendowe.",
          "Stałe pary (Team Americano i Team Mexicano) obowiązują przez wszystkie dni, rundy są rozkładane w oknach czasowych z planowanym dniem i przybliżoną godziną, a ulotki i grafiki wyników 9:16 pokazują zakres dat.",
          "Widok na żywo, link widza (/t/:slug), podgląd przed startem i tryb TV (/tv/:slug) pokazują bieżący dzień i łączną klasyfikację ogólną, z opcjonalnym filtrem na poszczególne dni (Ogółem, Dzień 1, Dzień 2, ...)."
        ]
      },
      "ru": {
        "title": "Многодневные турниры с постоянными парами и общим зачётом",
        "items": [
          "В настройках турнира теперь можно добавить дополнительные дни (День 2, День 3, ...) с отдельной датой, временем начала и необязательным временем окончания для турниров выходного дня.",
          "Постоянные пары (Team Americano и Team Mexicano) сохраняются на все дни, раунды распределяются по временным окнам с указанием дня и примерного времени, а флаеры и графика итогов 9:16 показывают диапазон дат.",
          "Экран лайва, ссылка для зрителей (/t/:slug), превью до старта и режим ТВ (/tv/:slug) показывают текущий день и общую таблицу за все дни с возможностью переключить фильтр по дням (Всего, День 1, День 2, ...)."
        ]
      },
      "sv": {
        "title": "Flerdagarsturneringar med fasta lag och sammanlagd tabell",
        "items": [
          "I turneringsinställningarna kan arrangörer nu lägga till extra turneringsdagar (Dag 2, Dag 3, ...) med eget datum, starttid och valfri sluttid för helgturneringar.",
          "Fasta lag (Team Americano och Team Mexicano) behålls under alla dagar, rundor schemaläggs över dagarnas tidsfönster med planerad dag och ungefärlig starttid, och affischer samt 9:16-resultatgrafik visar hela datumintervallet.",
          "Livevyn, publiklänken (/t/:slug), förhandsvisningen och TV-läget (/tv/:slug) visar aktuell dag och den sammanlagda totalställningen, med valfritt dagfilter i tabellen (Totalt, Dag 1, Dag 2, ...)."
        ]
      },
      "ht": {
        "title": "Tounwa plizyè jou ak ekip fiks epi klasman kimilatif",
        "items": [
          "Nan konfigirasyon tounwa a, ou kapab ajoute plis jou kounye a (Jou 2, Jou 3, ...) ak pwòp dat yo, lè kòmansman yo ak lè fen opsyonèl pou tounwa wikenn.",
          "Ekip fiks yo (Team Americano ak Team Mexicano) rete menm jan pou tout jou yo, wonn yo planifye nan chak peryòd lè ak jou ak lè apwoksimatif yo, epi afich ak grafik rezilta 9:16 yo montre tout dat yo.",
          "Paj an dirèk la, lyen espektatè a (/t/:slug), apèsi anvan demaraj la ak mòd TV a (/tv/:slug) montre jou aktyèl la ak klasman jeneral la, ak opsyon pou filtre tablo a pa jou (Total, Jou 1, Jou 2, ...)."
        ]
      }
    }
  },
  {
    "id": "club-and-tournament-sponsors",
    "version": "0.13.16",
    "date": "29.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Patrocinadores do clube e do torneio no link público, modo TV e flyer",
        "items": [
          "Nova gestão de patrocinadores do clube no menu e controles por torneio na configuração: ative ou oculte cada patrocinador com um clique ou adicione apoio exclusivo de uma etapa.",
          "Na página pública (/t/:slug), os patrocinadores ativos aparecem discretamente no rodapé abaixo da tabela e das fotos; no modo TV (/tv/:slug), uma faixa fixa estreita exibe os logos e um QR Code local opcional sem cobrir placares.",
          "Todos os sete modelos de flyer incluem automaticamente a linha «Patrocínio / Apoio» no rodapé sem conflito com o QR Code, com opção de desativar para uma exportação."
        ]
      },
      "de": {
        "title": "Club- und Turnier-Sponsoren auf Zuschauer-Link, TV-Modus und Flyer",
        "items": [
          "Neue Club-Sponsorenverwaltung im Menü sowie Turnier-Steuerung im Setup: jeden Sponsor mit einem Klick ein- oder ausblenden oder einen eigenen Turnier-Sponsor ergänzen.",
          "Auf dem Zuschauer-Link (/t/:slug) erscheinen aktive Sponsoren ruhig ganz unten unter Tabelle und Fotos; im TV-Modus (/tv/:slug) zeigt ein schmaler Footer Logos und optional einen lokalen QR-Code, ohne Spielstände zu verdecken.",
          "Alle sieben Flyer-Vorlagen zeigen aktive Sponsoren automatisch in der Fusszeile ohne Kollision mit dem QR-Code; bei Bedarf lässt sich die Zeile für einen Export deaktivieren."
        ]
      },
      "en": {
        "title": "Club and tournament sponsors on the spectator link, TV mode, and flyer",
        "items": [
          "New club sponsors management page in the menu plus per-tournament Setup controls: enable or hide any sponsor with one click or add a tournament-specific partner.",
          "Active sponsors appear quietly at the bottom of the spectator link (/t/:slug) below standings and photos, and in a narrow fixed footer in TV mode (/tv/:slug) with an optional locally generated QR code without covering scores.",
          "All seven flyer templates automatically include the active sponsors row at the bottom clear of the QR code, with an optional toggle to omit them for a single export."
        ]
      },
      "es": {
        "title": "Patrocinadores del club y del torneo en el enlace público, modo TV y flyer",
        "items": [
          "Nueva página de gestión de patrocinadores del club en el menú y controles por torneo en la configuración: activa u oculta cada patrocinador con un clic o añade apoyo exclusivo de una etapa.",
          "En el enlace público (/t/:slug), los patrocinadores activos aparecen discretamente al final debajo de la tabla y las fotos; en modo TV (/tv/:slug), un pie fijo estrecho muestra logos y un código QR local opcional sin tapar marcadores.",
          "Las siete plantillas de flyer incluyen automáticamente la fila «Patrocinio / Apoyo» al pie sin chocar con el código QR, con opción de desactivarla en una exportación."
        ]
      },
      "fr": {
        "title": "Sponsors du club et du tournoi sur le lien spectateurs, le mode TV et le flyer",
        "items": [
          "Nouvelle page de gestion des sponsors du club dans le menu et réglages par tournoi dans la configuration : activez ou masquez chaque sponsor en un clic ou ajoutez un partenaire dédié à l’étape.",
          "Sur le lien spectateurs (/t/:slug), les sponsors actifs s’affichent discrètement tout en bas sous le classement et les photos ; en mode TV (/tv/:slug), un pied de page fixe étroit affiche les logos et un code QR local sans masquer les scores.",
          "Les sept modèles de flyer ajoutent automatiquement la rangée de sponsors en bas sans collision avec le code QR, avec une option pour la désactiver ponctuellement."
        ]
      },
      "it": {
        "title": "Sponsor del club e del torneo su link spettatori, modalità TV e volantino",
        "items": [
          "Nuova pagina di gestione degli sponsor del club nel menu e controlli per torneo nel setup: attiva o nascondi ogni sponsor con un clic oppure aggiungi uno sponsor dedicato alla tappa.",
          "Sul link spettatori (/t/:slug) gli sponsor attivi compaiono in basso sotto classifica e foto; in modalità TV (/tv/:slug) un footer fisso sottile mostra i loghi e un codice QR locale opzionale senza coprire i punteggi.",
          "Tutti e sette i modelli di volantino includono automaticamente la fascia sponsor in basso senza sovrapporsi al QR code, con opzione per escluderla da una singola esportazione."
        ]
      },
      "nl": {
        "title": "Club- en toernooisponsors op publiekslink, TV-modus en flyer",
        "items": [
          "Nieuwe beheerpagina voor clubsponsors in het menu en instellingen per toernooi in de opstelling: toon of verberg elke sponsor met één klik of voeg een toernooisponsor toe.",
          "Op de publiekslink (/t/:slug) staan actieve sponsors rustig onderaan onder stand en foto’s; in de TV-modus (/tv/:slug) toont een smalle vaste voettekst logo’s en optioneel een lokale QR-code zonder standen te bedekken.",
          "Alle zeven de flyer-sjablonen tonen actieve sponsors automatisch onderaan vrij van de QR-code, met een optionele schakelaar om ze voor één export weg te laten."
        ]
      },
      "pl": {
        "title": "Sponsorzy klubu i turnieju w linku widza, trybie TV i na ulotce",
        "items": [
          "Nowa strona zarządzania sponsorami klubu w menu oraz ustawienia per turniej w konfiguracji: włączaj lub ukrywaj sponsorów jednym kliknięciem albo dodaj partnera konkretnego turnieju.",
          "Na stronie widza (/t/:slug) aktywni sponsorzy wyświetlają się spokojnie na dole pod tabelą i zdjęciami; w trybie TV (/tv/:slug) wąska stała stopka pokazuje logotypy i opcjonalny lokalny kod QR bez zasłaniania wyników.",
          "Wszystkie siedem szablonów ulotek automatycznie dodają dolny pasek sponsorów bez kolizji z kodem QR, z opcją wyłączenia dla pojedynczego eksportu."
        ]
      },
      "ru": {
        "title": "Спонсоры клуба и турнира на странице зрителей, в режиме ТВ и на флаере",
        "items": [
          "Новая страница управления спонсорами клуба в меню и настройки для каждого турнира: включайте или скрывайте любого спонсора одним кликом либо добавьте партнёра отдельного этапа.",
          "На странице зрителей (/t/:slug) активные спонсоры спокойно отображаются внизу под таблицей и фото; в режиме ТВ (/tv/:slug) узкая фиксированная полоса показывает логотипы и локальный QR-код, не перекрывая счёт.",
          "Все семь шаблонов флаера автоматически добавляют нижнюю строку спонсоров без пересечения с QR-кодом, с переключателем для отключения на один экспорт."
        ]
      },
      "sv": {
        "title": "Klubb- och turneringssponsorer på publiklänk, TV-läge och affisch",
        "items": [
          "Ny sida för klubbsponsorer i menyn samt inställningar per turnering i setup: visa eller dölj varje sponsor med ett klick eller lägg till en turneringsspecifik partner.",
          "På publiklänken (/t/:slug) visas aktiva sponsorer lugnt längst ned under tabell och foton; i TV-läget (/tv/:slug) visar en smal fast sidfot logotyper och en lokal QR-kod utan att täcka poäng.",
          "Alla sju affischmallarna lägger automatiskt till sponsorraden längst ned utan krock med QR-koden, med en växel för att hoppa över sponsorer vid en enskild export."
        ]
      },
      "ht": {
        "title": "Espònsò klib ak tounwa sou lyen piblik la, mòd TV ak afich la",
        "items": [
          "Nouvo paj jesyon espònsò klib nan meni an ak kontwòl pou chak tounwa nan konfigirasyon an: aktive oswa kache chak espònsò ak yon klik oswa ajoute yon patnè pou etap sa a.",
          "Sou lyen piblik la (/t/:slug), espònsò aktif yo parèt trankil anba klasman an ak foto yo; nan mòd TV (/tv/:slug), yon ba fiks anba a montre logo yo ak yon kòd QR lokal san kache nòt yo.",
          "Tout sèt modèl afich yo ajoute otomatikman liy «Patwonaj / Sipò» anba a san kolizyon ak kòd QR la, ak yon opsyon pou dezaktive l pou yon sèl ekspòtasyon."
        ]
      }
    }
  },
  {
    "id": "flyer-custom-note",
    "version": "0.13.15",
    "date": "29.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Texto personalizado opcional em todos os modelos de flyer",
        "items": [
          "Novo campo de texto livre (até 240 caracteres com quebras de linha preservadas) no gerador de flyers para adicionar informações como inscrição, premiação, ponto de encontro ou confraternização.",
          "Cada um dos sete modelos exibe o texto dentro de um painel integrado ao próprio visual — vidro fosco, moldura editorial ou placas chanfradas em 3D — com quebra automática e sem sobrepor grupos ou QR code."
        ]
      },
      "de": {
        "title": "Optionaler Zusatztext für alle Flyer-Vorlagen",
        "items": [
          "Neues mehrzeiliges Textfeld (bis 240 Zeichen mit erhaltenen Zeilenumbrüchen) im Flyer-Generator für eigene Hinweise wie Startgeld, Preise, Treffpunkt oder BBQ.",
          "Alle sieben Vorlagen stellen den Text im jeweils eigenen Design dar — von Mattglas über Editorial-Linien bis zu abgeschrägten 3D-Plaketten — mit automatischem Umbruch und sauberem Abstand zu Gruppen und QR-Code."
        ]
      },
      "en": {
        "title": "Optional custom text on all flyer templates",
        "items": [
          "Added a multi-line custom text area (up to 240 characters preserving line breaks) to the tournament flyer generator for details such as entry fee, prizes, meeting point, or BBQ.",
          "All seven templates render the note inside a matching styled callout panel — frosted glass, editorial bars, or beveled 3D plaques — with automatic wrapping and zero overlap with groups or the QR card."
        ]
      },
      "es": {
        "title": "Texto personalizado opcional en todas las plantillas de flyer",
        "items": [
          "Nuevo campo de texto multilínea (hasta 240 caracteres conservando saltos de línea) en el generador de flyers para añadir inscripción, premios, punto de encuentro o barbacoa.",
          "Las siete plantillas muestran el texto en un panel acorde a su diseño — vidrio esmerilado, líneas editoriales o placas biseladas en 3D — con ajuste automático y sin solaparse con grupos ni el código QR."
        ]
      },
      "fr": {
        "title": "Texte personnalisé facultatif sur tous les modèles de flyer",
        "items": [
          "Nouveau champ de texte multiligne (jusqu'à 240 caractères en conservant les retours à la ligne) dans le générateur de flyers pour préciser inscription, récompenses, rendez-vous ou barbecue.",
          "Les sept modèles affichent le texte dans un panneau harmonisé à leur style — verre dépoli, filets éditoriaux ou plaques biseautées 3D — avec retour à la ligne automatique et sans chevauchement avec les groupes ou le QR code."
        ]
      },
      "it": {
        "title": "Testo personalizzato opzionale su tutti i modelli di flyer",
        "items": [
          "Nuovo campo di testo multilinea (fino a 240 caratteri mantenendo gli a capo) nel generatore di flyer per aggiungere quota di iscrizione, premi, ritrovo o grigliata.",
          "Tutti e sette i modelli mostrano il testo in un pannello coordinato al proprio stile — vetro satinato, linee editoriali o targhe smussate 3D — con a capo automatico e senza sovrapposizioni con gruppi o codice QR."
        ]
      },
      "nl": {
        "title": "Optionele vrije tekst op alle flyersjablonen",
        "items": [
          "Nieuw tekstvak met meerdere regels (tot 240 tekens met behoud van regelafbrekingen) in de flyergenerator voor inschrijfgeld, prijzen, verzamelpunt of BBQ.",
          "Alle zeven sjablonen tonen de tekst in een bijpassend paneel — matglas, editoriale lijnen of afgeschuinde 3D-plaquettes — met automatische tekstomloop zonder overlap met groepen of de QR-code."
        ]
      },
      "pl": {
        "title": "Opcjonalny własny tekst na wszystkich szablonach ulotek",
        "items": [
          "Nowe wielowierszowe pole tekstowe (do 240 znaków z zachowaniem podziałów wierszy) w generatorze ulotek na wpisowe, nagrody, miejsce zbiórki lub grilla.",
          "Wszystkie siedem szablonów wyświetla tekst w dopasowanym panelu — matowe szkło, linie redakcyjne lub fazowane tabliczki 3D — z automatycznym zawijaniem i bez nachodzenia na grupy ani kod QR."
        ]
      },
      "ru": {
        "title": "Необязательный дополнительный текст на всех шаблонах флаера",
        "items": [
          "В генераторе флаеров появилось многострочное текстовое поле (до 240 символов с сохранением переносов строк) для взноса, призов, места встречи или барбекю.",
          "Все семь шаблонов отображают текст в фирменной панели в своём стиле — матовое стекло, редакционные линии или 3D-плашки — с автопереносом и без перекрытия групп и QR-кода."
        ]
      },
      "sv": {
        "title": "Valfri egen text på alla flyermallar",
        "items": [
          "Nytt flerradigt textfält (upp till 240 tecken med bevarade radbrytningar) i flyergeneratorn för anmälningsavgift, priser, samlingsplats eller grillkväll.",
          "Alla sju mallar visar texten i en panel som matchar mallens stil — frostat glas, redaktionella linjer eller fasade 3D-plaketter — med automatisk radbrytning utan att krocka med grupper eller QR-kod."
        ]
      },
      "ht": {
        "title": "Tèks pèsonalize opsyonèl sou tout modèl flayè yo",
        "items": [
          "Nouvo zòn tèks plizyè liy (jiska 240 karaktè ki kenbe so liy yo) nan jeneratè flayè a pou ajoute frè enskripsyon, pri, pwen rankont oswa babekyou.",
          "Tout sèt modèl yo montre tèks la nan yon panèl ki ale ak pwòp stil yo — vè mat, liy editoryal oswa plak 3D — san li pa janm kouvri gwoup yo ni kòd QR la."
        ]
      }
    }
  },
  {
    "id": "flyer-3d-depth-templates",
    "version": "0.13.14",
    "date": "29.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Três novos modelos de flyer em 3D com mais profundidade",
        "items": [
          "Três novos modelos 9:16 com efeito 3D para o gerador de flyers e o gráfico de resultados: Arena 3D (palco chanfrado com holofotes), Grand Slam (ouro escovado com placas em camadas) e Palm Court (pôr do sol tropical com palmeiras e vidro fosco).",
          "Tipografia extrudada em 3D, painéis flutuantes com borda chanfrada, brilho diagonal, sombras profundas e novos fundos de quadra em alta definição.",
          "Ícone de calendário corrigido e perfeitamente centralizado em todos os sete modelos de flyer."
        ]
      },
      "de": {
        "title": "Drei neue 3D-Flyer-Vorlagen mit mehr Tiefe",
        "items": [
          "Drei neue 9:16-Vorlagen im 3D-Look für Flyer-Generator und Ergebnisgrafik: Arena 3D (abgeschrägte Glasbühne mit Flutlicht), Grand Slam (gebürstetes Gold mit überlappenden Tiefen-Plaketten) und Palm Court (tropischer Sonnenuntergang mit Palmen-Parallax und Mattglas).",
          "Extrudierte 3D-Überschriften, schwebende Kanten-Panels mit Lichtreflexen, weiche Tiefenschatten und drei neue hochauflösende Court-Hintergründe.",
          "Kalender-Symbol in den Datums-Pills korrigiert und in allen sieben Flyer-Vorlagen sauber zentriert."
        ]
      },
      "en": {
        "title": "Three new 3D-depth flyer templates",
        "items": [
          "Added three new 9:16 3D-depth templates for both the tournament flyer generator and the results graphic: Arena 3D (chamfered glass stage with floodlights), Grand Slam (brushed gold with layered Z-depth plaques), and Palm Court (coastal twilight with palm parallax and frosted glass).",
          "Extruded 3D typography, floating beveled plaques with diagonal specular sheen, deep ambient shadows, and three new high-resolution court background scenes.",
          "Fixed the calendar icon proportions so it sits cleanly centered inside date pills across all seven templates."
        ]
      },
      "es": {
        "title": "Tres nuevas plantillas de flyer en 3D con mayor profundidad",
        "items": [
          "Tres nuevas plantillas 9:16 con efecto 3D para el generador de flyers y el gráfico de resultados: Arena 3D (escenario biselado con focos), Grand Slam (oro cepillado con placas en capas) y Palm Court (atardecer costero con palmeras y vidrio esmerilado).",
          "Tipografía extruida en 3D, paneles flotantes con relieve, brillo diagonal, sombras profundas y tres nuevos fondos de pista en alta definición.",
          "Icono de calendario corregido y centrado con precisión en las siete plantillas de flyer."
        ]
      },
      "fr": {
        "title": "Trois nouveaux modèles de flyer en 3D avec plus de profondeur",
        "items": [
          "Trois nouveaux modèles 9:16 à effet 3D pour le générateur de flyers et le visuel des résultats : Arena 3D (scène biseautée sous projecteurs), Grand Slam (or brossé à plaques superposées) et Palm Court (crépuscule tropical avec palmiers et verre dépoli).",
          "Typographie extrudée en 3D, panneaux flottants biseautés à reflets diagonaux, ombres profondes et trois nouveaux décors de terrain haute définition.",
          "Proportions de l'icône calendrier corrigées et centrées proprement sur les sept modèles de flyer."
        ]
      },
      "it": {
        "title": "Tre nuovi modelli di flyer 3D con maggiore profondità",
        "items": [
          "Tre nuovi modelli 9:16 con effetto 3D per il generatore di flyer e la grafica dei risultati: Arena 3D (palco smussato con riflettori), Grand Slam (oro spazzolato con targhe sovrapposte) e Palm Court (tramonto costiero con palme e vetro satinato).",
          "Tipografia estrusa in 3D, pannelli sospesi con bordi smussati, riflessi diagonali, ombre profonde e tre nuovi sfondi del campo ad alta definizione.",
          "Proporzioni dell'icona calendario corrette e centrate con precisione in tutti e sette i modelli."
        ]
      },
      "nl": {
        "title": "Drie nieuwe 3D-flyersjablonen met extra diepte",
        "items": [
          "Drie nieuwe 9:16-sjablonen met 3D-diepte voor de flyergenerator en de uitslagengrafiek: Arena 3D (afgeschuind glazen podium met stadionlicht), Grand Slam (geborsteld goud met gelaagde plaquettes) en Palm Court (tropische schemering met palmen en matglas).",
          "Geëxtrudeerde 3D-typografie, zwevende afgeschuinde kaarten met diagonale glans, diepe schaduwen en drie nieuwe baanachtergronden in hoge resolutie.",
          "Verhouding van het kalendericoon hersteld zodat het netjes gecentreerd staat in alle zeven flyersjablonen."
        ]
      },
      "pl": {
        "title": "Trzy nowe szablony ulotek 3D z większą głębią",
        "items": [
          "Trzy nowe szablony 9:16 z efektem 3D dla generatora ulotek i grafiki wyników: Arena 3D (fazowana szklana scena z reflektorami), Grand Slam (szczotkowane złoto z warstwowymi tabliczkami) oraz Palm Court (tropikalny zmierzch z palmami i matowym szkłem).",
          "Wytłaczana typografia 3D, unoszące się fazowane panele z ukośnym połyskiem, głębokie cienie i trzy nowe tła kortów w wysokiej rozdzielczości.",
          "Poprawione proporcje ikony kalendarza, dzięki czemu jest idealnie wyśrodkowana we wszystkich siedmiu szablonach."
        ]
      },
      "ru": {
        "title": "Три новых 3D-шаблона флаеров с объёмом и глубиной",
        "items": [
          "Добавлены три новых шаблона 9:16 с 3D-глубиной для генератора флаеров и графика результатов: Arena 3D (скошенная стеклянная сцена с прожекторами), Grand Slam (матовое золото с многослойными плашками) и Palm Court (тропический закат с пальмами и матовым стеклом).",
          "Объёмная 3D-типографика, парящие фацетные панели с диагональным бликом, глубокие тени и три новых фона корта высокого разрешения.",
          "Исправлены пропорции значка календаря — теперь он ровно отцентрирован во всех семи шаблонах флаеров."
        ]
      },
      "sv": {
        "title": "Tre nya 3D-flyermallar med mer djup",
        "items": [
          "Tre nya 9:16-mallar med 3D-djup för både flyergeneratorn och resultatgrafiken: Arena 3D (fasad glasscen med strålkastare), Grand Slam (borstat guld med överlappande plaketter) och Palm Court (tropisk skymning med palmer och frostat glas).",
          "Extruderad 3D-typografi, svävande fasade paneler med diagonal glans, djupa skuggor och tre nya högupplösta banbakgrunder.",
          "Kalenderikonens proportioner har rättats så att den sitter snyggt centrerad i alla sju flyermallar."
        ]
      },
      "ht": {
        "title": "Twa nouvo modèl flayè 3D ak plis pwofondè",
        "items": [
          "Twa nouvo modèl 9:16 an 3D pou jeneratè flayè a ak grafik rezilta a: Arena 3D (sèn an vè ak pwojektè), Grand Slam (lò bwose ak plak an kouch) ak Palm Court (solèy kouche twopikal ak pye kokoye ak vè mat).",
          "Lèt an reliyèf 3D, panèl k ap flote ak bò koupe, klere dyagonal, lonbraj pwofon ak twa nouvo foto teren wo rezolisyon.",
          "Pwopòsyon ikòn kalandriye a korije pou li byen santre nan tout sèt modèl flayè yo."
        ]
      }
    }
  },
  {
    "id": "team-pairing-and-team-mexicano",
    "version": "0.13.13",
    "date": "29.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Formação de duplas no setup e novo modo Team Mexicano",
        "items": [
          "Novo painel de formação de duplas na configuração (Team-Americano e Team Mexicano): toque em dois jogadores para parear ou trocar parceiros, sorteie duplas aleatórias ou restaure a ordem original da lista — por grupo ou no torneio aberto.",
          "Novo modo Team Mexicano: duplas fixas jogam juntas o torneio inteiro, com confrontos dinâmicos pela tabela de duplas (#1 vs. #2 na quadra 1, #3 vs. #4 na quadra 2), prevenção automática de revanche a partir de 2 quadras e compensação justa de folga.",
          "Tabela por duplas, pódio, gráfico 9:16 de resultados, página pública (/t/:slug) e Club TV (/tv/:slug) preservam a ordem exata das duplas configuradas."
        ]
      },
      "de": {
        "title": "Setup-Tool für Team-Paarung und neuer Modus Team-Mexicano",
        "items": [
          "Neues Team-Paarungs-Tool im Setup (für Team-Americano und Team-Mexicano): zwei Spieler antippen zum Paaren oder Tauschen, zufällige Paare auslosen oder die ursprüngliche Listenreihenfolge zurücksetzen — pro Gruppe oder offen.",
          "Neuer Modus Team-Mexicano: feste Zweier-Teams bleiben das ganze Turnier zusammen, spielen nach aktuellem Team-Ranking gegeneinander (#1 gegen #2 auf Platz 1, #3 gegen #4 auf Platz 2), vermeiden ab 2 Plätzen direkte Wiederholungen und erhalten fairen Freilos-Ausgleich.",
          "Team-Tabelle, Podium, 9:16-Ergebnisgrafik, Zuschauer-Link (/t/:slug) und Club-TV (/tv/:slug) übernehmen die konfigurierte Team-Reihenfolge exakt."
        ]
      },
      "en": {
        "title": "Setup team-pairing tool and new Team Mexicano mode",
        "items": [
          "New interactive team-pairing tool in Setup (for both Team Americano and Team Mexicano): tap two players to pair or swap partners, generate random pairs, or reset to list order — per group or ungrouped.",
          "New Team Mexicano mode: fixed pairs stay together for the whole tournament, play dynamic rounds ranked by team standings (#1 vs. #2 on court 1, #3 vs. #4 on court 2), avoid immediate rematches from 2+ courts, and receive fair bye compensation.",
          "Team standings, podiums, 9:16 results graphics, public spectator pages (/t/:slug), and Club TV (/tv/:slug) preserve the exact configured pair order."
        ]
      },
      "es": {
        "title": "Herramienta de emparejamiento en configuración y nuevo modo Team Mexicano",
        "items": [
          "Nueva herramienta de emparejamiento en configuración (para Team Americano y Team Mexicano): toca dos jugadores para emparejarlos o intercambiar parejas, genera parejas al azar o restablece el orden de la lista, por grupo o abierto.",
          "Nuevo modo Team Mexicano: parejas fijas juegan juntas todo el torneo con rondas dinámicas según la clasificación por equipos (#1 vs. #2 en pista 1, #3 vs. #4 en pista 2), control de revanchas desde 2 pistas y compensación justa de descanso.",
          "La tabla por equipos, el podio, el gráfico 9:16, la vista pública (/t/:slug) y Club TV (/tv/:slug) conservan el orden exacto de las parejas configuradas."
        ]
      },
      "fr": {
        "title": "Outil de formation des équipes et nouveau mode Team Mexicano",
        "items": [
          "Nouvel outil de formation des équipes dans la configuration (Team Americano et Team Mexicano) : touchez deux joueurs pour les associer ou échanger leurs partenaires, tirez des paires au sort ou réinitialisez l’ordre initial, par groupe ou en ouvert.",
          "Nouveau mode Team Mexicano : des paires fixes jouent ensemble tout le tournoi avec des tours dynamiques selon le classement par équipe (#1 contre #2 sur le court 1, #3 contre #4 sur le court 2), évitement de revanche dès 2 courts et compensation d’exemption équitable.",
          "Le classement par équipe, le podium, le visuel 9:16, la page spectateurs (/t/:slug) et Club TV (/tv/:slug) conservent exactement l’ordre des paires configurées."
        ]
      },
      "it": {
        "title": "Strumento composizione coppie nel setup e nuova modalità Team Mexicano",
        "items": [
          "Nuovo pannello di composizione coppie nella configurazione (Team Americano e Team Mexicano): tocca due giocatori per abbinarli o scambiare i compagni, crea coppie casuali o ripristina l’ordine della lista, per gruppo o torneo aperto.",
          "Nuova modalità Team Mexicano: coppie fisse giocano insieme tutto il torneo con turni dinamici in base alla classifica a coppie (#1 vs. #2 sul campo 1, #3 vs. #4 sul campo 2), prevenzione delle rivincite da 2 campi e compensazione equa dei riposi.",
          "Classifica a coppie, podio, grafica 9:16, pagina spettatori (/t/:slug) e Club TV (/tv/:slug) mantengono esattamente l’ordine delle coppie configurate."
        ]
      },
      "nl": {
        "title": "Teamindeling-tool in de opstelling en nieuwe modus Team-Mexicano",
        "items": [
          "Nieuwe teamindeling-tool in de opstelling (voor Team-Americano en Team-Mexicano): tik op twee spelers om ze te koppelen of partners te wisselen, maak willekeurige paren of herstel de oorspronkelijke volgorde — per groep of open.",
          "Nieuwe modus Team-Mexicano: vaste paren spelen het hele toernooi samen met dynamische rondes op teamstand (#1 tegen #2 op baan 1, #3 tegen #4 op baan 2), automatische rematch-vermijding vanaf 2 banen en eerlijke bye-compensatie.",
          "Teamranglijst, podium, 9:16-uitslagenafbeelding, publiekspagina (/t/:slug) en Club TV (/tv/:slug) behouden exact de ingestelde teamvolgorde."
        ]
      },
      "pl": {
        "title": "Narzędzie dobierania par w konfiguracji i nowy tryb Team Mexicano",
        "items": [
          "Nowe narzędzie dobierania par w ustawieniach (dla Team Americano i Team Mexicano): stuknij dwóch graczy, aby ich połączyć lub zamienić partnerów, wylosuj pary albo przywróć pierwotną kolejność listy — dla grup lub turnieju otwartego.",
          "Nowy tryb Team Mexicano: stałe pary grają razem przez cały turniej w dynamicznych rundach według tabeli drużyn (#1 vs #2 na korcie 1, #3 vs #4 na korcie 2), unikają natychmiastowych rewanżów od 2 kortów i otrzymują sprawiedliwą rekompensatę za pauzę.",
          "Tabela drużynowa, podium, grafika 9:16, widok widza (/t/:slug) i Club TV (/tv/:slug) zachowują dokładnie ustawioną kolejność par."
        ]
      },
      "ru": {
        "title": "Инструмент формирования пар в настройках и новый режим Team Mexicano",
        "items": [
          "Новая панель формирования пар в настройках (для Team Americano и Team Mexicano): нажмите на двух игроков для объединения или обмена партнёрами, распределите пары случайно или сбросьте к исходному порядку списка — по группам или в открытом турнире.",
          "Новый режим Team Mexicano: фиксированные пары играют вместе весь турнир в динамичных раундах по командной таблице (#1 против #2 на корте 1, #3 против #4 на корте 2), избегая повторных матчей подряд на 2+ кортах и с честной компенсацией паузы.",
          "Командная таблица, пьедестал, графика 9:16, страница зрителей (/t/:slug) и Club TV (/tv/:slug) точно сохраняют заданный порядок пар."
        ]
      },
      "sv": {
        "title": "Lagparningsverktyg i inställningarna och nytt läge Team-Mexicano",
        "items": [
          "Nytt verktyg för lagparning i inställningarna (för Team-Americano och Team-Mexicano): tryck på två spelare för att para ihop eller byta partner, slumpa par eller återställ listordningen — per grupp eller öppet.",
          "Nytt läge Team-Mexicano: fasta lag spelar ihop hela turneringen med dynamiska ronder efter lagtabellen (#1 mot #2 på bana 1, #3 mot #4 på bana 2), undviker direkta returmöten från 2 banor och får rättvis vilokompensation.",
          "Lagtabell, prispall, 9:16-resultatgrafik, publiksida (/t/:slug) och Club TV (/tv/:slug) bevarar exakt den inställda parordningen."
        ]
      },
      "ht": {
        "title": "Zouti fòmasyon ekip nan konfigirasyon an ak nouvo mòd Team Mexicano",
        "items": [
          "Nouvo zouti fòmasyon ekip nan konfigirasyon an (pou Team Americano ak Team Mexicano): tape de jwè pou mete yo ansanm oswa chanje patnè, tire pè o aza oubyen retabli lòd orijinal lis la — pa gwoup oswa ouvè.",
          "Nouvo mòd Team Mexicano: pè fiks jwe ansanm pandan tout tounwa a ak wonn dinamik selon klasman ekip yo (#1 kont #2 sou teren 1, #3 kont #4 sou teren 2), evite revanch touswit depi 2 teren epi bay konpansasyon jis pou repo.",
          "Klasman ekip, podyòm, grafik 9:16, paj piblik (/t/:slug) ak Club TV (/tv/:slug) kenbe egzakteman lòd pè ki konfigire yo."
        ]
      }
    }
  },
  {
    "id": "grouped-court-sharing-fix",
    "version": "0.13.12",
    "date": "29.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Divisão justa de quadras entre grupos e conclusão de rodada sem quadra livre",
        "items": [
          "Ao bloquear quadras ou quando há menos quadras abertas do que grupos ativos, um grupo maior não toma mais várias quadras de uma vez nem bloqueia os outros grupos.",
          "Se todas as quadras abertas já estiverem ocupadas, o organizador ainda pode clicar em \"Concluir rodada\" em um grupo já finalizado: o jogo vai para Rodadas anteriores e o grupo entra em \"Aguardando quadra livre\".",
          "Assim que uma quadra termina ou é liberada novamente, o grupo em espera volta a exibir \"Iniciar rodada\" automaticamente sem perder o número da rodada."
        ]
      },
      "de": {
        "title": "Faire Platzverteilung zwischen Gruppen und Rundenabschluss ohne freien Platz",
        "items": [
          "Wenn Plätze gesperrt werden oder mehrere Gruppen sich offene Plätze teilen, belegt eine grössere Gruppe beim Weiterklicken nicht mehr mehrere Plätze auf einmal und blockiert keine anderen Gruppen.",
          "Sind alle offenen Plätze bereits belegt, lässt sich eine fertig eingetragene Gruppenrunde weiterhin über \"Runde abschliessen\" sauber beenden: das Spiel wandert in Vergangene Runden und die Gruppe wartet auf einen freien Platz.",
          "Sobald ein Spiel fertig wird oder ein gesperrter Platz wieder freigegeben wird, springt der Button der wartenden Gruppe sofort auf \"Runde starten\", ohne eine Runde zu überspringen."
        ]
      },
      "en": {
        "title": "Fair grouped court sharing and finishing rounds when no court is free",
        "items": [
          "When courts are blocked or active groups share fewer open courts, a larger group advancing first no longer grabs multiple courts and starves other groups.",
          "When all open courts are already busy, organizers can still click \"Finish round\" on an already-scored group: its matches move to Past Rounds and the group cleanly waits for a free court.",
          "As soon as another court finishes or a blocked court is reopened, the waiting group switches immediately to \"Start round\" without skipping a round number."
        ]
      },
      "es": {
        "title": "Reparto justo de pistas entre grupos y cierre de ronda sin pista libre",
        "items": [
          "Al bloquear pistas o cuando varios grupos comparten menos pistas abiertas, un grupo más grande ya no acapara varias pistas a la vez ni deja sin pista a los demás grupos.",
          "Si todas las pistas abiertas están ocupadas, el organizador aún puede pulsar \"Cerrar ronda\" en un grupo ya anotado: sus partidos pasan a Rondas anteriores y el grupo espera una pista libre.",
          "En cuanto termina otra pista o se desbloquea una pista cerrada, el grupo en espera muestra de nuevo \"Iniciar ronda\" sin saltarse ningún número de ronda."
        ]
      },
      "fr": {
        "title": "Partage équitable des terrains par groupe et clôture de tour sans terrain libre",
        "items": [
          "Lorsque des terrains sont bloqués ou partagés entre plusieurs groupes actifs, un groupe plus nombreux ne prend plus plusieurs terrains d’un coup au détriment des autres groupes.",
          "Si tous les terrains ouverts sont déjà occupés, l’organisateur peut toujours cliquer sur « Terminer le tour » pour un groupe déjà saisi : ses matchs passent dans les tours précédents et le groupe attend un terrain libre.",
          "Dès qu’un match se termine ou qu’un terrain bloqué est rouvert, le groupe en attente affiche aussitôt « Démarrer le tour » sans sauter de numéro de tour."
        ]
      },
      "it": {
        "title": "Divisione equa dei campi tra gruppi e chiusura del turno senza campo libero",
        "items": [
          "Quando un campo viene bloccato o più gruppi condividono meno campi aperti, un gruppo più numeroso non occupa più più campi insieme lasciando a secco gli altri gruppi.",
          "Se tutti i campi aperti sono già occupati, l’organizzatore può comunque cliccare «Concludi turno» su un gruppo già registrato: le partite passano nei turni precedenti e il gruppo attende un campo libero.",
          "Appena si libera un campo o viene riaperto un campo bloccato, il gruppo in attesa passa subito a «Avvia turno» senza saltare il numero del turno."
        ]
      },
      "nl": {
        "title": "Eerlijke baanverdeling tussen groepen en ronde afronden zonder vrije baan",
        "items": [
          "Wanneer banen geblokkeerd zijn of actieve groepen minder open banen delen, pakt een grotere groep niet langer meerdere banen tegelijk ten koste van andere groepen.",
          "Zijn alle open banen al bezet, dan kan de organisator bij een al ingevulde groep toch op \"Ronde afronden\" klikken: de wedstrijd gaat naar Eerdere rondes en de groep wacht op een vrije baan.",
          "Zodra een andere baan klaar is of een geblokkeerde baan weer wordt vrijgegeven, schakelt de wachtende groep direct naar \"Ronde starten\" zonder een rondenummer over te slaan."
        ]
      },
      "pl": {
        "title": "Sprawiedliwy podział kortów między grupami i zamykanie rundy bez wolnego kortu",
        "items": [
          "Po zablokowaniu kortów lub gdy aktywne grupy dzielą mniej otwartych kortów, większa grupa nie zajmuje już kilku kortów naraz kosztem innych grup.",
          "Gdy wszystkie otwarte korty są zajęte, organizator nadal może kliknąć „Zakończ rundę” dla zapisanej grupy: jej mecze trafiają do Poprzednich rund, a grupa czeka na wolny kort.",
          "Gdy tylko zakończy się inny mecz lub zablokowany kort zostanie ponownie otwarty, oczekująca grupa od razu przełącza się na „Rozpocznij rundę” bez pomijania numeru rundy."
        ]
      },
      "ru": {
        "title": "Справедливое распределение кортов между группами и завершение раунда без свободного корта",
        "items": [
          "При блокировке кортов или когда активные группы делят меньше открытых кортов, более крупная группа больше не занимает несколько кортов сразу и не оставляет другие группы без площадки.",
          "Если все открытые корты заняты, организатор всё равно может нажать «Завершить раунд» для уже сыгранной группы: её матчи переносятся в Прошедшие раунды, а группа ожидает свободный корт.",
          "Как только освобождается другой корт или разблокируется закрытый, ожидающая группа сразу переходит к «Начать раунд» без пропуска номера раунда."
        ]
      },
      "sv": {
        "title": "Rättvis banfördelning mellan grupper och avslut av rond utan ledig bana",
        "items": [
          "När banor spärras eller aktiva grupper delar på färre öppna banor tar en större grupp inte längre flera banor samtidigt på andra gruppers bekostnad.",
          "Är alla öppna banor redan upptagna kan arrangören ändå klicka på \"Avsluta rond\" för en färdigregistrerad grupp: matchen flyttas till Tidigare ronder och gruppen väntar på ledig bana.",
          "Så snart en annan bana blir klar eller en spärrad bana öppnas igen växlar den väntande gruppen direkt till \"Starta rond\" utan att hoppa över något rondnummer."
        ]
      },
      "ht": {
        "title": "Pataj teren ki jis ant gwoup yo ak fini wonn san teren lib",
        "items": [
          "Lè teren bloke oswa plizyè gwoup aktif pataje mwens teren ouvè, yon gwoup ki pi gwo pa pran plizyè teren an menm tan ankò pou bloke lòt gwoup yo.",
          "Si tout teren ouvè yo deja okipe, òganizatè a ka toujou klike sou \"Fini wonn nan\" pou yon gwoup ki deja gen nòt: match la ale nan Wonn pase yo epi gwoup la ap tann yon teren lib.",
          "Kou yon lòt match fini oswa yon teren bloke relouvri, gwoup k ap tann nan pase dirèkteman sou \"Kòmanse wonn\" san li pa sote nimewo wonn."
        ]
      }
    }
  },
  {
    "id": "pre-start-preview",
    "version": "0.13.11",
    "date": "28.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Prévia pública antes do início nos links compartilhados",
        "items": [
          "Links compartilhados de torneios (/t/<slug>) agora abrem uma página pública de prévia «Começa em breve» assim que o torneio é preparado, exibindo título, data, horário, formato, grupos com cores e jogadores inscritos em vez de erro 404.",
          "Assim que o organizador clica em «Iniciar torneio», quem já está na prévia passa automaticamente para a visão ao vivo sem recarregar a página.",
          "Copiar o link ou inserir o link do torneio no flyer só copia um endereço sincronizado e exibe um aviso claro se o aparelho estiver offline ou ainda sincronizando. Torneios de teste privados continuam totalmente protegidos."
        ]
      },
      "de": {
        "title": "Öffentliche Vorschau vor Turnierstart auf geteilten Links",
        "items": [
          "Geteilte Turnier-Links (/t/<slug>) zeigen schon direkt nach dem Vorbereiten eine öffentliche «Startet bald»-Vorschau mit Titel, Datum, Uhrzeit, Format, farbigen Gruppen und angemeldeten Spielern statt 404.",
          "Sobald das Turnier gestartet wird, wechseln Zuschauer auf der Vorschauseite automatisch in die Live-Ansicht, ohne manuell neu zu laden.",
          "Beim Teilen des Links oder beim Übernehmen in den Flyer wird nur noch eine synchronisierte Adresse kopiert; offline oder vor Abschluss der Synchronisierung erscheint ein klarer Hinweis. Private Test-Turniere bleiben vollständig geschützt."
        ]
      },
      "en": {
        "title": "Public pre-start preview on shared tournament links",
        "items": [
          "Shared tournament links (/t/<slug>) now show a public \"Starting soon\" preview page as soon as a tournament is prepared, displaying the title, date, time, format, colored groups, and registered players instead of 404.",
          "Once the organizer clicks \"Start tournament\", spectators already viewing the preview transition automatically to the live view without reloading.",
          "Copying the share link or using the tournament link in the flyer only uses a synced URL and shows a clear notice if the device is offline or still syncing. Private test tournaments remain strictly protected."
        ]
      },
      "es": {
        "title": "Vista previa pública antes del inicio en enlaces compartidos",
        "items": [
          "Los enlaces compartidos del torneo (/t/<slug>) muestran ahora una vista previa pública «Comienza pronto» en cuanto se prepara el torneo, con título, fecha, horario, formato, grupos con colores y jugadores inscritos en lugar de 404.",
          "En cuanto el organizador inicia el torneo, los espectadores que ya están en la vista previa pasan automáticamente a la vista en vivo sin recargar.",
          "Al copiar el enlace o usarlo en el flyer solo se utiliza una dirección sincronizada y se muestra un aviso claro si el dispositivo está sin conexión o aún sincronizando. Los torneos de prueba privados siguen completamente protegidos."
        ]
      },
      "fr": {
        "title": "Aperçu public avant le début sur les liens partagés",
        "items": [
          "Les liens partagés du tournoi (/t/<slug>) affichent désormais un aperçu public « Début imminent » dès la préparation, avec titre, date, horaires, format, groupes colorés et joueurs inscrits au lieu d’une erreur 404.",
          "Dès que l’organisateur lance le tournoi, les spectateurs déjà sur l’aperçu basculent automatiquement vers la vue en direct sans recharger.",
          "La copie du lien ou son ajout au flyer n’utilise qu’une adresse synchronisée et affiche un avis clair hors ligne ou pendant la synchronisation. Les tournois tests privés restent strictement protégés."
        ]
      },
      "it": {
        "title": "Anteprima pubblica prima dell’inizio sui link condivisi",
        "items": [
          "I link condivisi del torneo (/t/<slug>) mostrano ora un’anteprima pubblica «Inizia presto» subito dopo la preparazione, con titolo, data, orario, formato, gruppi colorati e giocatori iscritti invece di 404.",
          "Appena l’organizzatore avvia il torneo, gli spettatori già sull’anteprima passano automaticamente alla vista live senza ricaricare la pagina.",
          "La copia del link o l’inserimento nel flyer usa solo un indirizzo sincronizzato e mostra un avviso chiaro offline o durante la sincronizzazione. I tornei di prova privati restano completamente protetti."
        ]
      },
      "nl": {
        "title": "Openbare voorvertoning voor de start op gedeelde links",
        "items": [
          "Gedeelde toernooilinks (/t/<slug>) tonen nu direct na het voorbereiden een openbare «Begint binnenkort»-voorvertoning met titel, datum, tijd, format, gekleurde groepen en ingeschreven spelers in plaats van 404.",
          "Zodra de organisator het toernooi start, schakelen toeschouwers op de voorvertoning automatisch door naar de live weergave zonder te herladen.",
          "Bij het kopiëren of invoegen in de flyer wordt alleen een gesynchroniseerde link gebruikt, met een duidelijke melding bij offline status of lopende synchronisatie. Privé-testtoernooien blijven volledig beschermd."
        ]
      },
      "pl": {
        "title": "Publiczny podgląd przed startem dla udostępnionych linków",
        "items": [
          "Udostępnione linki turnieju (/t/<slug>) pokazują teraz publiczny podgląd «Wkrótce start» od razu po przygotowaniu turnieju, z tytułem, datą, godziną, formatem, kolorowymi grupami i zapisanymi graczami zamiast błędu 404.",
          "Gdy organizator uruchomi turniej, widzowie na stronie podglądu automatycznie przechodzą do widoku na żywo bez ręcznego odświeżania.",
          "Kopiowanie linku lub wstawienie go na ulotkę używa wyłącznie zsynchronizowanego adresu i wyświetla czytelny komunikat w trybie offline lub podczas synchronizacji. Prywatne turnieje testowe pozostają w pełni chronione."
        ]
      },
      "ru": {
        "title": "Публичный предпросмотр до начала по общим ссылкам",
        "items": [
          "Общие ссылки на турнир (/t/<slug>) теперь сразу после подготовки открывают страницу «Скоро начало» с названием, датой, временем, форматом, цветными группами и списком игроков вместо ошибки 404.",
          "Как только организатор запускает турнир, зрители на странице предпросмотра автоматически переходят в режим онлайн-турнира без обновления страницы.",
          "Копирование ссылки или вставка во флаер использует только синхронизированный адрес и показывает понятное предупреждение офлайн или во время синхронизации. Приватные тестовые турниры по-прежнему полностью защищены."
        ]
      },
      "sv": {
        "title": "Offentlig förhandsvisning före start på delade länkar",
        "items": [
          "Delade turneringslänkar (/t/<slug>) visar nu en offentlig «Startar snart»-förhandsvisning så snart turneringen förbereds, med titel, datum, tid, format, färgade grupper och anmälda spelare i stället för 404.",
          "Så fort arrangören startar turneringen växlar åskådare på förhandsvisningen automatiskt till livevyn utan manuell omladdning.",
          "Kopiering av länken eller infogning i flyern använder bara en synkad adress och visar en tydlig varning offline eller under pågående synkning. Privata testturneringar förblir helt skyddade."
        ]
      },
      "ht": {
        "title": "Apèsi piblik anvan kòmansman sou lyen pataje yo",
        "items": [
          "Lyen tounwa pataje yo (/t/<slug>) kounye a montre yon paj apèsi piblik «Ap kòmanse talè» depi tounwa a prepare, ak tit, dat, lè, fòma, gwoup ki gen koulè ak jwè ki enskri yo olye erè 404.",
          "Kou òganizatè a kòmanse tounwa a, espektatè ki deja sou paj apèsi a pase otomatikman nan paj an dirèk la san yo pa bezwen rechaje.",
          "Kopye lyen an oswa mete li sou afich la itilize sèlman yon adrès ki senkronize epi montre yon avètisman klè si aparèy la pa konekte oswa ap senkronize toujou. Tounwa tès prive yo rete byen pwoteje."
        ]
      }
    }
  },
  {
    "id": "harden-xlsx-import",
    "version": "0.13.10",
    "date": "28.12.2026",
    "kind": "tech",
    "text": {
      "pt-BR": {
        "title": "Importação de arquivos Excel (.xlsx) e leitura de títulos mais seguras",
        "items": [
          "Antes de descompactar um arquivo .xlsx, o app agora verifica a estrutura ZIP (limites de tamanho descompactado total de 20 MB, 10 MB por arquivo interno e até 256 itens, além de arquivos corrompidos, ZIP64 ou tamanhos inconsistentes) e rejeita arquivos suspeitos sem processá-los.",
          "A normalização de títulos de grupo (como \"Nível intermediário.\") agora usa um mapa seguro, evitando conflitos com nomes reservados como \"constructor\", \"__proto__\" ou \"toString\"."
        ]
      },
      "de": {
        "title": "Sichererer Excel-Import (.xlsx) und robuste Gruppentitel-Erkennung",
        "items": [
          "Vor dem Entpacken einer .xlsx-Datei prüft die App jetzt die ZIP-Struktur (höchstens 20 MB entpackt gesamt, 10 MB pro Einzeleintrag, 256 Einträge sowie Schutz gegen defekte Archive, ZIP64 und widersprüchliche Grössen) und lehnt verdächtige Dateien ab, ohne sie zu entpacken.",
          "Die Normalisierung von Gruppentiteln (wie \"Nível intermediário.\") nutzt jetzt eine sichere Map, sodass reservierte Namen wie \"constructor\", \"__proto__\" oder \"toString\" unverändert bleiben."
        ]
      },
      "en": {
        "title": "Hardened Excel (.xlsx) import and safer group heading normalization",
        "items": [
          "Before decompressing an uploaded .xlsx file, the app now inspects its ZIP central directory and local headers (capping declared uncompressed size at 20 MB total, 10 MB per entry, and 256 entries, and rejecting malformed, ZIP64, overlapping, or inconsistent archives) before invoking the spreadsheet reader.",
          "Group heading normalization (such as \"Nível intermediário.\") now uses a prototype-safe Map lookup so headings containing names like \"constructor\", \"__proto__\", or \"toString\" keep their literal text."
        ]
      },
      "es": {
        "title": "Importación de Excel (.xlsx) reforzada y títulos de grupo más seguros",
        "items": [
          "Antes de descomprimir un archivo .xlsx, la app ahora revisa la estructura ZIP (límites de 20 MB descomprimidos en total, 10 MB por archivo interno y hasta 256 entradas, además de archivos dañados, ZIP64 o tamaños inconsistentes) y rechaza archivos sospechosos sin descomprimirlos.",
          "La normalización de encabezados de grupo (como \"Nível intermediário.\") ahora usa un mapa seguro para que nombres reservados como \"constructor\", \"__proto__\" o \"toString\" conserven su texto literal."
        ]
      },
      "fr": {
        "title": "Import Excel (.xlsx) renforcé et normalisation plus sûre des titres de groupe",
        "items": [
          "Avant de décompresser un fichier .xlsx, l'application vérifie désormais la structure ZIP (limites de 20 Mo décompressés au total, 10 Mo par entrée et 256 entrées, ainsi que le rejet des archives corrompues, ZIP64 ou incohérentes) sans lire le contenu.",
          "La normalisation des titres de groupe (comme « Nível intermediário. ») utilise désormais une Map sûre afin que des noms réservés comme « constructor », « __proto__ » ou « toString » conservent leur texte littéral."
        ]
      },
      "it": {
        "title": "Importazione Excel (.xlsx) rafforzata e titoli di gruppo più sicuri",
        "items": [
          "Prima di decomprimere un file .xlsx, l'app ora controlla la struttura ZIP (limiti di 20 MB decompressi totali, 10 MB per voce e 256 voci, rifiutando archivi danneggiati, ZIP64 o incoerenti) senza avviare la decompressione.",
          "La normalizzazione dei titoli di gruppo (come \"Nível intermediário.\") utilizza ora una Map sicura, mantenendo invariati titoli con nomi riservati come \"constructor\", \"__proto__\" o \"toString\"."
        ]
      },
      "nl": {
        "title": "Veiligere Excel-import (.xlsx) en robuuste groepskop-herkenning",
        "items": [
          "Voordat een .xlsx-bestand wordt uitgepakt, controleert de app nu de ZIP-structuur (limieten van 20 MB uitgepakt totaal, 10 MB per bestand en 256 items, plus afwijzing van beschadigde, ZIP64- of inconsistente archieven) zonder uit te pakken.",
          "De normalisatie van groepskoppen (zoals \"Nível intermediário.\") gebruikt nu een veilige Map, zodat gereserveerde namen zoals \"constructor\", \"__proto__\" of \"toString\" letterlijk behouden blijven."
        ]
      },
      "pl": {
        "title": "Bezpieczniejszy import Excela (.xlsx) i odporne rozpoznawanie nazw grup",
        "items": [
          "Przed rozpakowaniem pliku .xlsx aplikacja sprawdza teraz strukturę ZIP (limity 20 MB po rozpakowaniu łącznie, 10 MB na wpis i 256 wpisów oraz odrzucanie uszkodzonych, niespójnych lub używających ZIP64 archiwów) bez dekompresji zawartości.",
          "Normalizacja nagłówków grup (np. \"Nível intermediário.\") korzysta teraz z bezpiecznej mapy, dzięki czemu zastrzeżone nazwy jak \"constructor\", \"__proto__\" czy \"toString\" zachowują swój dosłowny tekst."
        ]
      },
      "ru": {
        "title": "Усиленная защита импорта Excel (.xlsx) и безопасная обработка заголовков групп",
        "items": [
          "Перед распаковкой файла .xlsx приложение теперь проверяет структуру ZIP (лимиты 20 МБ всего после распаковки, 10 МБ на запись и до 256 записей, а также отклонение повреждённых, несогласованных и ZIP64-архивов) без распаковки данных.",
          "Нормализация заголовков групп (например, \"Nível intermediário.\") теперь использует безопасную структуру Map, поэтому зарезервированные имена вроде \"constructor\", \"__proto__\" или \"toString\" сохраняют исходный текст."
        ]
      },
      "sv": {
        "title": "Säkrare Excel-import (.xlsx) och tryggare tolkning av grupprubriker",
        "items": [
          "Innan en .xlsx-fil packas upp kontrollerar appen nu ZIP-strukturen (gränser på totalt 20 MB uppackat, 10 MB per post och 256 poster samt avvisning av trasiga, inkonsekventa eller ZIP64-arkiv) utan att packa upp innehållet.",
          "Normaliseringen av grupprubriker (som \"Nível intermediário.\") använder nu en säker Map så att reserverade namn som \"constructor\", \"__proto__\" eller \"toString\" behåller sin exakta text."
        ]
      },
      "ht": {
        "title": "Enpòtasyon Excel (.xlsx) pi an sekirite ak lekti tit gwoup ki pi solid",
        "items": [
          "Anvan li dekonprese yon fichye .xlsx, aplikasyon an verifye estrikti ZIP la kounye a (limit 20 MB total lè li dekonprese, 10 MB pou chak fichye anndan ak 256 eleman, epi li rejte achiv ki kraze, ki gen ZIP64 oswa gwosè ki pa koresponn) san li pa dekonprese l.",
          "Nòmalizasyon tit gwoup yo (tankou \"Nível intermediário.\") itilize yon Map ki an sekirite kounye a pou non rezève tankou \"constructor\", \"__proto__\" oswa \"toString\" rete egzakteman jan yo ekri a."
        ]
      }
    }
  },
  {
    "id": "story-podium-graphic",
    "version": "0.13.9",
    "date": "28.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Gráfico 9:16 do pódio para Instagram Stories após o torneio",
        "items": [
          "Ao concluir um torneio, organizadores e espectadores podem gerar no navegador um gráfico 1080 × 1920 com o pódio (1º a 3º lugar), equipes fixas ou grupos coloridos, nos 4 modelos visuais do clube.",
          "É possível incluir opcionalmente a classificação final resumida e um QR code com margem segura para a página pública de resultados (sempre omitido em torneios de teste privados).",
          "O PNG pode ser baixado diretamente ou compartilhado pelo menu nativo do dispositivo quando o navegador suportar envio de arquivos."
        ]
      },
      "de": {
        "title": "Teilbare 9:16 Podium-Grafik für Instagram Stories nach Turnierende",
        "items": [
          "Nach Turnierende können Organisatoren und Zuschauer direkt im Browser eine 1080 × 1920 Podium-Grafik (1. bis 3. Platz) für feste Teams oder farbige Gruppen in allen 4 Club-Vorlagen erstellen.",
          "Optional lassen sich die kompakte Abschlusstabelle sowie ein QR-Code mit sicherem Rand zur öffentlichen Resultatseite einblenden (bei privaten Test-Turnieren immer ausgeblendet).",
          "Das PNG lässt sich direkt herunterladen oder über das Teilen-Menü des Geräts versenden, sofern der Browser das Teilen von Dateien unterstützt."
        ]
      },
      "en": {
        "title": "Shareable 9:16 podium graphic for Instagram Stories after a tournament",
        "items": [
          "Once a tournament is finished, organizers and spectators can generate a 1080 × 1920 podium graphic (1st to 3rd place) in the browser for fixed teams or colored groups across all 4 club templates.",
          "Optional toggles include a compact final standings table and a QR code with a 4-module quiet zone linking to the public results page (always omitted on private test tournaments).",
          "Download the PNG directly or share it via the device share sheet whenever file sharing is supported."
        ]
      },
      "es": {
        "title": "Gráfico 9:16 del podio para Instagram Stories al finalizar el torneo",
        "items": [
          "Al terminar un torneo, organizadores y espectadores pueden generar en el navegador un gráfico 1080 × 1920 con el podio (1.º a 3.º puesto) para parejas fijas o grupos con color en las 4 plantillas del club.",
          "Se puede incluir opcionalmente la clasificación final resumida y un código QR con margen seguro hacia la página pública de resultados (siempre omitido en torneos de prueba privados).",
          "El PNG se descarga al instante o se comparte con el menú nativo del dispositivo cuando el navegador admite compartir archivos."
        ]
      },
      "fr": {
        "title": "Visuel 9:16 du podium pour Instagram Stories après le tournoi",
        "items": [
          "Une fois le tournoi terminé, organisateurs et spectateurs peuvent générer dans le navigateur un visuel 1080 × 1920 du podium (1re à 3e place) pour équipes fixes ou groupes colorés dans les 4 modèles du club.",
          "Des options permettent d'ajouter un classement final compact et un QR code avec zone calme vers la page publique des résultats (toujours masqué sur les tournois de test privés).",
          "Le PNG peut être téléchargé directement ou partagé via le menu natif lorsque le navigateur prend en charge le partage de fichiers."
        ]
      },
      "it": {
        "title": "Grafica 9:16 del podio per Instagram Stories a fine torneo",
        "items": [
          "Al termine di un torneo, organizzatori e spettatori possono creare nel browser una grafica 1080 × 1920 del podio (1°–3° posto) per squadre fisse o gruppi colorati nei 4 modelli del club.",
          "È possibile includere facoltativamente la classifica finale compatta e un codice QR con margine sicuro verso la pagina pubblica dei risultati (sempre escluso nei tornei di prova privati).",
          "Il PNG può essere scaricato subito oppure condiviso tramite il menu nativo del dispositivo quando la condivisione di file è supportata."
        ]
      },
      "nl": {
        "title": "Deelbare 9:16 podiumafbeelding voor Instagram Stories na het toernooi",
        "items": [
          "Na afloop van een toernooi kunnen organisatoren en toeschouwers direct in de browser een 1080 × 1920 podiumafbeelding (1e t/m 3e plaats) maken voor vaste teams of gekleurde groepen in alle 4 clubsjablonen.",
          "Optioneel kunnen de compacte eindstand en een QR-code met ruime witte rand naar de openbare resultatenpagina worden toegevoegd (altijd verborgen bij privé-testtoernooien).",
          "Download de PNG direct of deel deze via het deelscherm van je apparaat zodra het delen van bestanden wordt ondersteund."
        ]
      },
      "pl": {
        "title": "Grafika podium 9:16 na Instagram Stories po zakończeniu turnieju",
        "items": [
          "Po zakończeniu turnieju organizatorzy i widzowie mogą wygenerować w przeglądarce grafikę podium 1080 × 1920 (miejsca 1–3) dla stałych par lub kolorowych grup we wszystkich 4 szablonach klubu.",
          "Opcjonalnie można dodać skróconą tabelę końcową oraz kod QR z bezpiecznym marginesem do publicznej strony wyników (zawsze ukryty dla prywatnych turniejów testowych).",
          "Plik PNG można od razu pobrać lub udostępnić przez systemowe menu udostępniania, gdy przeglądarka obsługuje wysyłanie plików."
        ]
      },
      "ru": {
        "title": "Картинка пьедестала 9:16 для Instagram Stories после турнира",
        "items": [
          "После завершения турнира организаторы и зрители могут создать прямо в браузере картинку пьедестала 1080 × 1920 (1–3 места) для постоянных пар или цветных групп в любом из 4 шаблонов клуба.",
          "По желанию можно добавить компактную итоговую таблицу и QR-код с защитным полем на публичную страницу результатов (всегда скрыт в приватных тестовых турнирах).",
          "PNG можно сразу скачать или отправить через системное меню «Поделиться», если браузер поддерживает отправку файлов."
        ]
      },
      "sv": {
        "title": "Delbar 9:16 prispallsbild för Instagram Stories efter turneringen",
        "items": [
          "När turneringen är avslutad kan organisatörer och åskådare skapa en 1080 × 1920 prispallsbild (plats 1–3) direkt i webbläsaren för fasta lag eller färgade grupper i alla 4 klubbmallar.",
          "Valfritt går det att ta med en kompakt sluttabell och en QR-kod med säker marginal till den publika resultatsidan (döljs alltid för privata testturneringar).",
          "Ladda ner PNG-filen direkt eller dela via enhetens delningsmeny när fildelning stöds av webbläsaren."
        ]
      },
      "ht": {
        "title": "Grafik podyòm 9:16 pou Instagram Stories apre tounwa a",
        "items": [
          "Lè yon tounwa fini, òganizatè ak espektatè ka kreye dirèkteman nan navigatè a yon grafik podyòm 1080 × 1920 (1ye rive 3yèm plas) pou ekip fiks oswa gwoup ki gen koulè nan tout 4 modèl klèb la.",
          "Ou ka chwazi ajoute yon klasman final kout ansanm ak yon kòd QR ki gen bon maj pou paj rezilta piblik la (li toujou kache sou tounwa tès prive yo).",
          "Telechaje imaj PNG la dirèkteman oswa pataje li ak meni pataj aparèy la lè navigatè a sipòte pataje fichye."
        ]
      }
    }
  },
  {
    "id": "super-mexicano",
    "version": "0.13.8",
    "date": "28.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Nova variante Super Mexicano com pontos bônus nas quadras principais",
        "items": [
          "O Super Mexicano agora pode ser escolhido na Configuração e alternado ao vivo durante o torneio, com pareamento por classificação como no Mexicano Clássico.",
          "A partir de 2 quadras na rodada ou no grupo, cada vencedor na quadra principal ganha +2 pontos bônus e na 2ª quadra ganha +1 ponto bônus (empates, jogos anulados e folgas não geram bônus; com 1 quadra funciona sem bônus).",
          "A coluna de bônus e a regra aparecem de forma transparente na tabela ao vivo, no link de espectadores e no modo TV, além da nova aba explicativa e de \"Como jogamos aqui\"."
        ]
      },
      "de": {
        "title": "Neue Variante Super Mexicano mit Bonuspunkten auf den Top-Plätzen",
        "items": [
          "Super Mexicano lässt sich jetzt im Setup auswählen und während des Turniers live umschalten, mit Ranglisten-Paarung wie im Klassischen Mexicano.",
          "Ab 2 Plätzen in einer Runde oder Gruppe erhalten die Gewinner auf dem Top-Platz +2 Bonuspunkte und auf dem 2. Platz +1 Bonuspunkt (Unentschieden, annullierte Spiele und Spielpausen geben keinen Bonus; mit 1 Platz ohne Bonus).",
          "Die Bonus-Spalte und die Bonusregel werden transparent in der Live-Tabelle, im Zuschauer-Link und im Club-TV angezeigt, ergänzt um den neuen Info-Tab und \"So spielen wir hier\"."
        ]
      },
      "en": {
        "title": "New Super Mexicano variant with bonus points on the top courts",
        "items": [
          "Super Mexicano can now be selected in Setup and switched to live during the tournament, using Classic Mexicano ranked pairings.",
          "From 2 courts in a round or group, each winner on the top court earns +2 bonus points and each winner on the 2nd court earns +1 bonus point (draws, voided matches and byes earn no bonus; 1-court rounds play without bonus).",
          "The bonus column and rule note appear transparently in live standings, spectator links and Club TV mode, together with the new variant info tab and \"How we play here\" explanation."
        ]
      },
      "es": {
        "title": "Nueva variante Super Mexicano con puntos extra en las pistas principales",
        "items": [
          "Super Mexicano ahora se puede elegir en Configuración y cambiar en vivo durante el torneo, con emparejamiento por clasificación como en Mexicano Clásico.",
          "Desde 2 pistas en una ronda o grupo, cada ganador en la pista principal suma +2 puntos extra y en la 2.ª pista suma +1 punto extra (empates, partidos anulados y descansos no dan bono; con 1 pista juega sin bono).",
          "La columna de bonificación y la regla se muestran con transparencia en la clasificación en vivo, el enlace público y el modo TV, junto con la nueva pestaña informativa y \"Cómo jugamos aquí\"."
        ]
      },
      "fr": {
        "title": "Nouvelle variante Super Mexicano avec points bonus sur les meilleurs terrains",
        "items": [
          "Super Mexicano peut désormais être sélectionné dans la Configuration et activé en direct pendant le tournoi, avec l'appariement au classement du Mexicano Classique.",
          "À partir de 2 terrains dans un tour ou un groupe, chaque vainqueur sur le terrain principal gagne +2 points bonus et sur le 2e terrain +1 point bonus (matchs nuls, annulés et pauses sans bonus ; 1 terrain sans bonus).",
          "La colonne bonus et la règle s'affichent clairement dans le classement en direct, le lien spectateurs et le mode TV, accompagnées du nouvel onglet d'explication et de « Comment on joue ici »."
        ]
      },
      "it": {
        "title": "Nuova variante Super Mexicano con punti bonus sui campi principali",
        "items": [
          "Super Mexicano può ora essere selezionato nella Configurazione e cambiato dal vivo durante il torneo, con abbinamento per classifica come nel Mexicano Classico.",
          "Da 2 campi in un turno o gruppo, ogni vincitore sul campo principale ottiene +2 punti bonus e sul 2° campo +1 punto bonus (pareggi, partite annullate e riposi senza bonus; con 1 campo senza bonus).",
          "La colonna bonus e la nota sulla regola sono visibili in modo trasparente nella classifica live, nel link spettatori e nella modalità TV, insieme alla nuova scheda informativa e a \"Come giochiamo qui\"."
        ]
      },
      "nl": {
        "title": "Nieuwe variant Super Mexicano met bonuspunten op de topbanen",
        "items": [
          "Super Mexicano kan nu worden gekozen in de Instellingen en live worden omgeschakeld tijdens het toernooi, met ranglijstindeling zoals bij Klassiek Mexicano.",
          "Vanaf 2 banen in een ronde of groep krijgt elke winnaar op de hoogste baan +2 bonuspunten en op de 2e baan +1 bonuspunt (gelijkspel, ongeldige wedstrijden en rustrondes geven geen bonus; met 1 baan zonder bonus).",
          "De bonuskolom en regelnotitie staan transparant in de livestand, de toeschouwerslink en de Club-TV-modus, samen met het nieuwe infotabblad en \"Zo spelen we hier\"."
        ]
      },
      "pl": {
        "title": "Nowy wariant Super Mexicano z punktami bonusowymi na górnych kortach",
        "items": [
          "Super Mexicano można teraz wybrać w Ustawieniach oraz przełączyć na żywo podczas turnieju, z parowaniem według rankingu jak w Klasycznym Mexicano.",
          "Od 2 kortów w rundzie lub grupie każdy zwycięzca na najwyższym korcie otrzymuje +2 punkty bonusowe, a na 2. korcie +1 punkt bonusowy (remisy, mecze unieważnione i pauzy nie dają bonusu; przy 1 korcie bez bonusu).",
          "Kolumna bonusu i opis zasady są widoczne w tabeli na żywo, linku dla widzów i trybie TV, wraz z nową zakładką informacyjną oraz sekcją \"Jak tutaj gramy\"."
        ]
      },
      "ru": {
        "title": "Новый вариант Super Mexicano с бонусными очками на верхних кортах",
        "items": [
          "Super Mexicano теперь можно выбрать в настройках и переключить вживую во время турнира, с подбором пар по рейтингу как в Классическом Мексикано.",
          "При наличии от 2 кортов в раунде или группе каждый победитель на верхнем корте получает +2 бонусных очка, а на 2-м корте +1 бонусное очко (ничьи, аннулированные матчи и пропуски бонус не дают; при 1 корте без бонуса).",
          "Колонка бонусов и пояснение правила прозрачно отображаются в таблице, ссылке для зрителей и режиме ТВ вместе с новой вкладкой справки и разделом «Как мы играем здесь»."
        ]
      },
      "sv": {
        "title": "Ny variant Super Mexicano med bonuspoäng på toppbanorna",
        "items": [
          "Super Mexicano kan nu väljas i Inställningar och växlas live under turneringen, med seedad lottning som i Klassisk Mexicano.",
          "Från 2 banor i en omgång eller grupp får varje vinnare på högsta banan +2 bonuspoäng och på 2:a banan +1 bonuspoäng (oavgjort, annullerade matcher och viloomgångar ger ingen bonus; med 1 bana utan bonus).",
          "Bonuskolumnen och regeltexten visas tydligt i livetabellen, publiklänken och TV-läget tillsammans med den nya infofliken och \"Så spelar vi här\"."
        ]
      },
      "ht": {
        "title": "Nouvo varyant Super Mexicano ak pwen bonis sou pi bon teren yo",
        "items": [
          "Kounye a ou ka chwazi Super Mexicano nan Konfigirasyon epi chanje pou li an dirèk pandan tounwa a, ak pè dapre klasman menm jan ak Mexicano Klasik.",
          "Depi gen 2 teren nan yon wonn oswa yon gwoup, chak ganyan sou premye teren an pran +2 pwen bonis epi sou 2yèm teren an +1 pwen bonis (match nil, match anile ak poz pa bay bonis; avèk 1 teren san bonis).",
          "Kolòn bonis la ak règ la parèt klè nan tablo an dirèk, sou lyen espektatè a ak nan mòd TV a, ansanm ak nouvo onglè eksplikasyon an ak \"Kijan nou jwe isit la\"."
        ]
      }
    }
  },
  {
    "id": "winner-archive-reserves-thumbs-qr",
    "version": "0.13.7",
    "date": "28.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Arquivo de vencedores, reservas no import, miniaturas leves e QR mais legível",
        "items": [
          "Torneios concluídos e arquivados exibem o pódio (1º a 3º lugar) por equipe fixa ou grupo colorido diretamente na visão geral, com filtro \"🏆 Vencedores\" e link direto para a página pública de resultados (/t/<slug>).",
          "A importação do Gripo / WhatsApp agora separa automaticamente nomes abaixo de \"Suplentes\", \"Reservas\" ou \"Lista de espera\" em uma seção própria desmarcada por padrão, para que você escolha quem entra.",
          "As grades da galeria e de gerenciamento de fotos carregam miniaturas Cloudinary 400×300 mais leves (com fallback automático), mantendo o WebP completo ao abrir a imagem em tela cheia.",
          "Os quatro modelos profissionais de flyer agora usam uma margem branca (quiet zone) de pelo menos 4 módulos ao redor do QR code para leitura confiável em cartazes inteiros."
        ]
      },
      "de": {
        "title": "Sieger-Archiv, Reserven beim Import, leichtere Foto-Thumbnails und lesbarere QR-Codes",
        "items": [
          "Abgeschlossene und archivierte Turniere zeigen das Podium (1. bis 3. Platz) für feste Teams oder farbige Gruppen direkt in der Übersicht, inklusive Filter \"🏆 Sieger\" und Direktlink zur Resultatseite (/t/<slug>).",
          "Der Gripo- / WhatsApp-Import sortiert Namen unter \"Suplentes\", \"Reservas\" oder \"Warteliste\" jetzt in eine eigene, standardmässig abgewählte Reserve-Sektion, aus der sich einzelne Spieler gezielt aktivieren lassen.",
          "Fotogalerie und Fotoverwaltung laden in der Übersicht leichtere 400×300 Cloudinary-Thumbnails (mit automatischem Fallback), während die Lightbox weiterhin das volle WebP-Foto anzeigt.",
          "Alle vier Pro-Flyer-Vorlagen halten jetzt mindestens 4 Module weisse Quiet-Zone rund um den QR-Code ein, damit Poster auch aus der Ferne zuverlässig gescannt werden."
        ]
      },
      "en": {
        "title": "Winner archive, import reserves section, lighter photo thumbnails and cleaner flyer QR codes",
        "items": [
          "Completed and archived tournaments now display their top-3 podium (per fixed team or colored group) directly in the tournament overview, with a \"🏆 Winners\" filter and a direct link to the public results page (/t/<slug>).",
          "Gripo / WhatsApp import now places entries under \"Suplentes\", \"Reservas\" or waiting-list headings into a dedicated reserve section that is unchecked by default so you can opt in individuals.",
          "Photo gallery and photo management grids now load lighter 400×300 Cloudinary thumbnails (with automatic fallback), while the lightbox keeps the full-resolution WebP image.",
          "All four pro flyer templates now enforce at least a 4-module white quiet zone around the QR code for reliable full-poster scanning."
        ]
      },
      "es": {
        "title": "Archivo de ganadores, sección de reservas al importar, miniaturas ligeras y QR más legible",
        "items": [
          "Los torneos finalizados y archivados muestran su podio (1.º a 3.º puesto) por pareja fija o grupo con color directamente en la vista general, con filtro \"🏆 Ganadores\" y enlace directo a la página pública de resultados (/t/<slug>).",
          "La importación de Gripo / WhatsApp ahora agrupa los nombres bajo \"Suplentes\", \"Reservas\" o lista de espera en una sección propia desmarcada por defecto para activar solo a quienes juegan.",
          "Las cuadrículas de la galería y de gestión de fotos cargan miniaturas Cloudinary 400×300 más ligeras (con respaldo automático), manteniendo el WebP completo en la vista ampliada.",
          "Las cuatro plantillas profesionales de flyer ahora aplican una zona tranquila blanca de al menos 4 módulos alrededor del código QR para escanear carteles completos con fiabilidad."
        ]
      },
      "fr": {
        "title": "Archives des vainqueurs, section réserves à l'import, miniatures légères et QR plus lisible",
        "items": [
          "Les tournois terminés et archivés affichent désormais leur podium (1re à 3e place) par équipe fixe ou groupe coloré dans l'aperçu, avec un filtre « 🏆 Vainqueurs » et un lien direct vers la page publique des résultats (/t/<slug>).",
          "L'import Gripo / WhatsApp place désormais les noms sous « Suplentes », « Reservas » ou liste d'attente dans une section réserves décochée par défaut afin de sélectionner uniquement les remplaçants souhaités.",
          "Les grilles de la galerie et de gestion des photos chargent des miniatures Cloudinary 400×300 plus légères (avec repli automatique), tout en conservant le WebP complet dans la visionneuse.",
          "Les quatre modèles pro de flyer respectent désormais une zone calme blanche d'au moins 4 modules autour du QR code pour un scan fiable sur toute l'affiche."
        ]
      },
      "it": {
        "title": "Archivio vincitori, sezione riserve nell'importazione, miniature leggere e QR più leggibile",
        "items": [
          "I tornei conclusi e archiviati mostrano ora il podio (1°–3° posto) per squadra fissa o gruppo colorato direttamente nella panoramica, con filtro \"🏆 Vincitori\" e link diretto alla pagina pubblica dei risultati (/t/<slug>).",
          "L'importazione Gripo / WhatsApp inserisce ora i nomi sotto \"Suplentes\", \"Reservas\" o lista d'attesa in una sezione riserve deselezionata per impostazione predefinita, così da includerli solo se necessario.",
          "Le griglie della galleria e gestione foto caricano miniature Cloudinary 400×300 più leggere (con fallback automatico), mantenendo l'immagine WebP completa nel lightbox.",
          "Tutti e quattro i modelli pro di volantino garantiscono ora almeno 4 moduli di quiet zone bianca attorno al codice QR per una scansione affidabile dell'intero poster."
        ]
      },
      "nl": {
        "title": "Winnaarsarchief, reservelijst bij import, lichtere fotominiaturen en beter scanbare QR-codes",
        "items": [
          "Afgeronde en gearchiveerde toernooien tonen hun top-3 podium (per vast team of gekleurde groep) direct in het overzicht, met een filter \"🏆 Winnaars\" en een directe link naar de openbare resultatenpagina (/t/<slug>).",
          "De Gripo / WhatsApp-import plaatst namen onder \"Suplentes\", \"Reservas\" of wachtlijst nu in een aparte reservesectie die standaard uitgevinkt is, zodat je reserves gericht kunt aanvinken.",
          "Fotogalerij en fotobeheer laden nu lichtere 400×300 Cloudinary-miniaturen (met automatische fallback), terwijl de lightbox de volledige WebP-foto blijft tonen.",
          "Alle vier de pro-flyersjablonen houden nu minimaal 4 modules witte quiet zone rond de QR-code aan voor betrouwbaar scannen van de volledige poster."
        ]
      },
      "pl": {
        "title": "Archiwum zwycięzców, sekcja rezerwowych w imporcie, lżejsze miniatury i czytelniejsze kody QR",
        "items": [
          "Zakończone i zarchiwizowane turnieje pokazują podium (miejsca 1–3) dla stałych par lub kolorowych grup bezpośrednio w przeglądzie, wraz z filtrem \"🏆 Zwycięzcy\" i bezpośrednim linkiem do strony wyników (/t/<slug>).",
          "Import Gripo / WhatsApp przenosi teraz wpisy spod nagłówków \"Suplentes\", \"Reservas\" lub listy rezerwowej do osobnej, domyślnie odznaczonej sekcji rezerwowych.",
          "Siatki galerii i zarządzania zdjęciami ładują teraz lżejsze miniatury Cloudinary 400×300 (z automatycznym powrotem do oryginału), a podgląd pełnoekranowy zachowuje pełny plik WebP.",
          "Wszystkie cztery szablony pro plakatów wymuszają teraz co najmniej 4-modułową białą strefę ochronną (quiet zone) wokół kodu QR dla niezawodnego skanowania."
        ]
      },
      "ru": {
        "title": "Архив победителей, раздел резерва в импорте, лёгкие миниатюры и более надёжный QR-код",
        "items": [
          "Завершённые и архивные турниры теперь показывают пьедестал (1–3 места) для постоянных пар или цветных групп прямо в обзоре, с фильтром «🏆 Победители» и прямой ссылкой на страницу результатов (/t/<slug>).",
          "Импорт Gripo / WhatsApp теперь выделяет имена под заголовками «Suplentes», «Reservas» или листа ожидания в отдельный раздел резерва со снятыми по умолчанию галочками.",
          "Сетки галереи и управления фотографиями теперь загружают лёгкие миниатюры Cloudinary 400×300 (с автоматическим откатом), сохраняя полное WebP-изображение в лайтбоксе.",
          "Все четыре про-шаблона афиш теперь соблюдают белую защитную зону не менее 4 модулей вокруг QR-кода для уверенного сканирования всего постера."
        ]
      },
      "sv": {
        "title": "Vinnararkiv, reservsektion i importen, lättare fotominiatyrer och tydligare QR-koder",
        "items": [
          "Avslutade och arkiverade turneringar visar nu sin topp-3 prispall (per fast lag eller färgkodad grupp) direkt i översikten, med filtret \"🏆 Vinnare\" och direktlänk till resultatsidan (/t/<slug>).",
          "Gripo / WhatsApp-importen lägger nu namn under \"Suplentes\", \"Reservas\" eller väntelista i en egen reservsektion som är avmarkerad som standard.",
          "Fotogalleriet och fotohanteringen laddar nu lättare 400×300 Cloudinary-miniatyrer (med automatisk fallback), medan ljuslådan behåller full WebP-upplösning.",
          "Alla fyra pro-affischmallar använder nu minst 4 modulers vit tyst zon runt QR-koden för pålitlig skanning av hela affischen."
        ]
      },
      "ht": {
        "title": "Achiv ganyan yo, seksyon rezèv nan enpòtasyon an, minyati pi lejè ak kòd QR pi klè",
        "items": [
          "Tounwa ki fini ak sa ki achive yo montre podyòm 1ye–3yèm plas yo (pou ekip fiks oswa gwoup ki gen koulè) dirèkteman nan apèsi a, ak filtè \"🏆 Ganyan yo\" ak lyen dirèk pou paj rezilta a (/t/<slug>).",
          "Enpòtasyon Gripo / WhatsApp la mete non ki anba \"Suplentes\", \"Reservas\" oswa lis datant nan yon seksyon rezèv apa ki pa koche pa defo pou ou ka chwazi ki moun ki antre.",
          "Griy galri foto a ak jesyon foto a chaje minyati Cloudinary 400×300 ki pi lejè (ak repli otomatik), pandan gwo imaj la kenbe tout kalite WebP li.",
          "Tout kat modèl afich pwofesyonèl yo gen kounye a yon maj blan omwen 4 modil alantou kòd QR la pou skane afich la fasil."
        ]
      }
    }
  },
  {
    "id": "mobile-group-layout",
    "version": "0.13.6",
    "date": "28.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Ajustes de layout móvel para grupos em telas estreitas",
        "items": [
          "No diálogo de desativação de grupo, os seletores de destino agora ocupam toda a largura em telas estreitas (até 480 px), exibindo o rótulo \"Nenhum grupo\" completo em 320 px e 390 px.",
          "Etiquetas e filtros com nomes de grupo muito longos agora quebram ou encurtam com reticências sem causar rolagem horizontal na Configuração, na tela ao vivo, na classificação e no filtro do modo TV."
        ]
      },
      "de": {
        "title": "Mobiles Layout für Gruppen auf schmalen Bildschirmen verbessert",
        "items": [
          "Im Dialog zum Deaktivieren einer Gruppe nutzen die Auswahlfelder auf schmalen Displays (bis 480 px) jetzt die volle Breite, sodass \"Keine Gruppe\" (und die anderen 10 Sprachen) bei 320 px und 390 px vollständig lesbar bleibt.",
          "Sehr lange Gruppennamen in Badges und Filter-Pills umbrechen oder kürzen sich sauber mit Auslassungspunkten ohne horizontales Scrollen in Setup, Live-Ansicht, Tabelle und TV-Filter."
        ]
      },
      "en": {
        "title": "Mobile layout polish for group selects and long group pills",
        "items": [
          "In the group deactivation dialog, player reassignment selects now span the full dialog width on narrow phones (up to 480 px) so \"No group\" and its translations in all 11 languages remain fully visible at 320 px and 390 px.",
          "Very long group names in pills and badges now wrap or truncate cleanly with ellipsis (with full-name tooltips) without horizontal overflow in Setup, live view, standings, and TV mode."
        ]
      },
      "es": {
        "title": "Mejoras de diseño móvil para grupos en pantallas estrechas",
        "items": [
          "En el diálogo para desactivar un grupo, los selectores de destino ahora ocupan todo el ancho en teléfonos estrechos (hasta 480 px), mostrando \"Sin grupo\" completo a 320 px y 390 px.",
          "Los nombres de grupo muy largos en insignias y filtros ahora se ajustan o acortan con puntos suspensivos sin provocar desplazamiento horizontal en Configuración, vista en vivo, clasificación y modo TV."
        ]
      },
      "fr": {
        "title": "Amélioration de l'affichage mobile des groupes sur écrans étroits",
        "items": [
          "Dans la boîte de désactivation d'un groupe, les listes de réaffectation occupent désormais toute la largeur sur les téléphones étroits (jusqu'à 480 px) afin que « Aucun groupe » reste entièrement lisible en 320 px et 390 px.",
          "Les noms de groupe très longs dans les badges et filtres passent à la ligne ou se tronquent proprement sans défilement horizontal dans la configuration, la vue en direct, le classement et le mode TV."
        ]
      },
      "it": {
        "title": "Layout mobile perfezionato per gruppi su schermi stretti",
        "items": [
          "Nella finestra di disattivazione del gruppo, i menu di riassegnazione occupano ora l'intera larghezza sugli schermi stretti (fino a 480 px), mostrando per intero \"Nessun gruppo\" a 320 px e 390 px.",
          "I nomi di gruppo molto lunghi in badge e filtri ora vanno a capo o si troncano con puntini senza scorrimento orizzontale in Configurazione, vista live, classifica e modalità TV."
        ]
      },
      "nl": {
        "title": "Mobiele lay-out voor groepen verbeterd op smalle schermen",
        "items": [
          "In het dialoogvenster om een groep te deactiveren gebruiken de keuzelijsten nu de volledige breedte op smalle telefoons (tot 480 px), zodat \"Geen groep\" volledig zichtbaar blijft op 320 px en 390 px.",
          "Zeer lange groepsnamen in badges en filterknoppen breken of korten nu netjes af zonder horizontaal scrollen in Instellingen, liveweergave, stand en tv-modus."
        ]
      },
      "pl": {
        "title": "Poprawki układu mobilnego dla grup na wąskich ekranach",
        "items": [
          "W oknie dezaktywacji grupy listy wyboru docelowej grupy zajmują teraz pełną szerokość na wąskich telefonach (do 480 px), dzięki czemu etykieta \"Bez grupy\" jest w pełni widoczna przy 320 px i 390 px.",
          "Bardzo długie nazwy grup w etykietach i filtrach zawijają się lub skracają wielokropkiem bez poziomego przewijania w konfiguracji, widoku na żywo, tabeli i trybie TV."
        ]
      },
      "ru": {
        "title": "Улучшена мобильная вёрстка групп на узких экранах",
        "items": [
          "В диалоге отключения группы списки переназначения теперь занимают всю ширину на узких телефонах (до 480 px), поэтому подпись \"Без группы\" полностью помещается при 320 px и 390 px.",
          "Очень длинные названия групп в бейджах и фильтрах теперь аккуратно переносятся или обрезаются многоточием без горизонтальной прокрутки в настройках, live-экране, таблице и режиме ТВ."
        ]
      },
      "sv": {
        "title": "Mobil layout förbättrad för grupper på smala skärmar",
        "items": [
          "I dialogen för att inaktivera en grupp tar väljarna nu hela bredden på smala telefoner (upp till 480 px) så att \"Ingen grupp\" syns helt vid 320 px och 390 px.",
          "Mycket långa gruppnamn i etiketter och filter bryts eller kortas av snyggt med ellips utan horisontell skrollning i inställningar, livevy, tabell och TV-läge."
        ]
      },
      "ht": {
        "title": "Amelyorasyon afichaj mobil pou gwoup sou ti ekran",
        "items": [
          "Nan fenèt dezaktivasyon gwoup la, lis chwa yo pran tout lajè a kounye a sou telefòn etwat (jiska 480 px) pou \"Pa gen gwoup\" parèt nèt nan 320 px ak 390 px.",
          "Non gwoup ki trè long nan badj ak bouton filtè yo kounye a kase liy oswa koupe pwòp san defile agoch-adwat nan Konfigirasyon, vi an dirèk, klasman ak mòd TV."
        ]
      }
    }
  },
  {
    "id": "import-recall-and-colors",
    "version": "0.13.5",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Importação reconhece mais nomes, novas cores de grupo e novo título",
        "items": [
          "A importação por copiar e colar ou por captura de tela volta a reconhecer nomes com emojis antes ou depois, como \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" ou \"SERGIO 🍷\", além de listas numeradas sem espaço (\"19-Caio\"), observações entre parênteses (\"Ana (confirmada)\") e horários no fim da linha lidos pelo OCR (\"24-Beto 11:03\").",
          "Uma linha como \"Nível intermediário.\" agora é reconhecida como o grupo \"Intermediário\", enquanto níveis como \"Nível 2\" continuam iguais.",
          "Nas cores de grupo, o roxo passou para a 3ª posição e o amarelo para a 4ª. O dourado, quase igual ao amarelo, foi substituído por laranja. Cores já salvas continuam válidas.",
          "O cartão de importação agora se chama \"Importar Gripo / WhatsApp\"."
        ]
      },
      "de": {
        "title": "Import erkennt mehr Namen, neue Gruppenfarben und neuer Titel",
        "items": [
          "Der Import per Kopieren und Einfügen oder per Screenshot erkennt wieder Namen mit Emojis davor oder danach, etwa \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" oder \"SERGIO 🍷\", sowie nummerierte Listen ohne Leerzeichen (\"19-Caio\"), Hinweise in Klammern (\"Ana (confirmada)\") und vom OCR gelesene Uhrzeiten am Zeilenende (\"24-Beto 11:03\").",
          "Eine Zeile wie \"Nível intermediário.\" wird jetzt als Gruppe \"Intermediário\" erkannt, während Stufen wie \"Nível 2\" gleich bleiben.",
          "Bei den Gruppenfarben steht Violett jetzt an 3. und Gelb an 4. Stelle. Das Gold, das fast wie das Gelb aussah, wurde durch Orange ersetzt. Bereits gespeicherte Farben bleiben gültig.",
          "Die Importkarte heisst jetzt \"Gripo / WhatsApp importieren\"."
        ]
      },
      "en": {
        "title": "Import recognizes more names, new group colors and a new title",
        "items": [
          "Copy-and-paste and screenshot import again recognizes names with emojis before or after them, such as \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" or \"SERGIO 🍷\", as well as numbered lists without a space (\"19-Caio\"), notes in parentheses (\"Ana (confirmada)\") and message times at the end of a line read by OCR (\"24-Beto 11:03\").",
          "A line such as \"Nível intermediário.\" is now recognized as the group \"Intermediário\", while levels such as \"Nível 2\" stay unchanged.",
          "In the group colors, purple moved to 3rd place and yellow to 4th. The gold that looked almost identical to the yellow was replaced by orange. Previously saved colors remain valid.",
          "The import card is now titled \"Import Gripo / WhatsApp\"."
        ]
      },
      "es": {
        "title": "La importación reconoce más nombres, nuevos colores de grupo y nuevo título",
        "items": [
          "La importación por copiar y pegar o por captura de pantalla vuelve a reconocer nombres con emojis delante o detrás, como \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" o \"SERGIO 🍷\", además de listas numeradas sin espacio (\"19-Caio\"), notas entre paréntesis (\"Ana (confirmada)\") y horas al final de la línea leídas por el OCR (\"24-Beto 11:03\").",
          "Una línea como \"Nível intermediário.\" ahora se reconoce como el grupo \"Intermediário\", mientras que niveles como \"Nível 2\" no cambian.",
          "En los colores de grupo, el morado pasó al 3.º lugar y el amarillo al 4.º. El dorado, casi igual al amarillo, se sustituyó por naranja. Los colores ya guardados siguen siendo válidos.",
          "La tarjeta de importación ahora se llama \"Importar Gripo / WhatsApp\"."
        ]
      },
      "fr": {
        "title": "L'import reconnaît plus de noms, nouvelles couleurs de groupe et nouveau titre",
        "items": [
          "L'import par copier-coller ou par capture d'écran reconnaît de nouveau les noms précédés ou suivis d'emojis, comme « 🎾 Viktor », « Ana 🎾 », « Otávio🇧🇪 » ou « SERGIO 🍷 », ainsi que les listes numérotées sans espace (« 19-Caio »), les notes entre parenthèses (« Ana (confirmada) ») et les heures en fin de ligne lues par l'OCR (« 24-Beto 11:03 »).",
          "Une ligne comme « Nível intermediário. » est désormais reconnue comme le groupe « Intermediário », tandis que les niveaux comme « Nível 2 » restent inchangés.",
          "Dans les couleurs de groupe, le violet passe en 3e position et le jaune en 4e. Le doré, presque identique au jaune, a été remplacé par de l'orange. Les couleurs déjà enregistrées restent valides.",
          "La carte d'import s'appelle désormais « Importer Gripo / WhatsApp »."
        ]
      },
      "it": {
        "title": "L'importazione riconosce più nomi, nuovi colori dei gruppi e nuovo titolo",
        "items": [
          "L'importazione tramite copia e incolla o screenshot riconosce di nuovo i nomi con emoji prima o dopo, come \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" o \"SERGIO 🍷\", oltre agli elenchi numerati senza spazio (\"19-Caio\"), alle note tra parentesi (\"Ana (confirmada)\") e agli orari a fine riga letti dall'OCR (\"24-Beto 11:03\").",
          "Una riga come \"Nível intermediário.\" viene ora riconosciuta come gruppo \"Intermediário\", mentre livelli come \"Nível 2\" restano invariati.",
          "Nei colori dei gruppi, il viola passa al 3° posto e il giallo al 4°. L'oro, quasi identico al giallo, è stato sostituito dall'arancione. I colori già salvati restano validi.",
          "La scheda di importazione ora si chiama \"Importa Gripo / WhatsApp\"."
        ]
      },
      "nl": {
        "title": "Import herkent meer namen, nieuwe groepskleuren en nieuwe titel",
        "items": [
          "De import via kopiëren en plakken of via een screenshot herkent weer namen met emoji ervoor of erachter, zoals \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" of \"SERGIO 🍷\", plus genummerde lijsten zonder spatie (\"19-Caio\"), opmerkingen tussen haakjes (\"Ana (confirmada)\") en door OCR gelezen tijden aan het einde van een regel (\"24-Beto 11:03\").",
          "Een regel zoals \"Nível intermediário.\" wordt nu herkend als de groep \"Intermediário\", terwijl niveaus zoals \"Nível 2\" gelijk blijven.",
          "Bij de groepskleuren staat paars nu op de 3e plaats en geel op de 4e. Het goud dat bijna gelijk was aan het geel is vervangen door oranje. Eerder opgeslagen kleuren blijven geldig.",
          "De importkaart heet nu \"Gripo / WhatsApp importeren\"."
        ]
      },
      "pl": {
        "title": "Import rozpoznaje więcej nazwisk, nowe kolory grup i nowy tytuł",
        "items": [
          "Import przez kopiuj i wklej lub zrzut ekranu ponownie rozpoznaje nazwiska z emoji przed lub po nich, np. \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" lub \"SERGIO 🍷\", a także listy numerowane bez spacji (\"19-Caio\"), uwagi w nawiasach (\"Ana (confirmada)\") i godziny na końcu wiersza odczytane przez OCR (\"24-Beto 11:03\").",
          "Wiersz taki jak \"Nível intermediário.\" jest teraz rozpoznawany jako grupa \"Intermediário\", a poziomy takie jak \"Nível 2\" pozostają bez zmian.",
          "W kolorach grup fioletowy przesunął się na 3. miejsce, a żółty na 4. Złoty, niemal identyczny z żółtym, zastąpiono pomarańczowym. Zapisane wcześniej kolory pozostają ważne.",
          "Karta importu nazywa się teraz \"Importuj Gripo / WhatsApp\"."
        ]
      },
      "ru": {
        "title": "Импорт распознаёт больше имён, новые цвета групп и новый заголовок",
        "items": [
          "Импорт через копирование и вставку или снимок экрана снова распознаёт имена с эмодзи до или после них, например \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" или \"SERGIO 🍷\", а также нумерованные списки без пробела (\"19-Caio\"), пометки в скобках (\"Ana (confirmada)\") и время в конце строки, считанное OCR (\"24-Beto 11:03\").",
          "Строка вида \"Nível intermediário.\" теперь распознаётся как группа \"Intermediário\", а уровни вида \"Nível 2\" остаются без изменений.",
          "В цветах групп фиолетовый переместился на 3-е место, а жёлтый на 4-е. Золотой, почти неотличимый от жёлтого, заменён оранжевым. Ранее сохранённые цвета остаются действительными.",
          "Карточка импорта теперь называется \"Импорт Gripo / WhatsApp\"."
        ]
      },
      "sv": {
        "title": "Importen känner igen fler namn, nya gruppfärger och ny titel",
        "items": [
          "Import via kopiera och klistra in eller skärmbild känner återigen igen namn med emoji före eller efter, till exempel \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" eller \"SERGIO 🍷\", samt numrerade listor utan mellanslag (\"19-Caio\"), anteckningar inom parentes (\"Ana (confirmada)\") och tider i slutet av raden som lästs av OCR (\"24-Beto 11:03\").",
          "En rad som \"Nível intermediário.\" känns nu igen som gruppen \"Intermediário\", medan nivåer som \"Nível 2\" förblir oförändrade.",
          "Bland gruppfärgerna har lila flyttats till plats 3 och gul till plats 4. Guldet som såg nästan likadant ut som det gula har ersatts med orange. Tidigare sparade färger gäller fortfarande.",
          "Importkortet heter nu \"Importera Gripo / WhatsApp\"."
        ]
      },
      "ht": {
        "title": "Enpòtasyon an rekonèt plis non, nouvo koulè gwoup ak nouvo tit",
        "items": [
          "Enpòtasyon pa kopye-kole oswa ak yon foto ekran rekonèt ankò non ki gen emoji devan oswa dèyè yo, tankou \"🎾 Viktor\", \"Ana 🎾\", \"Otávio🇧🇪\" oswa \"SERGIO 🍷\", ansanm ak lis ki gen nimewo san espas (\"19-Caio\"), nòt ant parantèz (\"Ana (confirmada)\") ak lè nan fen liy OCR li (\"24-Beto 11:03\").",
          "Yon liy tankou \"Nível intermediário.\" kounye a rekonèt kòm gwoup \"Intermediário\", pandan nivo tankou \"Nível 2\" rete menm jan.",
          "Nan koulè gwoup yo, mov la pase nan 3yèm plas epi jòn nan nan 4yèm plas. Koulè lò a, ki te prèske menm ak jòn nan, ranplase ak zoranj. Koulè ki te deja anrejistre yo rete valab.",
          "Kat enpòtasyon an rele kounye a \"Enpòte Gripo / WhatsApp\"."
        ]
      }
    }
  },
  {
    "id": "gripo-ocr-checkboxes",
    "version": "0.13.4",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Importação do Gripo e do WhatsApp mais precisa, com caixas de seleção reversíveis",
        "items": [
          "A importação por captura de tela, texto colado ou exportação de conversa do WhatsApp agora filtra elementos do chat, como o cabeçalho do grupo, separadores de dia, rótulos de mídia, status e frases. Uma linha só vira grupo quando é realmente um rótulo de grupo ou categoria, como \"Grupo A\" ou \"Iniciante\", e títulos de reservas não viram grupos.",
          "Na pré-visualização da importação, cada grupo e cada jogador tem uma caixa de seleção no lugar do botão de remover. Ao desmarcar, a linha continua visível e esmaecida, e basta marcar de novo para incluí-la antes de importar.",
          "Quando grupos são detectados, a opção \"Somente jogadores (ignorar grupos)\" importa todos os jogadores marcados sem criar nem atribuir grupos."
        ]
      },
      "de": {
        "title": "Genauerer Gripo- und WhatsApp-Import mit umkehrbaren Checkboxen",
        "items": [
          "Der Import aus Screenshots, eingefügtem Text oder WhatsApp-Chat-Exporten filtert jetzt Chat-Elemente wie Gruppenkopf, Tagestrenner, Medienbeschriftungen, Status und Sätze heraus. Eine Zeile wird nur dann zur Gruppe, wenn sie wirklich eine Gruppen- oder Kategoriebezeichnung ist, etwa \"Grupo A\" oder \"Iniciante\", und Überschriften für Reservespieler werden keine Gruppen.",
          "In der Importvorschau hat jede Gruppe und jeder Spieler eine Checkbox statt des Entfernen-Buttons. Wird sie abgewählt, bleibt die Zeile sichtbar und ausgegraut, und ein erneutes Anhaken nimmt sie vor dem Import wieder auf.",
          "Wenn Gruppen erkannt wurden, importiert die Option \"Nur Spieler (ohne Gruppen)\" alle angehakten Spieler, ohne Gruppen anzulegen oder zuzuweisen."
        ]
      },
      "en": {
        "title": "More accurate Gripo and WhatsApp import with reversible checkboxes",
        "items": [
          "Import from screenshots, pasted text or WhatsApp chat exports now filters out chat elements such as the group header, day separators, media labels, status texts and sentences. A line only becomes a group when it really is a group or category label, such as \"Grupo A\" or \"Iniciante\", and reserve headings no longer become groups.",
          "In the import preview, every group and every player has a checkbox instead of the remove button. When unchecked, the row stays visible and dimmed, and checking it again includes it before the import.",
          "When groups were detected, the \"Players only (ignore groups)\" option imports all checked players without creating or assigning groups."
        ]
      },
      "es": {
        "title": "Importación de Gripo y WhatsApp más precisa, con casillas reversibles",
        "items": [
          "La importación desde capturas de pantalla, texto pegado o exportaciones de chat de WhatsApp ahora filtra elementos del chat como el encabezado del grupo, los separadores de día, las etiquetas de medios, los estados y las frases. Una línea solo se convierte en grupo cuando realmente es una etiqueta de grupo o categoría, como \"Grupo A\" o \"Iniciante\", y los títulos de reservas ya no se convierten en grupos.",
          "En la vista previa de la importación, cada grupo y cada jugador tiene una casilla de selección en lugar del botón de eliminar. Al desmarcarla, la fila sigue visible y atenuada, y basta con volver a marcarla para incluirla antes de importar.",
          "Cuando se detectan grupos, la opción \"Solo jugadores (ignorar grupos)\" importa todos los jugadores marcados sin crear ni asignar grupos."
        ]
      },
      "fr": {
        "title": "Import Gripo et WhatsApp plus précis, avec des cases à cocher réversibles",
        "items": [
          "L’import depuis des captures d’écran, du texte collé ou des exportations de discussion WhatsApp filtre désormais les éléments de la discussion comme l’en-tête du groupe, les séparateurs de jour, les libellés de médias, les statuts et les phrases. Une ligne ne devient un groupe que si elle est vraiment un libellé de groupe ou de catégorie, comme « Grupo A » ou « Iniciante », et les titres de remplaçants ne deviennent plus des groupes.",
          "Dans l’aperçu de l’import, chaque groupe et chaque joueur dispose d’une case à cocher à la place du bouton de suppression. Si elle est décochée, la ligne reste visible et grisée, et il suffit de la recocher pour l’inclure avant l’import.",
          "Lorsque des groupes ont été détectés, l’option « Joueurs uniquement (ignorer les groupes) » importe tous les joueurs cochés sans créer ni attribuer de groupes."
        ]
      },
      "it": {
        "title": "Importazione da Gripo e WhatsApp più precisa, con caselle reversibili",
        "items": [
          "L’importazione da screenshot, testo incollato o esportazioni di chat di WhatsApp ora filtra gli elementi della chat come l’intestazione del gruppo, i separatori dei giorni, le etichette dei media, gli stati e le frasi. Una riga diventa un gruppo solo se è davvero un’etichetta di gruppo o di categoria, come \"Grupo A\" o \"Iniciante\", e le intestazioni delle riserve non diventano più gruppi.",
          "Nell’anteprima dell’importazione, ogni gruppo e ogni giocatore ha una casella di selezione al posto del pulsante di rimozione. Se viene deselezionata, la riga resta visibile e attenuata, e basta riselezionarla per includerla prima dell’importazione.",
          "Quando vengono rilevati dei gruppi, l’opzione \"Solo giocatori (ignora gruppi)\" importa tutti i giocatori selezionati senza creare né assegnare gruppi."
        ]
      },
      "nl": {
        "title": "Nauwkeurigere Gripo- en WhatsApp-import met omkeerbare selectievakjes",
        "items": [
          "De import uit screenshots, geplakte tekst of WhatsApp-chatexports filtert nu chatelementen zoals de groepskop, dagscheidingen, medialabels, statussen en zinnen weg. Een regel wordt alleen een groep als het echt een groeps- of categorielabel is, zoals \"Grupo A\" of \"Iniciante\", en koppen voor reserves worden geen groepen meer.",
          "In het importvoorbeeld heeft elke groep en elke speler een selectievakje in plaats van de verwijderknop. Als het wordt uitgevinkt, blijft de regel zichtbaar en gedimd, en door het opnieuw aan te vinken wordt de regel vóór de import weer opgenomen.",
          "Als er groepen zijn herkend, importeert de optie \"Alleen spelers (groepen negeren)\" alle aangevinkte spelers zonder groepen aan te maken of toe te wijzen."
        ]
      },
      "pl": {
        "title": "Dokładniejszy import z Gripo i WhatsAppa z odwracalnymi polami wyboru",
        "items": [
          "Import ze zrzutów ekranu, wklejonego tekstu lub eksportów czatu WhatsApp odfiltrowuje teraz elementy czatu, takie jak nagłówek grupy, separatory dni, etykiety multimediów, statusy i zdania. Wiersz staje się grupą tylko wtedy, gdy naprawdę jest etykietą grupy lub kategorii, np. \"Grupo A\" lub \"Iniciante\", a nagłówki rezerwowych nie stają się już grupami.",
          "W podglądzie importu każda grupa i każdy gracz ma pole wyboru zamiast przycisku usuwania. Po odznaczeniu wiersz pozostaje widoczny i wyszarzony, a ponowne zaznaczenie znów uwzględnia go przed importem.",
          "Gdy wykryto grupy, opcja \"Tylko gracze (ignoruj grupy)\" importuje wszystkich zaznaczonych graczy bez tworzenia ani przypisywania grup."
        ]
      },
      "ru": {
        "title": "Более точный импорт из Gripo и WhatsApp с обратимыми флажками",
        "items": [
          "Импорт из снимков экрана, вставленного текста или экспорта чата WhatsApp теперь отфильтровывает элементы чата, такие как заголовок группы, разделители дней, подписи медиафайлов, статусы и фразы. Строка становится группой только тогда, когда она действительно является названием группы или категории, например \"Grupo A\" или \"Iniciante\", а заголовки запасных игроков больше не становятся группами.",
          "В предварительном просмотре импорта у каждой группы и каждого игрока есть флажок вместо кнопки удаления. Если флажок снят, строка остаётся видимой и приглушённой, а повторная установка флажка снова включает её перед импортом.",
          "Если были обнаружены группы, опция \"Только игроки (игнорировать группы)\" импортирует всех отмеченных игроков без создания и назначения групп."
        ]
      },
      "sv": {
        "title": "Mer exakt import från Gripo och WhatsApp med reversibla kryssrutor",
        "items": [
          "Import från skärmbilder, inklistrad text eller WhatsApp-chattexporter filtrerar nu bort chattelement som grupprubriken, dagsavgränsare, medieetiketter, statusar och meningar. En rad blir bara en grupp när den verkligen är en grupp- eller kategorietikett, till exempel \"Grupo A\" eller \"Iniciante\", och rubriker för reserver blir inte längre grupper.",
          "I importförhandsvisningen har varje grupp och varje spelare en kryssruta i stället för borttagningsknappen. Om den avmarkeras förblir raden synlig och nedtonad, och genom att markera den igen tas den med före importen.",
          "När grupper har hittats importerar alternativet \"Endast spelare (ignorera grupper)\" alla markerade spelare utan att skapa eller tilldela grupper."
        ]
      },
      "ht": {
        "title": "Enpòtasyon Gripo ak WhatsApp pi presi, ak kaz pou koche ki ka chanje",
        "items": [
          "Enpòtasyon apati foto ekran, tèks kole oswa ekspòtasyon konvèsasyon WhatsApp kounye a retire eleman konvèsasyon yo tankou tèt gwoup la, separasyon jou yo, etikèt medya yo, estati yo ak fraz yo. Yon liy vin yon gwoup sèlman lè li vrèman yon non gwoup oswa kategori, tankou \"Grupo A\" oswa \"Iniciante\", epi tit pou jwè rezèv yo pa vin gwoup ankò.",
          "Nan apèsi enpòtasyon an, chak gwoup ak chak jwè gen yon kaz pou koche nan plas bouton retire a. Si ou dekoche li, liy lan rete vizib epi li vin pi pal, epi si ou koche li ankò li antre ankò anvan enpòtasyon an.",
          "Lè gwoup yo detekte, opsyon \"Jwè sèlman (inyore gwoup)\" enpòte tout jwè ki koche yo san kreye oswa bay gwoup."
        ]
      }
    }
  },
  {
    "id": "photo-smart-target",
    "version": "0.13.3",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Compressão inteligente de fotos para cerca de 300 KB",
        "items": [
          "As fotos do torneio agora são otimizadas no navegador para cerca de 300 KB (no máximo aprox. 350 KB) com até 1600 px no lado mais longo, para que a galeria carregue rápido no celular e no computador com boa nitidez.",
          "Fotos que já têm 300 KB ou menos são preservadas com cuidado em WebP com qualidade 0,92 (até 1600 px). Fotos maiores começam em 1600 px com qualidade 0,82 e, se necessário, diminuem aos poucos a qualidade e depois o tamanho para 1280 px.",
          "O limite por foto enviada volta de 10 MB para 5 MB. Como a foto é redesenhada, os dados EXIF originais continuam sendo removidos."
        ]
      },
      "de": {
        "title": "Smarte Fotokomprimierung auf ca. 300 KB",
        "items": [
          "Turnierfotos werden im Browser jetzt auf ca. 300 KB optimiert (höchstens ca. 350 KB) mit bis zu 1600 px an der längsten Seite, damit die Galerie auf Handy und Computer schnell lädt und trotzdem gut scharf bleibt.",
          "Fotos, die schon 300 KB oder kleiner sind, werden schonend als WebP mit Qualität 0,92 übernommen (bis 1600 px). Grössere Fotos starten bei 1600 px mit Qualität 0,82 und senken bei Bedarf schrittweise die Qualität und danach die Grösse auf 1280 px.",
          "Das Limit pro hochgeladenem Foto geht von 10 MB zurück auf 5 MB. Weil das Foto neu gezeichnet wird, werden die ursprünglichen EXIF-Daten weiterhin entfernt."
        ]
      },
      "en": {
        "title": "Smart photo compression to about 300 KB",
        "items": [
          "Tournament photos are now optimized in the browser to about 300 KB (at most about 350 KB) with up to 1600 px on the longest edge, so the gallery loads quickly on phones and computers while staying nicely sharp.",
          "Photos that are already 300 KB or smaller are kept gently as WebP at quality 0.92 (up to 1600 px). Larger photos start at 1600 px and quality 0.82 and, if needed, step down the quality and then the size to 1280 px.",
          "The limit per uploaded photo goes back from 10 MB to 5 MB. Because the photo is redrawn, the original EXIF data is still removed."
        ]
      },
      "es": {
        "title": "Compresión inteligente de fotos a unos 300 KB",
        "items": [
          "Las fotos del torneo ahora se optimizan en el navegador a unos 300 KB (como máximo aprox. 350 KB) con hasta 1600 px en el lado más largo, para que la galería cargue rápido en el móvil y en el ordenador con buena nitidez.",
          "Las fotos que ya tienen 300 KB o menos se conservan con cuidado en WebP con calidad 0,92 (hasta 1600 px). Las fotos más grandes empiezan en 1600 px con calidad 0,82 y, si hace falta, bajan poco a poco la calidad y después el tamaño a 1280 px.",
          "El límite por foto subida vuelve de 10 MB a 5 MB. Como la foto se vuelve a dibujar, los datos EXIF originales se siguen eliminando."
        ]
      },
      "fr": {
        "title": "Compression intelligente des photos à environ 300 Ko",
        "items": [
          "Les photos du tournoi sont désormais optimisées dans le navigateur à environ 300 Ko (au plus env. 350 Ko) avec jusqu’à 1600 px sur le côté le plus long, afin que la galerie se charge rapidement sur téléphone et ordinateur tout en restant bien nette.",
          "Les photos qui font déjà 300 Ko ou moins sont conservées avec ménagement en WebP avec une qualité de 0,92 (jusqu’à 1600 px). Les photos plus grandes commencent à 1600 px avec une qualité de 0,82 et, si nécessaire, baissent progressivement la qualité puis la taille à 1280 px.",
          "La limite par photo envoyée repasse de 10 Mo à 5 Mo. Comme la photo est redessinée, les données EXIF d’origine sont toujours supprimées."
        ]
      },
      "it": {
        "title": "Compressione intelligente delle foto a circa 300 KB",
        "items": [
          "Le foto del torneo ora vengono ottimizzate nel browser a circa 300 KB (al massimo circa 350 KB) con fino a 1600 px sul lato più lungo, così la galleria si carica velocemente su smartphone e computer restando ben nitida.",
          "Le foto che hanno già 300 KB o meno vengono conservate con delicatezza in WebP con qualità 0,92 (fino a 1600 px). Le foto più grandi partono da 1600 px con qualità 0,82 e, se serve, riducono gradualmente la qualità e poi la dimensione a 1280 px.",
          "Il limite per foto caricata torna da 10 MB a 5 MB. Poiché la foto viene ridisegnata, i dati EXIF originali continuano a essere rimossi."
        ]
      },
      "nl": {
        "title": "Slimme fotocompressie naar ongeveer 300 KB",
        "items": [
          "Toernooifoto’s worden nu in de browser geoptimaliseerd naar ongeveer 300 KB (hoogstens ca. 350 KB) met tot 1600 px aan de langste zijde, zodat de galerij snel laadt op telefoon en computer en toch mooi scherp blijft.",
          "Foto’s die al 300 KB of kleiner zijn, worden voorzichtig behouden als WebP met kwaliteit 0,92 (tot 1600 px). Grotere foto’s beginnen bij 1600 px met kwaliteit 0,82 en verlagen zo nodig stapsgewijs de kwaliteit en daarna de grootte naar 1280 px.",
          "De limiet per geüploade foto gaat van 10 MB terug naar 5 MB. Omdat de foto opnieuw wordt getekend, worden de oorspronkelijke EXIF-gegevens nog steeds verwijderd."
        ]
      },
      "pl": {
        "title": "Inteligentna kompresja zdjęć do ok. 300 KB",
        "items": [
          "Zdjęcia z turnieju są teraz optymalizowane w przeglądarce do ok. 300 KB (najwyżej ok. 350 KB) z maksymalnie 1600 px na dłuższym boku, dzięki czemu galeria szybko ładuje się na telefonie i komputerze, a zdjęcia pozostają wyraźne.",
          "Zdjęcia, które mają już 300 KB lub mniej, są zachowywane łagodnie jako WebP z jakością 0,92 (do 1600 px). Większe zdjęcia zaczynają od 1600 px z jakością 0,82 i w razie potrzeby stopniowo obniżają jakość, a potem rozmiar do 1280 px.",
          "Limit na przesłane zdjęcie wraca z 10 MB do 5 MB. Ponieważ zdjęcie jest rysowane od nowa, oryginalne dane EXIF są nadal usuwane."
        ]
      },
      "ru": {
        "title": "Умное сжатие фото примерно до 300 КБ",
        "items": [
          "Фотографии турнира теперь оптимизируются в браузере примерно до 300 КБ (не более примерно 350 КБ) с размером до 1600 px по длинной стороне, чтобы галерея быстро загружалась на телефоне и компьютере и оставалась чёткой.",
          "Фото, которые уже весят 300 КБ или меньше, бережно сохраняются в WebP с качеством 0,92 (до 1600 px). Более крупные фото начинаются с 1600 px и качества 0,82 и при необходимости постепенно снижают качество, а затем размер до 1280 px.",
          "Лимит на одно загружаемое фото возвращается с 10 МБ к 5 МБ. Поскольку фото перерисовывается, исходные данные EXIF по-прежнему удаляются."
        ]
      },
      "sv": {
        "title": "Smart fotokomprimering till cirka 300 KB",
        "items": [
          "Turneringsfoton optimeras nu i webbläsaren till cirka 300 KB (högst ca 350 KB) med upp till 1600 px på längsta sidan, så att galleriet laddas snabbt på mobil och dator och ändå blir snyggt skarpt.",
          "Foton som redan är 300 KB eller mindre behålls varsamt som WebP med kvalitet 0,92 (upp till 1600 px). Större foton börjar på 1600 px med kvalitet 0,82 och sänker vid behov kvaliteten stegvis och därefter storleken till 1280 px.",
          "Gränsen per uppladdat foto går tillbaka från 10 MB till 5 MB. Eftersom fotot ritas om tas de ursprungliga EXIF-uppgifterna fortfarande bort."
        ]
      },
      "ht": {
        "title": "Konpresyon entelijan foto yo a apeprè 300 KB",
        "items": [
          "Kounye a, foto tounwa yo optimize nan navigatè a a apeprè 300 KB (maksimòm apeprè 350 KB) ak jiska 1600 px sou bò ki pi long lan, pou galri a chaje vit sou telefòn ak òdinatè epi rete byen klè.",
          "Foto ki deja gen 300 KB oswa mwens yo kenbe ak anpil swen an WebP ak kalite 0,92 (jiska 1600 px). Foto ki pi gwo yo kòmanse nan 1600 px ak kalite 0,82 epi, si sa nesesè, yo bese kalite a ti pa ti pa epi apre sa gwosè a rive 1280 px.",
          "Limit pou chak foto ki voye a retounen soti 10 MB rive 5 MB. Paske foto a redesine, done EXIF orijinal yo toujou efase."
        ]
      }
    }
  },
  {
    "id": "photo-quality-4k",
    "version": "0.13.2",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Fotos do torneio em qualidade quase original",
        "items": [
          "As fotos do torneio agora mantêm até 4096 px no lado mais longo (antes 2048 px), então fotos de celular de 12 MP são enviadas na resolução original, e são salvas em WebP com qualidade 0,95 (antes 0,90).",
          "O limite por foto enviada sobe de 5 MB para 10 MB, dentro do plano gratuito do Cloudinary. Se uma foto passar de 10 MB, a qualidade só diminui aos poucos (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "de": {
        "title": "Turnierfotos in nahezu Originalqualität",
        "items": [
          "Turnierfotos behalten jetzt bis zu 4096 px an der längsten Seite (vorher 2048 px), sodass 12-MP-Handyfotos in ihrer Originalauflösung hochgeladen werden, und werden als WebP mit Qualität 0,95 gespeichert (vorher 0,90).",
          "Das Limit pro hochgeladenem Foto steigt von 5 MB auf 10 MB, innerhalb des kostenlosen Cloudinary-Tarifs. Falls ein Foto über 10 MB gross ist, sinkt die Qualität nur schrittweise (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "en": {
        "title": "Tournament photos in near-original quality",
        "items": [
          "Tournament photos now keep up to 4096 px on the longest edge (previously 2048 px), so 12 MP phone photos are uploaded at their native resolution, and are saved as WebP at quality 0.95 (previously 0.90).",
          "The limit per uploaded photo rises from 5 MB to 10 MB, within the Cloudinary Free tier. If a photo is larger than 10 MB, the quality only steps down gently (0.92, 0.88, 0.84, 0.78)."
        ]
      },
      "es": {
        "title": "Fotos del torneo en calidad casi original",
        "items": [
          "Las fotos del torneo ahora conservan hasta 4096 px en el lado más largo (antes 2048 px), por lo que las fotos de móvil de 12 MP se suben en su resolución original, y se guardan en WebP con calidad 0,95 (antes 0,90).",
          "El límite por foto subida sube de 5 MB a 10 MB, dentro del plan gratuito de Cloudinary. Si una foto supera los 10 MB, la calidad solo baja poco a poco (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "fr": {
        "title": "Photos du tournoi en qualité quasi originale",
        "items": [
          "Les photos du tournoi conservent désormais jusqu’à 4096 px sur le côté le plus long (auparavant 2048 px), de sorte que les photos de téléphone de 12 MP sont envoyées dans leur résolution d’origine, et sont enregistrées en WebP avec une qualité de 0,95 (auparavant 0,90).",
          "La limite par photo envoyée passe de 5 Mo à 10 Mo, dans le cadre de l’offre gratuite de Cloudinary. Si une photo dépasse 10 Mo, la qualité ne baisse que progressivement (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "it": {
        "title": "Foto del torneo in qualità quasi originale",
        "items": [
          "Le foto del torneo ora mantengono fino a 4096 px sul lato più lungo (prima 2048 px), quindi le foto da smartphone da 12 MP vengono caricate nella risoluzione originale, e vengono salvate in WebP con qualità 0,95 (prima 0,90).",
          "Il limite per foto caricata sale da 5 MB a 10 MB, entro il piano gratuito di Cloudinary. Se una foto supera i 10 MB, la qualità scende solo gradualmente (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "nl": {
        "title": "Toernooifoto’s in vrijwel originele kwaliteit",
        "items": [
          "Toernooifoto’s behouden nu tot 4096 px aan de langste zijde (voorheen 2048 px), zodat 12 MP-telefoonfoto’s in hun oorspronkelijke resolutie worden geüpload, en worden opgeslagen als WebP met kwaliteit 0,95 (voorheen 0,90).",
          "De limiet per geüploade foto gaat van 5 MB naar 10 MB, binnen het gratis Cloudinary-abonnement. Is een foto groter dan 10 MB, dan daalt de kwaliteit alleen stapsgewijs (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "pl": {
        "title": "Zdjęcia z turnieju w jakości niemal oryginalnej",
        "items": [
          "Zdjęcia z turnieju zachowują teraz do 4096 px na dłuższym boku (wcześniej 2048 px), więc 12-megapikselowe zdjęcia z telefonu są przesyłane w oryginalnej rozdzielczości, i są zapisywane jako WebP z jakością 0,95 (wcześniej 0,90).",
          "Limit na przesłane zdjęcie rośnie z 5 MB do 10 MB, w ramach darmowego planu Cloudinary. Jeśli zdjęcie przekracza 10 MB, jakość spada tylko stopniowo (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "ru": {
        "title": "Фото турнира почти в оригинальном качестве",
        "items": [
          "Фотографии турнира теперь сохраняют до 4096 px по длинной стороне (раньше 2048 px), поэтому 12-мегапиксельные фото с телефона загружаются в исходном разрешении, и сохраняются в WebP с качеством 0,95 (раньше 0,90).",
          "Лимит на одно загружаемое фото увеличен с 5 МБ до 10 МБ, в рамках бесплатного тарифа Cloudinary. Если фото больше 10 МБ, качество снижается только постепенно (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "sv": {
        "title": "Turneringsfoton i nästan originalkvalitet",
        "items": [
          "Turneringsfoton behåller nu upp till 4096 px på längsta sidan (tidigare 2048 px), så 12 MP-mobilfoton laddas upp i sin ursprungliga upplösning, och sparas som WebP med kvalitet 0,95 (tidigare 0,90).",
          "Gränsen per uppladdat foto höjs från 5 MB till 10 MB, inom Cloudinarys gratisnivå. Om ett foto är större än 10 MB sänks kvaliteten bara stegvis (0,92, 0,88, 0,84, 0,78)."
        ]
      },
      "ht": {
        "title": "Foto tounwa yo prèske ak kalite orijinal la",
        "items": [
          "Kounye a, foto tounwa yo kenbe jiska 4096 px sou bò ki pi long lan (avan se te 2048 px), kidonk foto telefòn 12 MP yo voye nan rezolisyon orijinal yo, epi yo anrejistre an WebP ak kalite 0,95 (avan se te 0,90).",
          "Limit pou chak foto ki voye a monte soti 5 MB rive 10 MB, nan plan gratis Cloudinary a. Si yon foto depase 10 MB, kalite a desann sèlman ti pa ti pa (0,92, 0,88, 0,84, 0,78)."
        ]
      }
    }
  },
  {
    "id": "photo-quality",
    "version": "0.13.1",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Fotos do torneio com mais qualidade",
        "items": [
          "As fotos do torneio agora são reduzidas no navegador para no máximo 2048 px no lado mais longo (antes 1600 px) e salvas em WebP com qualidade 0,90 (antes 0,78), com redução de alta qualidade: rostos e detalhes ficam visivelmente mais nítidos.",
          "Se uma foto ainda passar de 5 MB, a qualidade só diminui aos poucos (0,84, 0,78, 0,72), apenas o necessário para caber no limite de envio."
        ]
      },
      "de": {
        "title": "Turnierfotos in besserer Qualität",
        "items": [
          "Turnierfotos werden im Browser jetzt auf höchstens 2048 px an der längsten Seite verkleinert (vorher 1600 px) und als WebP mit Qualität 0,90 gespeichert (vorher 0,78), mit hochwertiger Skalierung: Gesichter und Details sind sichtbar schärfer.",
          "Falls ein Foto danach noch über 5 MB gross ist, sinkt die Qualität nur schrittweise (0,84, 0,78, 0,72), und nur so weit, wie es für das Upload-Limit nötig ist."
        ]
      },
      "en": {
        "title": "Sharper tournament photos",
        "items": [
          "Tournament photos are now scaled down in the browser to at most 2048 px on the longest edge (previously 1600 px) and saved as WebP at quality 0.90 (previously 0.78), using high-quality smoothing: faces and details are noticeably sharper.",
          "If a photo is still larger than 5 MB, the quality only steps down gently (0.84, 0.78, 0.72), and only as far as needed to fit the upload limit."
        ]
      },
      "es": {
        "title": "Fotos del torneo con más calidad",
        "items": [
          "Las fotos del torneo ahora se reducen en el navegador a un máximo de 2048 px en el lado más largo (antes 1600 px) y se guardan en WebP con calidad 0,90 (antes 0,78), con un escalado de alta calidad: las caras y los detalles se ven notablemente más nítidos.",
          "Si una foto sigue superando los 5 MB, la calidad solo baja poco a poco (0,84, 0,78, 0,72) y solo lo necesario para ajustarse al límite de subida."
        ]
      },
      "fr": {
        "title": "Photos du tournoi de meilleure qualité",
        "items": [
          "Les photos du tournoi sont désormais réduites dans le navigateur à 2048 px maximum sur le côté le plus long (auparavant 1600 px) et enregistrées en WebP avec une qualité de 0,90 (auparavant 0,78), avec un redimensionnement de haute qualité : les visages et les détails sont nettement plus nets.",
          "Si une photo dépasse encore 5 Mo, la qualité ne baisse que progressivement (0,84, 0,78, 0,72), et seulement autant que nécessaire pour respecter la limite d’envoi."
        ]
      },
      "it": {
        "title": "Foto del torneo di qualità superiore",
        "items": [
          "Le foto del torneo vengono ora ridotte nel browser a un massimo di 2048 px sul lato più lungo (prima 1600 px) e salvate in WebP con qualità 0,90 (prima 0,78), con ridimensionamento di alta qualità: volti e dettagli sono visibilmente più nitidi.",
          "Se una foto supera ancora i 5 MB, la qualità scende solo gradualmente (0,84, 0,78, 0,72) e solo quanto basta per rientrare nel limite di caricamento."
        ]
      },
      "nl": {
        "title": "Toernooifoto’s in betere kwaliteit",
        "items": [
          "Toernooifoto’s worden in de browser nu verkleind tot maximaal 2048 px aan de langste zijde (voorheen 1600 px) en opgeslagen als WebP met kwaliteit 0,90 (voorheen 0,78), met hoogwaardige schaling: gezichten en details zijn zichtbaar scherper.",
          "Is een foto daarna nog groter dan 5 MB, dan daalt de kwaliteit alleen stapsgewijs (0,84, 0,78, 0,72), en alleen zoveel als nodig is om binnen de uploadlimiet te blijven."
        ]
      },
      "pl": {
        "title": "Zdjęcia z turnieju w lepszej jakości",
        "items": [
          "Zdjęcia z turnieju są teraz zmniejszane w przeglądarce do maksymalnie 2048 px na dłuższym boku (wcześniej 1600 px) i zapisywane jako WebP z jakością 0,90 (wcześniej 0,78), z wysokiej jakości skalowaniem: twarze i szczegóły są wyraźnie ostrzejsze.",
          "Jeśli zdjęcie nadal przekracza 5 MB, jakość spada tylko stopniowo (0,84, 0,78, 0,72) i tylko na tyle, ile potrzeba, aby zmieścić się w limicie przesyłania."
        ]
      },
      "ru": {
        "title": "Фото турнира в лучшем качестве",
        "items": [
          "Фотографии турнира теперь уменьшаются в браузере максимум до 2048 px по длинной стороне (раньше 1600 px) и сохраняются в WebP с качеством 0,90 (раньше 0,78) с высококачественным масштабированием: лица и детали заметно чётче.",
          "Если фото всё ещё больше 5 МБ, качество снижается только постепенно (0,84, 0,78, 0,72) и лишь настолько, насколько нужно, чтобы уложиться в лимит загрузки."
        ]
      },
      "sv": {
        "title": "Turneringsfoton i bättre kvalitet",
        "items": [
          "Turneringsfoton skalas nu ned i webbläsaren till högst 2048 px på längsta sidan (tidigare 1600 px) och sparas som WebP med kvalitet 0,90 (tidigare 0,78), med högkvalitativ skalning: ansikten och detaljer blir märkbart skarpare.",
          "Om ett foto fortfarande är större än 5 MB sänks kvaliteten bara stegvis (0,84, 0,78, 0,72), och bara så mycket som behövs för att rymmas inom uppladdningsgränsen."
        ]
      },
      "ht": {
        "title": "Foto tounwa yo ak pi bon kalite",
        "items": [
          "Kounye a, navigatè a redui foto tounwa yo a maksimòm 2048 px sou bò ki pi long lan (avan se te 1600 px) epi li anrejistre yo an WebP ak kalite 0,90 (avan se te 0,78), ak yon rediksyon bon kalite: figi ak detay yo pi klè.",
          "Si yon foto toujou depase 5 MB, kalite a desann sèlman ti pa ti pa (0,84, 0,78, 0,72), epi sèlman jan sa nesesè pou l antre nan limit voye a."
        ]
      }
    }
  },
  {
    "id": "gripo-roster-import",
    "version": "0.13.0",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Importação unificada do Gripo (CSV, Excel, copiar e colar e OCR)",
        "items": [
          "Novo cartão de importação diretamente antes dos grupos manuais na configuração: importe grupos e jogadores de uma vez via CSV/TSV, Excel (.xlsx), copiar e colar (listas do Gripo ou WhatsApp) ou print com OCR local.",
          "Prévia interativa antes de aplicar ao rascunho: edite nomes de grupos e jogadores, veja quais grupos já existem ou serão criados com cores próprias e escolha entre adicionar aos atuais ou substituir.",
          "O antigo botão de importação só de jogadores na lista de participantes foi unificado neste ponto central; arquivos .xls legados exibem aviso claro para salvar como .xlsx ou .csv."
        ]
      },
      "de": {
        "title": "Einheitlicher Gripo-Import (CSV, Excel, Copy & Paste und OCR)",
        "items": [
          "Neue Import-Karte direkt vor der manuellen Gruppendefinition im Setup: Gruppen und Spieler in einem Schritt aus CSV/TSV, Excel (.xlsx), Copy & Paste (Gripo- oder WhatsApp-Listen) oder Screenshot mit lokalem OCR übernehmen.",
          "Interaktive Vorschau vor der Übernahme in den Entwurf: Gruppen- und Spielernamen bearbeiten, bestehende und neue Gruppen mit ihren Farben prüfen und zwischen Hinzufügen oder Ersetzen wählen.",
          "Der bisherige reine Spieler-Import weiter unten im Setup ist in diesen zentralen Import zusammengeführt; alte .xls-Dateien zeigen einen klaren Hinweis zum Speichern als .xlsx oder .csv."
        ]
      },
      "en": {
        "title": "Unified Gripo roster import (CSV, Excel, Copy & Paste, and OCR)",
        "items": [
          "New import card directly before manual group definition in Setup: import both groups and players at once from CSV/TSV, Excel (.xlsx), Copy & Paste (Gripo or WhatsApp lists), or a screenshot with local OCR.",
          "Interactive preview before applying to the draft: edit group and player names, see existing vs. new groups with their assigned colors, and choose between merging with or replacing the current roster.",
          "The previous player-only import lower down in Setup is unified into this single entry; legacy binary .xls files show a clear message to export as .xlsx or .csv."
        ]
      },
      "es": {
        "title": "Importación unificada de Gripo (CSV, Excel, copiar y pegar y OCR)",
        "items": [
          "Nueva tarjeta de importación justo antes de la definición manual de grupos en Configuración: importa grupos y jugadores de una vez desde CSV/TSV, Excel (.xlsx), copiar y pegar (listas de Gripo o WhatsApp) o captura con OCR local.",
          "Vista previa interactiva antes de aplicar al borrador: edita nombres de grupos y jugadores, distingue grupos existentes y nuevos con sus colores y elige entre añadir o reemplazar.",
          "La antigua importación solo de jugadores más abajo en Configuración se unifica en este acceso central; los archivos .xls antiguos muestran un aviso claro para guardar como .xlsx o .csv."
        ]
      },
      "fr": {
        "title": "Import unifié Gripo (CSV, Excel, copier-coller et OCR)",
        "items": [
          "Nouvelle carte d'import placée juste avant la définition manuelle des groupes dans Configuration : importez groupes et joueurs en une fois depuis CSV/TSV, Excel (.xlsx), copier-coller (listes Gripo ou WhatsApp) ou capture avec OCR local.",
          "Aperçu interactif avant d'appliquer au brouillon : modifiez les noms des groupes et joueurs, distinguez les groupes existants et nouveaux avec leurs couleurs et choisissez entre fusionner ou remplacer.",
          "L'ancien import de joueurs seul plus bas dans Configuration est réuni dans cette entrée unique ; les anciens fichiers .xls affichent un message clair pour exporter en .xlsx ou .csv."
        ]
      },
      "it": {
        "title": "Importazione unificata Gripo (CSV, Excel, copia e incolla e OCR)",
        "items": [
          "Nuova scheda di importazione subito prima della definizione manuale dei gruppi in Configurazione: importa gruppi e giocatori in un solo passaggio da CSV/TSV, Excel (.xlsx), copia e incolla (liste Gripo o WhatsApp) o screenshot con OCR locale.",
          "Anteprima interattiva prima di applicare alla bozza: modifica nomi di gruppi e giocatori, distingui gruppi esistenti e nuovi con i relativi colori e scegli tra aggiungere o sostituire.",
          "La precedente importazione solo giocatori più in basso è unificata in questo punto centrale; i vecchi file .xls mostrano un avviso chiaro per salvare come .xlsx o .csv."
        ]
      },
      "nl": {
        "title": "Geünificeerde Gripo-import (CSV, Excel, kopiëren & plakken en OCR)",
        "items": [
          "Nieuwe importkaart direct vóór de handmatige groepsindeling in Setup: importeer groepen en spelers in één stap vanuit CSV/TSV, Excel (.xlsx), kopiëren & plakken (Gripo- of WhatsApp-lijsten) of een screenshot met lokale OCR.",
          "Interactief voorbeeld vóór toepassing op het concept: bewerk groeps- en spelersnamen, zie bestaande en nieuwe groepen met hun kleur en kies tussen samenvoegen of vervangen.",
          "De eerdere spelersimport lager in Setup is samengevoegd in deze centrale kaart; oude .xls-bestanden tonen een duidelijke melding om op te slaan als .xlsx of .csv."
        ]
      },
      "pl": {
        "title": "Zunifikowany import Gripo (CSV, Excel, kopiuj i wklej oraz OCR)",
        "items": [
          "Nowa karta importu bezpośrednio przed ręczną definicją grup w Konfiguracji: importuj grupy i graczy jednocześnie z CSV/TSV, Excela (.xlsx), wklejonego tekstu (listy Gripo lub WhatsApp) lub zrzutu ekranu z lokalnym OCR.",
          "Interaktywny podgląd przed zastosowaniem w szkicu: edytuj nazwy grup i graczy, sprawdź istniejące i nowe grupy z ich kolorami oraz wybierz scalanie lub zastąpienie.",
          "Poprzedni import samych graczy poniżej w Konfiguracji został połączony w ten jeden punkt; starsze pliki .xls wyświetlają jasny komunikat o zapisie jako .xlsx lub .csv."
        ]
      },
      "ru": {
        "title": "Единый импорт Gripo (CSV, Excel, вставка текста и OCR)",
        "items": [
          "Новая карточка импорта прямо перед ручной настройкой групп: импортируйте группы и игроков сразу из CSV/TSV, Excel (.xlsx), вставленного текста (списки Gripo или WhatsApp) или скриншота с локальным OCR.",
          "Интерактивный предпросмотр перед применением к черновику: редактируйте названия групп и имена игроков, проверяйте существующие и новые группы с их цветами и выбирайте добавление или замену.",
          "Прежний импорт только игроков ниже в настройках объединён с этим единым входом; устаревшие файлы .xls показывают понятное сообщение о сохранении в .xlsx или .csv."
        ]
      },
      "sv": {
        "title": "Samlad Gripo-import (CSV, Excel, kopiera & klistra in och OCR)",
        "items": [
          "Nytt importkort direkt före manuell gruppdefinition i Setup: importera både grupper och spelare på en gång från CSV/TSV, Excel (.xlsx), kopiera & klistra in (Gripo- eller WhatsApp-listor) eller skärmbild med lokal OCR.",
          "Interaktiv förhandsgranskning innan ändring av utkastet: redigera grupp- och spelarnamn, se befintliga och nya grupper med sina färger och välj mellan att lägga till eller ersätta.",
          "Den tidigare spelarimporten längre ned i Setup har slagits ihop till denna enda ingång; äldre .xls-filer visar ett tydligt meddelande om att spara som .xlsx eller .csv."
        ]
      },
      "ht": {
        "title": "Enpòtasyon Gripo inifye (CSV, Excel, kopye-kole ak OCR)",
        "items": [
          "Nouvo kat enpòtasyon dirèkteman anvan gwoup manyèl yo nan Konfigirasyon: enpòte gwoup ak jwè an menm tan soti nan CSV/TSV, Excel (.xlsx), kopye-kole (lis Gripo oswa WhatsApp) oswa ekran ak OCR lokal.",
          "Apèsi entèaktif anvan ou aplike nan bouyon an: modifye non gwoup ak jwè yo, wè ki gwoup ki deja la oswa ki nouvo ak koulè yo, epi chwazi ant ajoute oswa ranplase.",
          "Ansyen enpòtasyon jwè sèlman pi ba nan Konfigirasyon an reyini nan pwen santral sa a; ansyen fichye .xls yo montre yon mesaj klè pou sove kòm .xlsx oswa .csv."
        ]
      }
    }
  },
  {
    "id": "flyer-optional-groups",
    "version": "0.12.1",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Grupos opcionais no flyer do torneio",
        "items": [
          "No cartão do flyer do torneio, logo abaixo da escolha do modelo, há uma nova caixa \"Mostrar grupos no flyer\" quando o torneio tem grupos ativos. Ela começa desmarcada, então o flyer sai sem o título de grupos e sem os selos coloridos dos grupos.",
          "Ao marcar a caixa, os selos coloridos dos grupos aparecem como antes. Sem os grupos, a data, o horário e o formato ficam distribuídos de forma equilibrada acima do cartão do QR code nos quatro modelos."
        ]
      },
      "de": {
        "title": "Gruppen im Turnier-Flyer optional",
        "items": [
          "In der Karte \"Turnier-Flyer\" gibt es direkt unter der Vorlagenauswahl eine neue Checkbox \"Gruppen im Flyer anzeigen\", wenn das Turnier aktive Gruppen hat. Sie ist standardmässig aus, daher erscheint der Flyer ohne Gruppen-Überschrift und ohne farbige Gruppen-Badges.",
          "Wird die Checkbox aktiviert, erscheinen die farbigen Gruppen-Badges wie bisher. Ohne Gruppen sind Datum, Uhrzeit und Format in allen vier Vorlagen ausgewogen über der QR-Karte verteilt."
        ]
      },
      "en": {
        "title": "Optional groups on the tournament flyer",
        "items": [
          "The tournament flyer card has a new \"Show groups on flyer\" checkbox right below the template picker when the tournament has active groups. It is off by default, so the flyer is created without the groups heading and without the colored group badges.",
          "Checking the box shows the colored group badges as before. Without groups, the date, time and format are spaced evenly above the QR card in all four templates."
        ]
      },
      "es": {
        "title": "Grupos opcionales en el flyer del torneo",
        "items": [
          "La tarjeta del flyer del torneo tiene una nueva casilla \"Mostrar grupos en el flyer\" justo debajo de la elección de plantilla cuando el torneo tiene grupos activos. Está desmarcada por defecto, así que el flyer se crea sin el título de grupos y sin las insignias de colores de los grupos.",
          "Al marcar la casilla, las insignias de colores de los grupos aparecen como antes. Sin los grupos, la fecha, la hora y el formato quedan repartidos de forma equilibrada encima de la tarjeta del código QR en las cuatro plantillas."
        ]
      },
      "fr": {
        "title": "Groupes facultatifs sur le flyer du tournoi",
        "items": [
          "La carte du flyer du tournoi propose une nouvelle case \"Afficher les groupes sur le flyer\" juste sous le choix du modèle lorsque le tournoi a des groupes actifs. Elle est décochée par défaut, donc le flyer est créé sans le titre des groupes et sans les badges colorés des groupes.",
          "En cochant la case, les badges colorés des groupes apparaissent comme avant. Sans les groupes, la date, l'heure et le format sont répartis de façon équilibrée au-dessus de la carte du QR code dans les quatre modèles."
        ]
      },
      "it": {
        "title": "Gruppi facoltativi sul flyer del torneo",
        "items": [
          "La scheda del flyer del torneo ha una nuova casella \"Mostra i gruppi sul flyer\" subito sotto la scelta del modello quando il torneo ha gruppi attivi. È deselezionata per impostazione predefinita, quindi il flyer viene creato senza il titolo dei gruppi e senza i badge colorati dei gruppi.",
          "Selezionando la casella, i badge colorati dei gruppi compaiono come prima. Senza i gruppi, data, ora e formato sono distribuiti in modo equilibrato sopra la scheda del QR code in tutti e quattro i modelli."
        ]
      },
      "nl": {
        "title": "Optionele groepen op de toernooiflyer",
        "items": [
          "De kaart van de toernooiflyer heeft een nieuw selectievakje \"Groepen op de flyer tonen\" direct onder de sjabloonkeuze wanneer het toernooi actieve groepen heeft. Het staat standaard uit, dus de flyer wordt gemaakt zonder de groepskop en zonder de gekleurde groepsbadges.",
          "Als je het vakje aanvinkt, verschijnen de gekleurde groepsbadges zoals voorheen. Zonder groepen zijn datum, tijd en format in alle vier de sjablonen evenwichtig verdeeld boven de QR-kaart."
        ]
      },
      "pl": {
        "title": "Opcjonalne grupy na ulotce turnieju",
        "items": [
          "Karta ulotki turnieju ma nowe pole wyboru \"Pokaż grupy na ulotce\" tuż pod wyborem szablonu, gdy turniej ma aktywne grupy. Domyślnie jest ono wyłączone, więc ulotka powstaje bez nagłówka grup i bez kolorowych odznak grup.",
          "Po zaznaczeniu pola kolorowe odznaki grup pojawiają się jak dotychczas. Bez grup data, godzina i format są równomiernie rozmieszczone nad kartą z kodem QR we wszystkich czterech szablonach."
        ]
      },
      "ru": {
        "title": "Группы на флаере турнира по желанию",
        "items": [
          "В карточке флаера турнира прямо под выбором шаблона появился новый флажок «Показывать группы на флаере», если в турнире есть активные группы. По умолчанию он выключен, поэтому флаер создаётся без заголовка групп и без цветных значков групп.",
          "Если установить флажок, цветные значки групп появятся, как раньше. Без групп дата, время и формат равномерно распределены над карточкой QR-кода во всех четырёх шаблонах."
        ]
      },
      "sv": {
        "title": "Valfria grupper på turneringsflyern",
        "items": [
          "Kortet för turneringsflyern har en ny kryssruta \"Visa grupper på flyern\" direkt under mallvalet när turneringen har aktiva grupper. Den är avstängd som standard, så flyern skapas utan grupprubrik och utan de färgade gruppmärkena.",
          "Om du kryssar i rutan visas de färgade gruppmärkena som tidigare. Utan grupper fördelas datum, tid och format jämnt ovanför QR-kortet i alla fyra mallarna."
        ]
      },
      "ht": {
        "title": "Gwoup opsyonèl sou flayè tounwa a",
        "items": [
          "Kat flayè tounwa a gen yon nouvo kaz \"Montre gwoup yo sou flayè a\" jis anba chwa modèl la lè tounwa a gen gwoup aktif. Li pa koche pa defo, kidonk flayè a fèt san tit gwoup yo ak san badj gwoup ki gen koulè yo.",
          "Lè ou koche kaz la, badj gwoup ki gen koulè yo parèt tankou anvan. San gwoup yo, dat la, lè a ak fòma a byen repati anwo kat kòd QR a nan tout kat modèl yo."
        ]
      }
    }
  },
  {
    "id": "pro-flyer-designs",
    "version": "0.12.0",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Flyers com visual profissional de pôster do clube",
        "items": [
          "Os quatro modelos de flyer 9:16 ganharam o visual dos pôsteres do Parahyba Padel: fotos de quadra ao fundo (quadra à noite com refletores, pôr do sol com bola na rede e quadra noturna), faixas e molduras inclinadas com brilho laranja, títulos em itálico com duas cores (branco + laranja) e ícones de calendário, relógio e grupos.",
          "Os modelos agora se chamam Stadium, Torneio, Sunset e Night Court. A escolha salva continua valendo, porque os identificadores internos não mudaram.",
          "O cartão do QR code fica logo acima da rede e da bola, e o rodapé fica logo abaixo do cartão, deixando a parte de baixo do pôster livre para a quadra."
        ]
      },
      "de": {
        "title": "Flyer im professionellen Club-Poster-Design",
        "items": [
          "Die vier 9:16-Flyer-Vorlagen haben jetzt den Look der Parahyba-Padel-Poster: Court-Fotos als Hintergrund (Nachtcourt mit Flutlicht, Sonnenuntergang mit Ball auf dem Netz und Night Court), schräge Banner und Rahmen mit orangem Leuchten, kursive zweifarbige Titel (Weiss + Orange) sowie Kalender-, Uhr- und Gruppen-Icons.",
          "Die Vorlagen heissen jetzt Stadium, Torneio, Sunset und Night Court. Die gespeicherte Auswahl bleibt erhalten, weil die internen Kennungen gleich bleiben.",
          "Die QR-Karte sitzt direkt über Netz und Ball, die Fusszeile direkt unter der Karte, sodass der untere Teil des Posters mit dem Court frei bleibt."
        ]
      },
      "en": {
        "title": "Flyers in a professional club poster design",
        "items": [
          "The four 9:16 flyer templates now use the look of the Parahyba Padel posters: court photos as backgrounds (floodlit night court, sunset with a ball on the net, and a night court), slanted banners and frames with an orange glow, italic two-tone titles (white + orange), and calendar, clock and group icons.",
          "The templates are now called Stadium, Torneio, Sunset and Night Court. A saved choice still applies because the internal ids are unchanged.",
          "The QR card sits just above the net and ball, and the footer sits directly under the card, leaving the bottom of the poster open for the court."
        ]
      },
      "es": {
        "title": "Flyers con diseño profesional de póster del club",
        "items": [
          "Las cuatro plantillas de flyer 9:16 ahora tienen el estilo de los pósteres de Parahyba Padel: fotos de pista como fondo (pista nocturna con focos, puesta de sol con bola en la red y pista de noche), pancartas y marcos inclinados con brillo naranja, títulos en cursiva a dos colores (blanco + naranja) e iconos de calendario, reloj y grupos.",
          "Las plantillas ahora se llaman Stadium, Torneio, Sunset y Night Court. La elección guardada se mantiene porque los identificadores internos no cambian.",
          "La tarjeta del código QR queda justo encima de la red y la bola, y el pie va justo debajo de la tarjeta, dejando libre la parte inferior del póster para la pista."
        ]
      },
      "fr": {
        "title": "Des flyers au design professionnel d'affiche du club",
        "items": [
          "Les quatre modèles de flyer 9:16 reprennent le style des affiches de Parahyba Padel : photos de terrain en fond (terrain de nuit sous les projecteurs, coucher de soleil avec balle sur le filet et terrain nocturne), bannières et cadres inclinés avec lueur orange, titres en italique bicolores (blanc + orange) et icônes de calendrier, d'horloge et de groupes.",
          "Les modèles s'appellent désormais Stadium, Torneio, Sunset et Night Court. Le choix enregistré reste valable car les identifiants internes ne changent pas.",
          "La carte du QR code se place juste au-dessus du filet et de la balle, et le pied de page juste sous la carte, ce qui laisse le bas de l'affiche libre pour le terrain."
        ]
      },
      "it": {
        "title": "Flyer con design professionale da poster del club",
        "items": [
          "I quattro modelli di flyer 9:16 hanno ora lo stile dei poster di Parahyba Padel: foto del campo come sfondo (campo notturno con riflettori, tramonto con pallina sulla rete e campo di notte), fasce e cornici inclinate con bagliore arancione, titoli in corsivo a due colori (bianco + arancione) e icone di calendario, orologio e gruppi.",
          "I modelli ora si chiamano Stadium, Torneio, Sunset e Night Court. La scelta salvata resta valida perché gli identificatori interni non cambiano.",
          "La scheda del QR code sta appena sopra la rete e la pallina, e il piè di pagina subito sotto la scheda, lasciando libera la parte bassa del poster per il campo."
        ]
      },
      "nl": {
        "title": "Flyers in professioneel clubposterontwerp",
        "items": [
          "De vier 9:16-flyersjablonen hebben nu de uitstraling van de Parahyba Padel-posters: baanfoto's als achtergrond (nachtbaan met schijnwerpers, zonsondergang met bal op het net en een nachtbaan), schuine banners en kaders met oranje gloed, cursieve tweekleurige titels (wit + oranje) en kalender-, klok- en groepsiconen.",
          "De sjablonen heten nu Stadium, Torneio, Sunset en Night Court. Een opgeslagen keuze blijft gelden omdat de interne ids niet veranderen.",
          "De QR-kaart staat vlak boven het net en de bal, en de voettekst direct onder de kaart, zodat de onderkant van de poster vrij blijft voor de baan."
        ]
      },
      "pl": {
        "title": "Flyery w profesjonalnym stylu klubowego plakatu",
        "items": [
          "Cztery szablony flyerów 9:16 mają teraz wygląd plakatów Parahyba Padel: zdjęcia kortu w tle (nocny kort z reflektorami, zachód słońca z piłką na siatce i kort nocny), ukośne banery i ramki z pomarańczową poświatą, pochylone dwukolorowe tytuły (biały + pomarańczowy) oraz ikony kalendarza, zegara i grup.",
          "Szablony nazywają się teraz Stadium, Torneio, Sunset i Night Court. Zapisany wybór nadal działa, ponieważ wewnętrzne identyfikatory się nie zmieniają.",
          "Karta z kodem QR znajduje się tuż nad siatką i piłką, a stopka bezpośrednio pod kartą, dzięki czemu dolna część plakatu pozostaje wolna dla kortu."
        ]
      },
      "ru": {
        "title": "Флаеры в профессиональном стиле клубного постера",
        "items": [
          "Четыре шаблона флаеров 9:16 теперь оформлены как постеры Parahyba Padel: фото корта на фоне (ночной корт с прожекторами, закат с мячом на сетке и ночной корт), наклонные баннеры и рамки с оранжевым свечением, наклонные двухцветные заголовки (белый + оранжевый) и значки календаря, часов и групп.",
          "Шаблоны теперь называются Stadium, Torneio, Sunset и Night Court. Сохранённый выбор продолжает действовать, так как внутренние идентификаторы не изменились.",
          "Карточка QR-кода расположена прямо над сеткой и мячом, а нижняя подпись — сразу под карточкой, поэтому нижняя часть постера остаётся свободной для корта."
        ]
      },
      "sv": {
        "title": "Flyers i professionell klubbaffischdesign",
        "items": [
          "De fyra 9:16-flyermallarna har nu samma stil som Parahyba Padels affischer: banfoton som bakgrund (nattbana med strålkastare, solnedgång med boll på nätet och nattbana), sneda banderoller och ramar med orange sken, kursiva tvåfärgade rubriker (vit + orange) samt kalender-, klock- och gruppikoner.",
          "Mallarna heter nu Stadium, Torneio, Sunset och Night Court. Ett sparat val gäller fortfarande eftersom de interna id:na är oförändrade.",
          "QR-kortet sitter strax ovanför nätet och bollen, och sidfoten direkt under kortet, så att affischens nedre del lämnas fri för banan."
        ]
      },
      "ht": {
        "title": "Flayè ak yon bèl konsepsyon afich klib pwofesyonèl",
        "items": [
          "Kat modèl flayè 9:16 yo gen kounye a estil afich Parahyba Padel yo: foto teren kòm fon (teren lannwit ak pwojektè, kouche solèy ak boul sou filè a, ak teren lannwit), banyè ak ankadreman panche ak ekla zoranj, tit an italik ak de koulè (blan + zoranj), ak ikòn kalandriye, revèy ak gwoup.",
          "Modèl yo rele kounye a Stadium, Torneio, Sunset ak Night Court. Chwa ki te anrejistre a toujou valab paske idantifyan entèn yo pa chanje.",
          "Kat kòd QR a chita jis anwo filè a ak boul la, epi tèks anba a chita dirèkteman anba kat la, pou pati anba afich la rete lib pou teren an."
        ]
      }
    }
  },
  {
    "id": "setup-group-row-reassign",
    "version": "0.11.0",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Grupos em uma linha e remanejamento ao desativar",
        "items": [
          "Na configuração, cada grupo fica em uma única linha, mesmo em celulares estreitos: caixa de seleção, nome, cor e as setas para cima e para baixo. O botão × para remover grupos foi retirado; para não usar um grupo, basta desmarcar a caixa.",
          "Ao desmarcar um grupo sem jogadores, ele é desativado na hora. Se houver jogadores no grupo, abre-se uma janela que lista cada jogador afetado com a escolha de outro grupo ativo ou \"Nenhum grupo\".",
          "\"Nenhum grupo\" é a opção padrão. Quando há outros grupos ativos, \"Mover todos para\" define o destino de todos os jogadores de uma vez. Só \"Remanejar e desativar\" aplica as mudanças; \"Cancelar\", o botão de fechar, o fundo ou Escape mantêm o grupo ativo e os jogadores como estavam."
        ]
      },
      "de": {
        "title": "Gruppen in einer Zeile und Umteilung beim Deaktivieren",
        "items": [
          "Im Setup steht jede Gruppe auch auf schmalen Handys in einer einzigen Zeile: Checkbox, Name, Farbe und die Pfeile nach oben und unten. Der ×-Button zum Entfernen von Gruppen ist weg; eine Gruppe wird einfach über die Checkbox deaktiviert.",
          "Wird eine Gruppe ohne Spieler abgehakt, ist sie sofort deaktiviert. Hat die Gruppe Spieler, öffnet sich ein Dialog, der jeden betroffenen Spieler auflistet, mit der Wahl einer anderen aktiven Gruppe oder \"Keine Gruppe\".",
          "\"Keine Gruppe\" ist die Vorauswahl. Gibt es weitere aktive Gruppen, setzt \"Alle verschieben nach\" das Ziel für alle Spieler auf einmal. Erst \"Umteilen & deaktivieren\" übernimmt die Änderungen; \"Abbrechen\", der Schliessen-Button, der Hintergrund oder Escape lassen die Gruppe aktiv und die Spieler unverändert."
        ]
      },
      "en": {
        "title": "Single-row groups and reassignment on deactivation",
        "items": [
          "In setup, each group now fits on one single line even on narrow phones: checkbox, name, color and the move-up and move-down arrows. The × button for removing groups is gone; unchecking a group is enough to leave it out.",
          "Unchecking a group without players deactivates it right away. If the group has players, a dialog lists every affected player with a choice of another active group or \"No group\".",
          "\"No group\" is the default. When other active groups exist, \"Move all to\" sets the target for all players at once. Only \"Reassign & deactivate\" applies the changes; \"Cancel\", the close button, the backdrop or Escape keep the group active and all players unchanged."
        ]
      },
      "es": {
        "title": "Grupos en una línea y reasignación al desactivar",
        "items": [
          "En la configuración, cada grupo cabe en una sola línea incluso en móviles estrechos: casilla, nombre, color y las flechas arriba y abajo. Se quitó el botón × para eliminar grupos; basta con desmarcar la casilla para no usar un grupo.",
          "Al desmarcar un grupo sin jugadores, se desactiva al momento. Si el grupo tiene jugadores, se abre un diálogo que enumera a cada jugador afectado con la opción de otro grupo activo o \"Sin grupo\".",
          "\"Sin grupo\" es la opción predeterminada. Si hay otros grupos activos, \"Mover todos a\" fija el destino de todos los jugadores a la vez. Solo \"Reasignar y desactivar\" aplica los cambios; \"Cancelar\", el botón de cerrar, el fondo o Escape mantienen el grupo activo y los jugadores sin cambios."
        ]
      },
      "fr": {
        "title": "Groupes sur une ligne et réaffectation à la désactivation",
        "items": [
          "Dans la configuration, chaque groupe tient sur une seule ligne, même sur les petits téléphones : case à cocher, nom, couleur et flèches haut et bas. Le bouton × de suppression des groupes a été retiré ; il suffit de décocher la case pour ne pas utiliser un groupe.",
          "Décocher un groupe sans joueurs le désactive immédiatement. Si le groupe contient des joueurs, une fenêtre liste chaque joueur concerné avec le choix d'un autre groupe actif ou de \"Aucun groupe\".",
          "\"Aucun groupe\" est le choix par défaut. S'il existe d'autres groupes actifs, \"Déplacer tous vers\" définit la destination de tous les joueurs en une fois. Seul \"Réaffecter et désactiver\" applique les changements ; \"Annuler\", le bouton de fermeture, l'arrière-plan ou Échap laissent le groupe actif et les joueurs inchangés."
        ]
      },
      "it": {
        "title": "Gruppi su una riga e riassegnazione alla disattivazione",
        "items": [
          "Nella configurazione ogni gruppo sta su una sola riga anche sui telefoni stretti: casella, nome, colore e frecce su e giù. Il pulsante × per rimuovere i gruppi è stato tolto; per non usare un gruppo basta togliere la spunta.",
          "Togliendo la spunta a un gruppo senza giocatori, il gruppo viene disattivato subito. Se il gruppo ha giocatori, si apre una finestra che elenca ogni giocatore interessato con la scelta di un altro gruppo attivo o di \"Nessun gruppo\".",
          "\"Nessun gruppo\" è la scelta predefinita. Se ci sono altri gruppi attivi, \"Sposta tutti in\" imposta la destinazione di tutti i giocatori in una volta. Solo \"Riassegna e disattiva\" applica le modifiche; \"Annulla\", il pulsante di chiusura, lo sfondo o Esc lasciano il gruppo attivo e i giocatori invariati."
        ]
      },
      "nl": {
        "title": "Groepen op één regel en herverdelen bij deactiveren",
        "items": [
          "In de setup staat elke groep ook op smalle telefoons op één regel: selectievakje, naam, kleur en de pijlen omhoog en omlaag. De ×-knop om groepen te verwijderen is weg; een groep uitvinken is genoeg om hem niet te gebruiken.",
          "Een groep zonder spelers uitvinken deactiveert hem meteen. Heeft de groep spelers, dan opent een venster met elke betrokken speler en de keuze voor een andere actieve groep of \"Geen groep\".",
          "\"Geen groep\" is de standaardkeuze. Zijn er andere actieve groepen, dan stelt \"Alles verplaatsen naar\" het doel voor alle spelers tegelijk in. Alleen \"Herverdelen en deactiveren\" past de wijzigingen toe; \"Annuleren\", de sluitknop, de achtergrond of Escape laten de groep actief en de spelers ongewijzigd."
        ]
      },
      "pl": {
        "title": "Grupy w jednym wierszu i przenoszenie przy dezaktywacji",
        "items": [
          "W konfiguracji każda grupa mieści się w jednym wierszu nawet na wąskich telefonach: pole wyboru, nazwa, kolor oraz strzałki w górę i w dół. Przycisk × do usuwania grup został usunięty; aby nie używać grupy, wystarczy ją odznaczyć.",
          "Odznaczenie grupy bez graczy dezaktywuje ją od razu. Jeśli w grupie są gracze, otwiera się okno z listą wszystkich zainteresowanych graczy i wyborem innej aktywnej grupy lub opcji \"Bez grupy\".",
          "\"Bez grupy\" jest wyborem domyślnym. Gdy są inne aktywne grupy, \"Przenieś wszystkich do\" ustawia cel dla wszystkich graczy naraz. Zmiany wprowadza dopiero \"Przenieś i dezaktywuj\"; \"Anuluj\", przycisk zamknięcia, tło lub Escape pozostawiają grupę aktywną, a graczy bez zmian."
        ]
      },
      "ru": {
        "title": "Группы в одну строку и перераспределение при деактивации",
        "items": [
          "В настройке каждая группа помещается в одну строку даже на узких телефонах: флажок, название, цвет и стрелки вверх и вниз. Кнопка × для удаления групп убрана; чтобы не использовать группу, достаточно снять флажок.",
          "Если снять флажок с группы без игроков, она деактивируется сразу. Если в группе есть игроки, открывается окно со списком всех затронутых игроков и выбором другой активной группы или варианта \"Без группы\".",
          "\"Без группы\" выбрано по умолчанию. Если есть другие активные группы, \"Переместить всех в\" задаёт цель для всех игроков сразу. Изменения применяются только кнопкой \"Переместить и деактивировать\"; \"Отмена\", кнопка закрытия, фон или Escape оставляют группу активной, а игроков без изменений."
        ]
      },
      "sv": {
        "title": "Grupper på en rad och omfördelning vid inaktivering",
        "items": [
          "I inställningarna ryms varje grupp på en enda rad även på smala mobiler: kryssruta, namn, färg och pilarna upp och ner. ×-knappen för att ta bort grupper är borttagen; det räcker att avmarkera en grupp för att den inte ska användas.",
          "Om en grupp utan spelare avmarkeras inaktiveras den direkt. Om gruppen har spelare öppnas en dialog som listar varje berörd spelare med valet av en annan aktiv grupp eller \"Ingen grupp\".",
          "\"Ingen grupp\" är förvalt. Om det finns andra aktiva grupper anger \"Flytta alla till\" målet för alla spelare på en gång. Bara \"Flytta och inaktivera\" genomför ändringarna; \"Avbryt\", stängknappen, bakgrunden eller Escape lämnar gruppen aktiv och spelarna oförändrade."
        ]
      },
      "ht": {
        "title": "Gwoup sou yon sèl liy ak repatisyon lè w dezaktive",
        "items": [
          "Nan konfigirasyon an, chak gwoup rete sou yon sèl liy menm sou telefòn ki etwat: kaz, non, koulè ak flèch anwo ak anba. Bouton × pou retire gwoup yo pa la ankò; pou pa itilize yon gwoup, li sifi pou dekoche l.",
          "Lè w dekoche yon gwoup ki pa gen jwè, li dezaktive touswit. Si gwoup la gen jwè, yon fenèt ouvri ki montre chak jwè ki konsène ak chwa yon lòt gwoup aktif oswa \"Pa gen gwoup\".",
          "\"Pa gen gwoup\" se chwa pa defo a. Si gen lòt gwoup aktif, \"Deplase tout nan\" fikse destinasyon tout jwè yo an menm tan. Se sèlman \"Repati epi dezaktive\" ki aplike chanjman yo; \"Anile\", bouton fèmen an, fon an oswa Escape kite gwoup la aktif ak jwè yo jan yo te ye."
        ]
      }
    }
  },
  {
    "id": "flyer-templates",
    "version": "0.10.0",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Quatro modelos de flyer para escolher",
        "items": [
          "No cartão \"Flyer do torneio\" da configuração, você escolhe entre quatro modelos 9:16 bem diferentes: Clássico, Dinâmico, Divisão da quadra e Claro e fresco.",
          "O modelo Dinâmico tem faixas diagonais e um título inclinado em estilo de pôster; Divisão da quadra mostra linhas de quadra e uma grade de informações; Claro e fresco usa tons de areia e turquesa.",
          "Todos os modelos usam as cores dos grupos, o logotipo do clube em um emblema circular e um QR code nítido quando há link. A escolha fica salva neste dispositivo e vale para o download e o compartilhamento."
        ]
      },
      "de": {
        "title": "Vier wählbare Flyer-Vorlagen",
        "items": [
          "In der Karte \"Turnier-Flyer\" im Setup wählst du zwischen vier deutlich unterschiedlichen 9:16-Vorlagen: Klassik, Dynamisch, Court-Split und Hell & Frisch.",
          "Dynamisch zeigt diagonale Bänder und einen schrägen Titel im Poster-Stil, Court-Split zeigt Platzlinien und ein Info-Raster, Hell & Frisch nutzt Sand- und Türkistöne.",
          "Alle Vorlagen nutzen die Gruppenfarben, das Club-Logo in einem runden Badge und einen gut lesbaren QR-Code, wenn ein Link angegeben ist. Die Auswahl wird auf diesem Gerät gespeichert und gilt für Download und Teilen."
        ]
      },
      "en": {
        "title": "Four selectable flyer templates",
        "items": [
          "In the \"Tournament flyer\" card in setup, you can choose between four clearly different 9:16 templates: Classic Club, Dynamic Poster, Court Split and Coastal Light.",
          "Dynamic Poster has diagonal ribbons and a tilted poster-style title, Court Split shows court lines and an info grid, and Coastal Light uses sand and turquoise tones.",
          "All templates use the group colors, the club logo in a circular badge and a crisp QR code when a link is given. The choice is saved on this device and applies to download and sharing."
        ]
      },
      "es": {
        "title": "Cuatro plantillas de flyer para elegir",
        "items": [
          "En la tarjeta \"Flyer del torneo\" de la configuración, puedes elegir entre cuatro plantillas 9:16 bien diferentes: Clásico, Dinámico, División de pista y Claro y fresco.",
          "Dinámico tiene franjas diagonales y un título inclinado estilo póster; División de pista muestra líneas de pista y una cuadrícula de información; Claro y fresco usa tonos arena y turquesa.",
          "Todas las plantillas usan los colores de los grupos, el logotipo del club en una insignia circular y un código QR nítido cuando hay un enlace. La elección se guarda en este dispositivo y se aplica a la descarga y al uso compartido."
        ]
      },
      "fr": {
        "title": "Quatre modèles de flyer au choix",
        "items": [
          "Dans la carte \"Flyer du tournoi\" de la configuration, vous choisissez entre quatre modèles 9:16 bien différents : Classique, Dynamique, Terrain divisé et Clair et frais.",
          "Dynamique présente des bandes diagonales et un titre incliné façon affiche ; Terrain divisé montre des lignes de terrain et une grille d'informations ; Clair et frais utilise des tons sable et turquoise.",
          "Tous les modèles utilisent les couleurs des groupes, le logo du club dans un badge circulaire et un QR code net lorsqu'un lien est indiqué. Le choix est enregistré sur cet appareil et s'applique au téléchargement et au partage."
        ]
      },
      "it": {
        "title": "Quattro modelli di flyer selezionabili",
        "items": [
          "Nella scheda \"Flyer del torneo\" della configurazione puoi scegliere tra quattro modelli 9:16 molto diversi: Classico, Dinamico, Campo diviso e Chiaro e fresco.",
          "Dinamico ha fasce diagonali e un titolo inclinato in stile poster; Campo diviso mostra le linee del campo e una griglia di informazioni; Chiaro e fresco usa toni sabbia e turchese.",
          "Tutti i modelli usano i colori dei gruppi, il logo del club in un badge circolare e un codice QR nitido quando è presente un link. La scelta viene salvata su questo dispositivo e vale per il download e la condivisione."
        ]
      },
      "nl": {
        "title": "Vier flyersjablonen om uit te kiezen",
        "items": [
          "In de kaart \"Toernooiflyer\" in de instellingen kies je uit vier duidelijk verschillende 9:16-sjablonen: Klassiek, Dynamisch, Baanverdeling en Licht en fris.",
          "Dynamisch heeft diagonale banen en een schuine titel in posterstijl; Baanverdeling toont baanlijnen en een informatieraster; Licht en fris gebruikt zand- en turkooistinten.",
          "Alle sjablonen gebruiken de groepskleuren, het clublogo in een ronde badge en een scherpe QR-code als er een link is. De keuze wordt op dit apparaat opgeslagen en geldt voor downloaden en delen."
        ]
      },
      "pl": {
        "title": "Cztery szablony ulotki do wyboru",
        "items": [
          "W karcie \"Ulotka turniejowa\" w konfiguracji możesz wybrać jeden z czterech wyraźnie różnych szablonów 9:16: Klasyczny, Dynamiczny, Podział kortu oraz Jasny i świeży.",
          "Dynamiczny ma ukośne pasy i pochylony tytuł w stylu plakatu, Podział kortu pokazuje linie kortu i siatkę informacji, a Jasny i świeży używa odcieni piasku i turkusu.",
          "Wszystkie szablony używają kolorów grup, logo klubu w okrągłej odznace i wyraźnego kodu QR, gdy podano link. Wybór jest zapisywany na tym urządzeniu i obowiązuje przy pobieraniu i udostępnianiu."
        ]
      },
      "ru": {
        "title": "Четыре шаблона флаера на выбор",
        "items": [
          "В карточке флаера турнира в настройке можно выбрать один из четырёх заметно разных шаблонов 9:16: Классика, Динамичный, Разделение корта и Светлый и свежий.",
          "Динамичный использует диагональные ленты и наклонённый заголовок в стиле постера, Разделение корта показывает линии корта и сетку информации, а Светлый и свежий использует песочные и бирюзовые тона.",
          "Все шаблоны используют цвета групп, логотип клуба в круглом значке и чёткий QR-код, если указана ссылка. Выбор сохраняется на этом устройстве и применяется при скачивании и отправке."
        ]
      },
      "sv": {
        "title": "Fyra flyermallar att välja mellan",
        "items": [
          "I kortet för turneringsflyern i inställningarna kan du välja mellan fyra tydligt olika mallar i formatet 9:16: Klassisk, Dynamisk, Banuppdelning och Ljus och fräsch.",
          "Dynamisk har diagonala band och en lutad titel i affischstil, Banuppdelning visar banlinjer och ett informationsrutnät, och Ljus och fräsch använder sand- och turkosa toner.",
          "Alla mallar använder gruppfärgerna, klubbloggan i ett runt märke och en skarp QR-kod när en länk anges. Valet sparas på den här enheten och gäller för nedladdning och delning."
        ]
      },
      "ht": {
        "title": "Kat modèl flayè pou chwazi",
        "items": [
          "Nan kat \"Flayè tounwa\" nan konfigirasyon an, ou ka chwazi pami kat modèl 9:16 ki byen diferan: Klasik, Dinamik, Divizyon teren ak Klè ak fre.",
          "Dinamik gen bann dyagonal ak yon tit panche tankou yon afich; Divizyon teren montre liy teren ak yon griy enfòmasyon; Klè ak fre itilize ton sab ak tikwaz.",
          "Tout modèl yo itilize koulè gwoup yo, logo klib la nan yon badj won ak yon kòd QR klè lè gen yon lyen. Chwa a anrejistre sou aparèy sa a epi li aplike pou telechajman ak pataj."
        ]
      }
    }
  },
  {
    "id": "group-colors-and-badges",
    "version": "0.9.0",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Cores de grupo e emblemas coloridos",
        "items": [
          "Cada grupo recebe automaticamente uma cor diferente de uma paleta de 14 cores padrão bem legíveis.",
          "Na configuração do torneio e na seção \"Jogadores e grupos\" da visão ao vivo, o organizador pode escolher outra cor para cada grupo com um seletor compacto de cores.",
          "Emblemas coloridos de grupo aparecem nas tabelas de classificação, nos cartões de quadra das partidas atuais, nas rodadas anteriores, no modo TV (filtro, classificação e quadras), nas listas de jogadores e grupos e nos grupos do flyer 9:16 do torneio.",
          "A cor do grupo é salva com o torneio e sincronizada com espectadores e modo TV. Torneios antigos sem cor salva recebem cores determinísticas pela posição do grupo."
        ]
      },
      "de": {
        "title": "Gruppenfarben und farbige Gruppen-Badges",
        "items": [
          "Jede Gruppe erhält automatisch eine eigene Farbe aus einer Palette von 14 gut lesbaren Standardfarben.",
          "Im Turnier-Setup und im Bereich \"Spieler und Gruppen\" der Live-Ansicht kann der Organisator für jede Gruppe über eine kompakte Farbauswahl eine andere Farbe wählen.",
          "Farbige Gruppen-Badges erscheinen in den Ranglisten, auf den Platz-Karten der laufenden Spiele, in den vergangenen Runden, im TV-Modus (Filter, Rangliste und Plätze), in den Spieler- und Gruppenlisten und bei den Gruppen auf dem 9:16-Turnier-Flyer.",
          "Die Gruppenfarbe wird mit dem Turnier gespeichert und mit Zuschauern und TV-Modus synchronisiert. Ältere Turniere ohne gespeicherte Farbe erhalten deterministische Farben nach der Position der Gruppe."
        ]
      },
      "en": {
        "title": "Group colors and colored group badges",
        "items": [
          "Each group automatically gets its own color from a palette of 14 easy-to-read default colors.",
          "In tournament setup and in the \"Players and groups\" section of the live view, the organizer can pick a different color for each group with a compact color picker.",
          "Colored group badges appear in the standings, on the court cards of current matches, in past rounds, in TV mode (filter, standings and courts), in the player and group lists, and on the groups of the 9:16 tournament flyer.",
          "The group color is saved with the tournament and synced to spectators and TV mode. Older tournaments without a saved color get deterministic colors based on the group position."
        ]
      },
      "es": {
        "title": "Colores de grupo e insignias de grupo en color",
        "items": [
          "Cada grupo recibe automáticamente un color propio de una paleta de 14 colores predeterminados fáciles de leer.",
          "En la configuración del torneo y en la sección \"Jugadores y grupos\" de la vista en vivo, el organizador puede elegir otro color para cada grupo con un selector de color compacto.",
          "Las insignias de grupo en color aparecen en las clasificaciones, en las tarjetas de pista de los partidos actuales, en las rondas anteriores, en el modo TV (filtro, clasificación y pistas), en las listas de jugadores y grupos y en los grupos del flyer 9:16 del torneo.",
          "El color del grupo se guarda con el torneo y se sincroniza con espectadores y modo TV. Los torneos antiguos sin color guardado reciben colores deterministas según la posición del grupo."
        ]
      },
      "fr": {
        "title": "Couleurs de groupe et badges de groupe colorés",
        "items": [
          "Chaque groupe reçoit automatiquement sa propre couleur parmi une palette de 14 couleurs par défaut bien lisibles.",
          "Dans la configuration du tournoi et dans la section \"Joueurs et groupes\" de la vue en direct, l'organisateur peut choisir une autre couleur pour chaque groupe avec un sélecteur de couleur compact.",
          "Des badges de groupe colorés apparaissent dans les classements, sur les cartes de terrain des matchs en cours, dans les tours précédents, en mode TV (filtre, classement et terrains), dans les listes de joueurs et de groupes et sur les groupes du flyer 9:16 du tournoi.",
          "La couleur du groupe est enregistrée avec le tournoi et synchronisée avec les spectateurs et le mode TV. Les anciens tournois sans couleur enregistrée reçoivent des couleurs déterministes selon la position du groupe."
        ]
      },
      "it": {
        "title": "Colori dei gruppi e badge di gruppo colorati",
        "items": [
          "Ogni gruppo riceve automaticamente un colore proprio da una tavolozza di 14 colori predefiniti ben leggibili.",
          "Nella configurazione del torneo e nella sezione \"Giocatori e gruppi\" della vista live, l'organizzatore può scegliere un altro colore per ogni gruppo con un selettore di colori compatto.",
          "I badge di gruppo colorati compaiono nelle classifiche, nelle schede dei campi delle partite in corso, nei turni precedenti, nella modalità TV (filtro, classifica e campi), negli elenchi di giocatori e gruppi e sui gruppi del flyer 9:16 del torneo.",
          "Il colore del gruppo viene salvato con il torneo e sincronizzato con spettatori e modalità TV. I tornei precedenti senza colore salvato ricevono colori deterministici in base alla posizione del gruppo."
        ]
      },
      "nl": {
        "title": "Groepskleuren en gekleurde groepsbadges",
        "items": [
          "Elke groep krijgt automatisch een eigen kleur uit een palet van 14 goed leesbare standaardkleuren.",
          "In de toernooi-instellingen en in de sectie \"Spelers en groepen\" van de liveweergave kan de organisator met een compacte kleurkiezer een andere kleur voor elke groep kiezen.",
          "Gekleurde groepsbadges verschijnen in de standen, op de baankaarten van de huidige wedstrijden, in eerdere rondes, in de tv-modus (filter, stand en banen), in de spelers- en groepslijsten en bij de groepen op de 9:16-toernooiflyer.",
          "De groepskleur wordt met het toernooi opgeslagen en gesynchroniseerd met toeschouwers en de tv-modus. Oudere toernooien zonder opgeslagen kleur krijgen deterministische kleuren op basis van de positie van de groep."
        ]
      },
      "pl": {
        "title": "Kolory grup i kolorowe oznaczenia grup",
        "items": [
          "Każda grupa automatycznie otrzymuje własny kolor z palety 14 czytelnych kolorów domyślnych.",
          "W konfiguracji turnieju oraz w sekcji \"Gracze i grupy\" widoku na żywo organizator może wybrać inny kolor dla każdej grupy za pomocą kompaktowego wyboru koloru.",
          "Kolorowe oznaczenia grup pojawiają się w tabelach wyników, na kartach kortów bieżących meczów, w poprzednich rundach, w trybie TV (filtr, tabela i korty), na listach graczy i grup oraz przy grupach na ulotce turniejowej 9:16.",
          "Kolor grupy jest zapisywany z turniejem i synchronizowany z widzami i trybem TV. Starsze turnieje bez zapisanego koloru otrzymują deterministyczne kolory według pozycji grupy."
        ]
      },
      "ru": {
        "title": "Цвета групп и цветные значки групп",
        "items": [
          "Каждая группа автоматически получает свой цвет из палитры 14 хорошо читаемых стандартных цветов.",
          "В настройке турнира и в разделе «Игроки и группы» режима live организатор может выбрать другой цвет для каждой группы с помощью компактного выбора цвета.",
          "Цветные значки групп отображаются в турнирных таблицах, на карточках кортов текущих матчей, в прошедших раундах, в режиме TV (фильтр, таблица и корты), в списках игроков и групп и у групп на флаере турнира 9:16.",
          "Цвет группы сохраняется вместе с турниром и синхронизируется со зрителями и режимом TV. Старые турниры без сохранённого цвета получают детерминированные цвета по позиции группы."
        ]
      },
      "sv": {
        "title": "Gruppfärger och färgade gruppmärken",
        "items": [
          "Varje grupp får automatiskt en egen färg från en palett med 14 lättlästa standardfärger.",
          "I turneringsinställningarna och i avsnittet \"Spelare och grupper\" i livevyn kan organisatören välja en annan färg för varje grupp med en kompakt färgväljare.",
          "Färgade gruppmärken visas i tabellerna, på bankorten för pågående matcher, i tidigare rundor, i TV-läget (filter, tabell och banor), i spelar- och grupplistorna och vid grupperna på turneringsflyern i formatet 9:16.",
          "Gruppfärgen sparas med turneringen och synkroniseras med åskådare och TV-läget. Äldre turneringar utan sparad färg får deterministiska färger utifrån gruppens position."
        ]
      },
      "ht": {
        "title": "Koulè gwoup ak badj gwoup koulè",
        "items": [
          "Chak gwoup resevwa otomatikman pwòp koulè li nan yon palèt 14 koulè estanda ki fasil pou li.",
          "Nan konfigirasyon tounwa a ak nan seksyon \"Jwè ak gwoup\" nan vi an dirèk la, òganizatè a ka chwazi yon lòt koulè pou chak gwoup ak yon seleksyon koulè kontra.",
          "Badj gwoup koulè parèt nan klasman yo, sou kat teren match aktyèl yo, nan wonn ki pase yo, nan mòd TV (filtè, klasman ak teren), nan lis jwè ak gwoup yo, ak sou gwoup yo nan flayè tounwa 9:16 la.",
          "Koulè gwoup la anrejistre ak tounwa a epi li sinkwonize ak espektatè yo ak mòd TV. Ansyen tounwa ki pa gen koulè anrejistre resevwa koulè detèminis selon pozisyon gwoup la."
        ]
      }
    }
  },
  {
    "id": "tournament-flyer-generator",
    "version": "0.8.0",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Novo gerador de flyers do torneio",
        "items": [
          "Na configuração do torneio, o novo cartão recolhível \"Flyer do torneio\" cria uma imagem PNG 9:16 no visual do clube Parahyba Padel para Stories do Instagram, status do WhatsApp ou e-mail.",
          "O flyer usa o nome do torneio, a data e o horário de início (no idioma da interface), o formato com a variante ativa e os grupos da configuração, e funciona antes de adicionar jogadores.",
          "Um link opcional de informações ou inscrição (grupo do WhatsApp, Gripo, Instagram ou clube) adiciona um QR code e o link curto ao flyer. Só são aceitos links http:// ou https://.",
          "A prévia ao vivo pode ser baixada como PNG ou compartilhada diretamente pelo menu de compartilhamento do dispositivo, quando o navegador permite compartilhar arquivos."
        ]
      },
      "de": {
        "title": "Neuer Generator für Turnier-Flyer",
        "items": [
          "Im Turnier-Setup erstellt die neue aufklappbare Karte \"Turnier-Flyer\" ein PNG-Bild im Format 9:16 im Parahyba-Padel-Clubdesign für Instagram-Storys, den WhatsApp-Status oder E-Mails.",
          "Der Flyer übernimmt Turniername, Datum und Startzeit (in der Sprache der Oberfläche), das Format mit der aktiven Variante und die Gruppen aus dem Setup und funktioniert schon, bevor Spieler eingetragen sind.",
          "Ein optionaler Info- oder Anmeldelink (WhatsApp-Gruppe, Gripo, Instagram oder Club) fügt dem Flyer einen QR-Code und den kurzen Link hinzu. Akzeptiert werden nur http://- oder https://-Links.",
          "Die Live-Vorschau lässt sich als PNG herunterladen oder, wenn der Browser das Teilen von Dateien unterstützt, direkt über das Teilen-Menü des Geräts teilen."
        ]
      },
      "en": {
        "title": "New tournament flyer generator",
        "items": [
          "In tournament setup, the new collapsible \"Tournament flyer\" card creates a 9:16 PNG image in the Parahyba Padel club style for Instagram Stories, WhatsApp status or email.",
          "The flyer uses the tournament name, the date and start time (in the interface language), the format with its active variant, and the groups from setup, and it works before any players are added.",
          "An optional info or registration link (WhatsApp group, Gripo, Instagram or club) adds a QR code and the short link to the flyer. Only http:// or https:// links are accepted.",
          "The live preview can be downloaded as a PNG or shared directly through the device share menu when the browser supports sharing files."
        ]
      },
      "es": {
        "title": "Nuevo generador de flyers del torneo",
        "items": [
          "En la configuración del torneo, la nueva tarjeta desplegable \"Flyer del torneo\" crea una imagen PNG 9:16 con el estilo del club Parahyba Padel para historias de Instagram, estados de WhatsApp o correo electrónico.",
          "El flyer usa el nombre del torneo, la fecha y la hora de inicio (en el idioma de la interfaz), el formato con su variante activa y los grupos de la configuración, y funciona antes de añadir jugadores.",
          "Un enlace opcional de información o inscripción (grupo de WhatsApp, Gripo, Instagram o club) añade un código QR y el enlace corto al flyer. Solo se aceptan enlaces http:// o https://.",
          "La vista previa en vivo se puede descargar como PNG o compartir directamente mediante el menú de compartir del dispositivo cuando el navegador permite compartir archivos."
        ]
      },
      "fr": {
        "title": "Nouveau générateur de flyers de tournoi",
        "items": [
          "Dans la configuration du tournoi, la nouvelle carte dépliable « Flyer du tournoi » crée une image PNG 9:16 au style du club Parahyba Padel pour les stories Instagram, les statuts WhatsApp ou les e-mails.",
          "Le flyer reprend le nom du tournoi, la date et l’heure de début (dans la langue de l’interface), le format avec sa variante active et les groupes de la configuration, et fonctionne avant l’ajout des joueurs.",
          "Un lien facultatif d’information ou d’inscription (groupe WhatsApp, Gripo, Instagram ou club) ajoute un QR code et le lien court au flyer. Seuls les liens http:// ou https:// sont acceptés.",
          "L’aperçu en direct peut être téléchargé en PNG ou partagé directement via le menu de partage de l’appareil lorsque le navigateur permet de partager des fichiers."
        ]
      },
      "it": {
        "title": "Nuovo generatore di flyer del torneo",
        "items": [
          "Nella configurazione del torneo, la nuova scheda richiudibile \"Flyer del torneo\" crea un’immagine PNG 9:16 nello stile del club Parahyba Padel per le storie di Instagram, gli stati di WhatsApp o le e-mail.",
          "Il flyer usa il nome del torneo, la data e l’ora di inizio (nella lingua dell’interfaccia), il formato con la variante attiva e i gruppi della configurazione, e funziona prima di aggiungere i giocatori.",
          "Un link facoltativo per informazioni o iscrizione (gruppo WhatsApp, Gripo, Instagram o club) aggiunge al flyer un codice QR e il link breve. Sono accettati solo link http:// o https://.",
          "L’anteprima dal vivo può essere scaricata come PNG o condivisa direttamente tramite il menu di condivisione del dispositivo quando il browser consente di condividere file."
        ]
      },
      "nl": {
        "title": "Nieuwe generator voor toernooiflyers",
        "items": [
          "In de toernooisetup maakt de nieuwe uitklapbare kaart \"Toernooiflyer\" een PNG-afbeelding van 9:16 in de clubstijl van Parahyba Padel voor Instagram Stories, WhatsApp-status of e-mail.",
          "De flyer gebruikt de toernooinaam, de datum en starttijd (in de taal van de interface), het format met de actieve variant en de groepen uit de setup, en werkt al voordat er spelers zijn toegevoegd.",
          "Een optionele info- of inschrijflink (WhatsApp-groep, Gripo, Instagram of club) voegt een QR-code en de korte link aan de flyer toe. Alleen http://- of https://-links worden geaccepteerd.",
          "Het live voorbeeld kan als PNG worden gedownload of direct via het deelmenu van het apparaat worden gedeeld als de browser het delen van bestanden ondersteunt."
        ]
      },
      "pl": {
        "title": "Nowy generator ulotek turniejowych",
        "items": [
          "W konfiguracji turnieju nowa rozwijana karta \"Ulotka turnieju\" tworzy obraz PNG 9:16 w stylu klubu Parahyba Padel na relacje na Instagramie, status WhatsApp lub e-mail.",
          "Ulotka wykorzystuje nazwę turnieju, datę i godzinę rozpoczęcia (w języku interfejsu), format z aktywnym wariantem oraz grupy z konfiguracji i działa, zanim dodasz graczy.",
          "Opcjonalny link z informacjami lub zapisami (grupa WhatsApp, Gripo, Instagram lub klub) dodaje do ulotki kod QR i krótki link. Akceptowane są tylko linki http:// lub https://.",
          "Podgląd na żywo można pobrać jako PNG lub udostępnić bezpośrednio przez menu udostępniania urządzenia, jeśli przeglądarka obsługuje udostępnianie plików."
        ]
      },
      "ru": {
        "title": "Новый генератор флаеров турнира",
        "items": [
          "В настройках турнира новая сворачиваемая карточка «Флаер турнира» создаёт изображение PNG 9:16 в клубном стиле Parahyba Padel для историй Instagram, статуса WhatsApp или электронной почты.",
          "Флаер использует название турнира, дату и время начала (на языке интерфейса), формат с активным вариантом и группы из настроек и работает ещё до добавления игроков.",
          "Необязательная ссылка с информацией или регистрацией (группа WhatsApp, Gripo, Instagram или клуб) добавляет на флаер QR-код и короткую ссылку. Принимаются только ссылки http:// или https://.",
          "Предпросмотр можно скачать как PNG или сразу отправить через меню «Поделиться» устройства, если браузер поддерживает отправку файлов."
        ]
      },
      "sv": {
        "title": "Ny generator för turneringsflyers",
        "items": [
          "I turneringsinställningarna skapar det nya utfällbara kortet \"Turneringsflyer\" en PNG-bild i formatet 9:16 i Parahyba Padels klubbstil för Instagram-händelser, WhatsApp-status eller e-post.",
          "Flyern använder turneringens namn, datum och starttid (på gränssnittets språk), formatet med dess aktiva variant och grupperna från inställningarna, och fungerar innan några spelare har lagts till.",
          "En valfri info- eller anmälningslänk (WhatsApp-grupp, Gripo, Instagram eller klubben) lägger till en QR-kod och den korta länken på flyern. Endast http://- eller https://-länkar accepteras.",
          "Liveförhandsvisningen kan laddas ner som PNG eller delas direkt via enhetens delningsmeny när webbläsaren stöder delning av filer."
        ]
      },
      "ht": {
        "title": "Nouvo jeneratè flyer tounwa",
        "items": [
          "Nan konfigirasyon tounwa a, nouvo kat \"Flyer tounwa a\" ki ka dewoule a kreye yon imaj PNG 9:16 nan estil klib Parahyba Padel pou Story Instagram, estati WhatsApp oswa imèl.",
          "Flyer a pran non tounwa a, dat la ak lè kòmansman an (nan lang entèfas la), fòma a ak varyant aktif li, ak gwoup yo nan konfigirasyon an, e li mache menm anvan ou ajoute jwè.",
          "Yon lyen enfòmasyon oswa enskripsyon opsyonèl (gwoup WhatsApp, Gripo, Instagram oswa klib) ajoute yon kòd QR ak lyen kout la sou flyer a. Se sèlman lyen http:// oswa https:// ki aksepte.",
          "Ou ka telechaje apèsi an dirèk la kòm PNG oswa pataje l dirèkteman atravè meni pataj aparèy la lè navigatè a pèmèt pataje fichye."
        ]
      }
    }
  },
  {
    "id": "tv-header-variant-rules-sign-in-install",
    "version": "0.7.0",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Modo TV mais compacto, regras da variante e instalação do app",
        "items": [
          "No modo TV, a linha de status separada \"Modo TV\" abaixo do cabeçalho foi removida. O indicador de sincronização ao vivo (por exemplo \"Ao vivo\") fica agora no cabeçalho, ao lado do seletor de idioma.",
          "No modo TV com vários grupos, o filtro de grupos (\"Todos os grupos\" e cada grupo) passou para logo abaixo do cabeçalho, porque filtra a página inteira: classificações, partidas ao vivo e \"A seguir\".",
          "\"Como se joga aqui\" mostra agora no título o formato e a variante ativa (por exemplo Mexicano · Swiss mix) e explica as regras de pareamento dessa variante, inclusive a classificação Elo oculta quando o pareamento por Elo está ativado.",
          "Corrigido: torneios Mexicano com Rating-Elo formavam as próximas rodadas com o pareamento clássico por classificação. Agora o Rating-Elo pareia os jogadores pela classificação Elo oculta.",
          "Nos links compartilhados do torneio e nos links públicos de TV, o menu do espectador mostra \"Entrar\" (com e-mail e senha) em vez de \"Acesso do organizador (link único ou código QR)\". Uma nota discreta abaixo do formulário de login explica que organizadores adicionais também podem entrar com um link único ou código QR compartilhado por um organizador.",
          "\"Instalar app\" no menu agora funciona: no Chrome e no Edge (computador e Android) abre diretamente a janela de instalação do navegador. Nos outros casos, abre uma página com instruções curtas: no iPhone e no iPad \"Compartilhar\" e depois \"Adicionar à Tela de Início\", nos demais navegadores a opção correspondente do menu do navegador.",
          "O item de menu \"Instalar app\" fica totalmente oculto quando o app já está instalado."
        ]
      },
      "de": {
        "title": "Kompakterer TV-Modus, Variantenregeln und App-Installation",
        "items": [
          "Im TV-Modus entfällt die separate Statuszeile «TV-Modus» unter der Kopfzeile. Die Live-Sync-Anzeige (zum Beispiel «Live») steht jetzt in der Kopfzeile neben der Sprachauswahl.",
          "Im TV-Modus mit mehreren Gruppen steht der Gruppenfilter («Alle Gruppen» und jede Gruppe) jetzt direkt unter der Kopfzeile, weil er die ganze TV-Seite filtert: Tabellen, laufende Spiele und «Als Nächstes».",
          "«So wird hier gespielt» zeigt im Titel jetzt das Format und die aktive Variante (zum Beispiel Mexicano · Swiss mix) und erklärt die Paarungsregeln dieser Variante, einschliesslich der versteckten Elo-Wertung, wenn die Elo-Paarung aktiviert ist.",
          "Behoben: Mexicano-Turniere mit Rating-Elo haben die nächsten Runden mit der klassischen Paarung nach Tabelle gebildet. Rating-Elo paart die Spieler jetzt nach ihrer versteckten Elo-Wertung.",
          "Auf geteilten Turnierlinks und öffentlichen TV-Links zeigt das Zuschauermenü «Anmelden» (mit E-Mail und Passwort) statt «Organisator-Zugang (Einmal-Link oder QR-Code)». Ein dezenter Hinweis unter dem Anmeldeformular erklärt, dass weitere Organisatoren auch über einen Einmal-Link oder QR-Code beitreten können, den ein Organisator teilt.",
          "«App installieren» im Menü funktioniert jetzt: In Chrome und Edge (Computer und Android) öffnet es direkt den Installationsdialog des Browsers. Sonst öffnet es eine Seite mit einer kurzen Anleitung: auf dem iPhone und iPad «Teilen» und dann «Zum Home-Bildschirm», in anderen Browsern die entsprechende Option im Browser-Menü.",
          "Der Menüpunkt «App installieren» ist komplett ausgeblendet, wenn die App bereits installiert ist."
        ]
      },
      "en": {
        "title": "More compact TV mode, variant rules and app installation",
        "items": [
          "In TV mode, the separate \"TV mode\" status row below the header is removed. The live-sync indicator (for example \"Live\") now sits in the header, next to the language selector.",
          "In TV mode with several groups, the group filter (\"All groups\" and each group) moved to directly below the header, because it filters the whole TV page: standings, live matches and \"Up next\".",
          "\"How we play here\" now shows the format and the active variant in its heading (for example Mexicano · Swiss mix) and explains that variant's pairing rules, including the hidden Elo rating when Elo pairing is enabled.",
          "Fixed: Mexicano tournaments with Rating-Elo generated their next rounds with the classic standings-based pairing. Rating-Elo now pairs players by their hidden Elo rating.",
          "On shared tournament links and public TV links, the spectator menu shows \"Sign in\" (with email and password) instead of \"Organizer access (one-time link or QR code)\". A subtle note below the login form explains that additional organizers can also join with a one-time link or QR code shared by an organizer.",
          "\"Install app\" in the menu now works: in Chrome and Edge (desktop and Android) it opens the browser's install dialog directly. Otherwise it opens a page with short instructions: on iPhone and iPad \"Share\" and then \"Add to Home Screen\", in other browsers the matching option in the browser menu.",
          "The \"Install app\" menu entry is hidden completely when the app is already installed."
        ]
      },
      "es": {
        "title": "Modo TV más compacto, reglas de la variante e instalación de la app",
        "items": [
          "En el modo TV se eliminó la fila de estado separada \"Modo TV\" debajo del encabezado. El indicador de sincronización en vivo (por ejemplo \"En vivo\") está ahora en el encabezado, junto al selector de idioma.",
          "En el modo TV con varios grupos, el filtro de grupos (\"Todos los grupos\" y cada grupo) pasó a estar justo debajo del encabezado, porque filtra toda la página TV: clasificaciones, partidos en vivo y \"A continuación\".",
          "\"Cómo se juega aquí\" muestra ahora en el título el formato y la variante activa (por ejemplo Mexicano · Swiss mix) y explica las reglas de emparejamiento de esa variante, incluida la clasificación Elo oculta cuando el emparejamiento por Elo está activado.",
          "Corregido: los torneos Mexicano con Rating-Elo formaban las siguientes rondas con el emparejamiento clásico por clasificación. Ahora Rating-Elo empareja a los jugadores según su clasificación Elo oculta.",
          "En los enlaces compartidos del torneo y en los enlaces públicos de TV, el menú del espectador muestra \"Entrar\" (con correo y contraseña) en lugar de \"Acceso de organizador (enlace único o código QR)\". Una nota discreta debajo del formulario de inicio de sesión explica que los organizadores adicionales también pueden unirse con un enlace único o un código QR compartido por un organizador.",
          "\"Instalar app\" en el menú ahora funciona: en Chrome y Edge (ordenador y Android) abre directamente el diálogo de instalación del navegador. En los demás casos abre una página con instrucciones breves: en iPhone y iPad \"Compartir\" y luego \"Añadir a pantalla de inicio\", en otros navegadores la opción correspondiente del menú del navegador.",
          "La opción de menú \"Instalar app\" se oculta por completo cuando la app ya está instalada."
        ]
      },
      "fr": {
        "title": "Mode TV plus compact, règles de la variante et installation de l'app",
        "items": [
          "En mode TV, la ligne d'état séparée « Mode TV » sous l'en-tête a été supprimée. L'indicateur de synchronisation en direct (par exemple « Direct ») se trouve désormais dans l'en-tête, à côté du sélecteur de langue.",
          "En mode TV avec plusieurs groupes, le filtre de groupes (« Tous les groupes » et chaque groupe) se trouve désormais juste sous l'en-tête, car il filtre toute la page TV : classements, matchs en direct et « À suivre ».",
          "« Comment on joue ici » affiche désormais dans son titre le format et la variante active (par exemple Mexicano · Swiss mix) et explique les règles d'appariement de cette variante, y compris le classement Elo caché lorsque l'appariement Elo est activé.",
          "Corrigé : les tournois Mexicano avec Rating-Elo formaient les manches suivantes avec l'appariement classique selon le classement. Rating-Elo apparie désormais les joueurs selon leur classement Elo caché.",
          "Sur les liens de tournoi partagés et les liens TV publics, le menu spectateur affiche « Se connecter » (avec e-mail et mot de passe) au lieu de « Accès organisateur (lien unique ou QR code) ». Une note discrète sous le formulaire de connexion explique que les organisateurs supplémentaires peuvent aussi rejoindre avec un lien unique ou un QR code partagé par un organisateur.",
          "« Installer l'app » dans le menu fonctionne désormais : dans Chrome et Edge (ordinateur et Android), il ouvre directement la fenêtre d'installation du navigateur. Sinon, il ouvre une page avec de courtes instructions : sur iPhone et iPad « Partager » puis « Sur l'écran d'accueil », dans les autres navigateurs l'option correspondante du menu du navigateur.",
          "L'entrée de menu « Installer l'app » est entièrement masquée lorsque l'app est déjà installée."
        ]
      },
      "it": {
        "title": "Modalità TV più compatta, regole della variante e installazione dell'app",
        "items": [
          "Nella modalità TV è stata rimossa la riga di stato separata \"Modalità TV\" sotto l'intestazione. L'indicatore di sincronizzazione live (per esempio \"Live\") si trova ora nell'intestazione, accanto al selettore della lingua.",
          "Nella modalità TV con più gruppi, il filtro dei gruppi (\"Tutti i gruppi\" e ogni gruppo) è stato spostato subito sotto l'intestazione, perché filtra l'intera pagina TV: classifiche, partite live e \"A seguire\".",
          "\"Come si gioca qui\" mostra ora nel titolo il formato e la variante attiva (per esempio Mexicano · Swiss mix) e spiega le regole di abbinamento di quella variante, inclusa la classifica Elo nascosta quando l'abbinamento Elo è attivo.",
          "Corretto: i tornei Mexicano con Rating-Elo formavano i turni successivi con l'abbinamento classico in base alla classifica. Ora Rating-Elo abbina i giocatori in base alla loro classifica Elo nascosta.",
          "Nei link condivisi del torneo e nei link TV pubblici, il menu degli spettatori mostra \"Accedi\" (con e-mail e password) invece di \"Accesso organizzatore (link monouso o codice QR)\". Una nota discreta sotto il modulo di accesso spiega che anche altri organizzatori possono partecipare con un link monouso o un codice QR condiviso da un organizzatore.",
          "\"Installa app\" nel menu ora funziona: in Chrome ed Edge (computer e Android) apre direttamente la finestra di installazione del browser. Altrimenti apre una pagina con brevi istruzioni: su iPhone e iPad \"Condividi\" e poi \"Aggiungi alla schermata Home\", negli altri browser l'opzione corrispondente del menu del browser.",
          "La voce di menu \"Installa app\" è completamente nascosta quando l'app è già installata."
        ]
      },
      "nl": {
        "title": "Compactere tv-modus, variantieregels en app-installatie",
        "items": [
          "In de tv-modus is de aparte statusregel \"Tv-modus\" onder de kop verwijderd. De live-synchronisatie-indicator (bijvoorbeeld \"Live\") staat nu in de kop, naast de taalkeuze.",
          "In de tv-modus met meerdere groepen staat het groepsfilter (\"Alle groepen\" en elke groep) nu direct onder de kop, omdat het de hele tv-pagina filtert: standen, live wedstrijden en \"Hierna\".",
          "\"Zo wordt hier gespeeld\" toont in de titel nu het format en de actieve variant (bijvoorbeeld Mexicano · Swiss mix) en legt de koppelingsregels van die variant uit, inclusief de verborgen Elo-rating wanneer Elo-koppeling is ingeschakeld.",
          "Opgelost: Mexicano-toernooien met Rating-Elo vormden de volgende rondes met de klassieke koppeling op basis van de stand. Rating-Elo koppelt de spelers nu op basis van hun verborgen Elo-rating.",
          "Op gedeelde toernooilinks en openbare tv-links toont het toeschouwersmenu \"Aanmelden\" (met e-mail en wachtwoord) in plaats van \"Organisatortoegang (eenmalige link of QR-code)\". Een subtiele melding onder het aanmeldformulier legt uit dat extra organisatoren ook kunnen meedoen via een eenmalige link of QR-code die een organisator deelt.",
          "\"App installeren\" in het menu werkt nu: in Chrome en Edge (computer en Android) opent het direct het installatievenster van de browser. Anders opent het een pagina met korte instructies: op iPhone en iPad \"Deel\" en daarna \"Zet op beginscherm\", in andere browsers de bijbehorende optie in het browsermenu.",
          "Het menu-item \"App installeren\" is volledig verborgen wanneer de app al is geïnstalleerd."
        ]
      },
      "pl": {
        "title": "Bardziej kompaktowy tryb TV, zasady wariantu i instalacja aplikacji",
        "items": [
          "W trybie TV usunięto osobny wiersz stanu \"Tryb TV\" pod nagłówkiem. Wskaźnik synchronizacji na żywo (na przykład \"Na żywo\") znajduje się teraz w nagłówku, obok wyboru języka.",
          "W trybie TV z kilkoma grupami filtr grup (\"Wszystkie grupy\" i każda grupa) znajduje się teraz bezpośrednio pod nagłówkiem, ponieważ filtruje całą stronę TV: tabele, mecze na żywo i \"Następnie\".",
          "\"Jak się tu gra\" pokazuje teraz w tytule format i aktywny wariant (na przykład Mexicano · Swiss mix) oraz wyjaśnia zasady dobierania par tego wariantu, w tym ukryty ranking Elo, gdy dobieranie według Elo jest włączone.",
          "Naprawiono: turnieje Mexicano z Rating-Elo tworzyły kolejne rundy klasycznym dobieraniem par według tabeli. Teraz Rating-Elo dobiera graczy według ich ukrytego rankingu Elo.",
          "W udostępnionych linkach turnieju i publicznych linkach TV menu widza pokazuje \"Zaloguj się\" (e-mailem i hasłem) zamiast \"Dostęp organizatora (jednorazowy link lub kod QR)\". Dyskretna uwaga pod formularzem logowania wyjaśnia, że dodatkowi organizatorzy mogą też dołączyć przez jednorazowy link lub kod QR udostępniony przez organizatora.",
          "\"Zainstaluj aplikację\" w menu teraz działa: w Chrome i Edge (komputer i Android) otwiera bezpośrednio okno instalacji przeglądarki. W pozostałych przypadkach otwiera stronę z krótką instrukcją: na iPhonie i iPadzie \"Udostępnij\", a następnie \"Do ekranu początkowego\", w innych przeglądarkach odpowiednią opcję w menu przeglądarki.",
          "Pozycja menu \"Zainstaluj aplikację\" jest całkowicie ukryta, gdy aplikacja jest już zainstalowana."
        ]
      },
      "ru": {
        "title": "Более компактный режим ТВ, правила варианта и установка приложения",
        "items": [
          "В режиме ТВ отдельная строка состояния «Режим ТВ» под шапкой удалена. Индикатор синхронизации (например, «В эфире») теперь находится в шапке, рядом с выбором языка.",
          "В режиме ТВ с несколькими группами фильтр групп («Все группы» и каждая группа) теперь расположен прямо под шапкой, потому что он фильтрует всю страницу ТВ: таблицы, текущие матчи и «Далее».",
          "«Как здесь играют» теперь показывает в заголовке формат и активный вариант (например, Mexicano · Swiss mix) и объясняет правила формирования пар этого варианта, включая скрытый рейтинг Elo, если включено формирование пар по Elo.",
          "Исправлено: турниры Mexicano с Rating-Elo формировали следующие раунды классическим способом по таблице. Теперь Rating-Elo формирует пары по скрытому рейтингу Elo игроков.",
          "По общим ссылкам на турнир и публичным ссылкам ТВ меню зрителя показывает «Войти» (по эл. почте и паролю) вместо «Доступ организатора (одноразовая ссылка или QR-код)». Ненавязчивая подсказка под формой входа объясняет, что дополнительные организаторы также могут присоединиться по одноразовой ссылке или QR-коду, которым поделился организатор.",
          "«Установить приложение» в меню теперь работает: в Chrome и Edge (компьютер и Android) оно сразу открывает окно установки браузера. В остальных случаях открывается страница с короткой инструкцией: на iPhone и iPad «Поделиться», затем «На экран „Домой“», в других браузерах — соответствующий пункт меню браузера.",
          "Пункт меню «Установить приложение» полностью скрыт, если приложение уже установлено."
        ]
      },
      "sv": {
        "title": "Mer kompakt TV-läge, variantregler och installation av appen",
        "items": [
          "I TV-läget har den separata statusraden \"TV-läge\" under sidhuvudet tagits bort. Indikatorn för livesynkronisering (till exempel \"Live\") finns nu i sidhuvudet, bredvid språkvalet.",
          "I TV-läget med flera grupper finns gruppfiltret (\"Alla grupper\" och varje grupp) nu direkt under sidhuvudet, eftersom det filtrerar hela TV-sidan: ställning, livematcher och \"Härnäst\".",
          "\"Så spelar vi här\" visar nu formatet och den aktiva varianten i rubriken (till exempel Mexicano · Swiss mix) och förklarar variantens regler för hur par sätts ihop, inklusive den dolda Elo-rankingen när Elo-parning är aktiverad.",
          "Åtgärdat: Mexicano-turneringar med Rating-Elo bildade nästa ronder med den klassiska parningen efter ställningen. Rating-Elo parar nu ihop spelarna efter deras dolda Elo-ranking.",
          "På delade turneringslänkar och offentliga TV-länkar visar åskådarmenyn \"Logga in\" (med e-post och lösenord) i stället för \"Arrangörsåtkomst (engångslänk eller QR-kod)\". En diskret notis under inloggningsformuläret förklarar att fler arrangörer också kan ansluta via en engångslänk eller QR-kod som en arrangör delar.",
          "\"Installera appen\" i menyn fungerar nu: i Chrome och Edge (dator och Android) öppnar det webbläsarens installationsdialog direkt. Annars öppnas en sida med korta instruktioner: på iPhone och iPad \"Dela\" och sedan \"Lägg till på hemskärmen\", i andra webbläsare motsvarande alternativ i webbläsarmenyn.",
          "Menyalternativet \"Installera appen\" döljs helt när appen redan är installerad."
        ]
      },
      "ht": {
        "title": "Mòd TV pi konpak, règ varyant lan ak enstalasyon app la",
        "items": [
          "Nan mòd TV a, liy estati apa \"Mòd TV\" ki te anba antèt la retire. Endikatè senkronizasyon an dirèk la (pa egzanp \"An dirèk\") ye kounye a nan antèt la, bò kote chwa lang lan.",
          "Nan mòd TV ak plizyè gwoup, filtè gwoup yo (\"Tout gwoup\" ak chak gwoup) ye kounye a dirèkteman anba antèt la, paske li filtre tout paj TV a: klasman yo, match an dirèk yo ak \"Apre sa\".",
          "\"Kijan yo jwe isit la\" montre kounye a nan tit li fòma a ak varyant aktif la (pa egzanp Mexicano · Swiss mix) epi li esplike règ pou fè pè nan varyant sa a, ansanm ak klasman Elo kache a lè fè pè selon Elo aktive.",
          "Korije: tounwa Mexicano ak Rating-Elo te fè pwochen wonn yo ak fason klasik pou fè pè selon klasman an. Kounye a Rating-Elo fè pè jwè yo selon klasman Elo kache yo.",
          "Sou lyen tounwa yo pataje ak lyen TV piblik yo, meni espektatè a montre \"Konekte\" (ak imèl ak modpas) olye \"Aksè òganizatè (lyen yon sèl fwa oswa kòd QR)\". Yon ti nòt anba fòmilè koneksyon an esplike lòt òganizatè kapab antre tou ak yon lyen yon sèl fwa oswa yon kòd QR yon òganizatè pataje.",
          "\"Enstale app la\" nan meni an ap mache kounye a: nan Chrome ak Edge (òdinatè ak Android) li louvri dirèkteman fenèt enstalasyon navigatè a. Sinon li louvri yon paj ak kout enstriksyon: sou iPhone ak iPad \"Pataje\" epi apre \"Ajoute sou ekran dakèy la\", nan lòt navigatè opsyon ki koresponn nan meni navigatè a.",
          "Antre meni \"Enstale app la\" kache nèt lè app la deja enstale."
        ]
      }
    }
  },
  {
    "id": "group-reorder-live-sync",
    "version": "0.6.2",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Reordenar grupos e ordem correta no link para espectadores",
        "items": [
          "Na lista de grupos da configuração e na seção \"Jogadores e grupos\" da tela ao vivo, cada grupo tem agora botões para mover para cima e para baixo.",
          "A nova ordem dos grupos vale para as classificações ao vivo, os filtros de grupo, as rodadas anteriores, o modo TV e os espectadores.",
          "Corrigido: o link para espectadores podia voltar a mostrar os grupos em ordem alfabética, porque a sincronização ao vivo reenviava um estado antigo salvo. Agora os espectadores veem sempre a mesma ordem de grupos que a página do torneio."
        ]
      },
      "de": {
        "title": "Gruppen umsortieren und richtige Reihenfolge im Zuschauerlink",
        "items": [
          "In der Gruppenliste im Setup und im Bereich «Spieler und Gruppen» auf dem Live-Bildschirm hat jede Gruppe jetzt Schaltflächen zum Verschieben nach oben und nach unten.",
          "Die neue Gruppenreihenfolge gilt für die Live-Tabellen, die Gruppenfilter, die bisherigen Runden, den TV-Modus und die Zuschauer.",
          "Behoben: Der Zuschauerlink konnte die Gruppen wieder alphabetisch anzeigen, weil die Live-Synchronisierung einen alten gespeicherten Stand erneut gesendet hat. Zuschauer sehen jetzt immer dieselbe Gruppenreihenfolge wie die Turnierseite."
        ]
      },
      "en": {
        "title": "Reorder groups and correct order on the spectator link",
        "items": [
          "In the setup group list and in the \"Players and groups\" section on the live screen, every group now has buttons to move it up or down.",
          "The new group order applies to the live standings, the group filters, past rounds, TV mode and spectators.",
          "Fixed: the spectator link could show the groups in alphabetical order again, because live sync resent an old saved state. Spectators now always see the same group order as the tournament page."
        ]
      },
      "es": {
        "title": "Reordenar grupos y orden correcto en el enlace para espectadores",
        "items": [
          "En la lista de grupos de la configuración y en la sección \"Jugadores y grupos\" de la pantalla en vivo, cada grupo tiene ahora botones para subirlo o bajarlo.",
          "El nuevo orden de los grupos se aplica a las clasificaciones en vivo, los filtros de grupo, las rondas anteriores, el modo TV y los espectadores.",
          "Corregido: el enlace para espectadores podía volver a mostrar los grupos en orden alfabético porque la sincronización en vivo reenviaba un estado antiguo guardado. Ahora los espectadores ven siempre el mismo orden de grupos que la página del torneo."
        ]
      },
      "fr": {
        "title": "Réorganiser les groupes et ordre correct sur le lien spectateur",
        "items": [
          "Dans la liste des groupes de la configuration et dans la section « Joueurs et groupes » de l'écran en direct, chaque groupe dispose désormais de boutons pour le monter ou le descendre.",
          "Le nouvel ordre des groupes s'applique aux classements en direct, aux filtres de groupe, aux manches précédentes, au mode TV et aux spectateurs.",
          "Corrigé : le lien spectateur pouvait de nouveau afficher les groupes par ordre alphabétique, car la synchronisation en direct renvoyait un ancien état enregistré. Les spectateurs voient désormais toujours le même ordre de groupes que la page du tournoi."
        ]
      },
      "it": {
        "title": "Riordinare i gruppi e ordine corretto nel link per gli spettatori",
        "items": [
          "Nell'elenco dei gruppi della configurazione e nella sezione \"Giocatori e gruppi\" della schermata live, ogni gruppo ha ora pulsanti per spostarlo in alto o in basso.",
          "Il nuovo ordine dei gruppi vale per le classifiche live, i filtri dei gruppi, i turni precedenti, la modalità TV e gli spettatori.",
          "Corretto: il link per gli spettatori poteva mostrare di nuovo i gruppi in ordine alfabetico, perché la sincronizzazione live reinviava uno stato salvato precedente. Ora gli spettatori vedono sempre lo stesso ordine dei gruppi della pagina del torneo."
        ]
      },
      "nl": {
        "title": "Groepen herschikken en juiste volgorde op de toeschouwerslink",
        "items": [
          "In de groepslijst bij de configuratie en in de sectie \"Spelers en groepen\" op het live-scherm heeft elke groep nu knoppen om hem omhoog of omlaag te verplaatsen.",
          "De nieuwe groepsvolgorde geldt voor de live standen, de groepsfilters, eerdere rondes, de tv-modus en toeschouwers.",
          "Opgelost: de toeschouwerslink kon de groepen weer alfabetisch tonen, omdat de live synchronisatie een oude opgeslagen stand opnieuw verstuurde. Toeschouwers zien nu altijd dezelfde groepsvolgorde als de toernooipagina."
        ]
      },
      "pl": {
        "title": "Zmiana kolejności grup i prawidłowa kolejność w linku dla widzów",
        "items": [
          "Na liście grup w konfiguracji oraz w sekcji \"Gracze i grupy\" na ekranie na żywo każda grupa ma teraz przyciski do przesuwania w górę lub w dół.",
          "Nowa kolejność grup obowiązuje w tabelach na żywo, filtrach grup, poprzednich rundach, trybie TV i u widzów.",
          "Naprawiono: link dla widzów mógł ponownie pokazywać grupy w kolejności alfabetycznej, ponieważ synchronizacja na żywo ponownie wysyłała stary zapisany stan. Widzowie widzą teraz zawsze tę samą kolejność grup co strona turnieju."
        ]
      },
      "ru": {
        "title": "Изменение порядка групп и правильный порядок по ссылке для зрителей",
        "items": [
          "В списке групп при настройке и в разделе «Игроки и группы» на экране турнира у каждой группы теперь есть кнопки для перемещения вверх или вниз.",
          "Новый порядок групп действует в таблицах, фильтрах групп, прошлых раундах, режиме ТВ и у зрителей.",
          "Исправлено: ссылка для зрителей могла снова показывать группы по алфавиту, потому что синхронизация повторно отправляла старое сохранённое состояние. Теперь зрители всегда видят тот же порядок групп, что и страница турнира."
        ]
      },
      "sv": {
        "title": "Ändra gruppernas ordning och rätt ordning på åskådarlänken",
        "items": [
          "I grupplistan i inställningarna och i avsnittet \"Spelare och grupper\" på liveskärmen har varje grupp nu knappar för att flytta den uppåt eller nedåt.",
          "Den nya gruppordningen gäller för liveställningen, gruppfiltren, tidigare ronder, TV-läget och åskådarna.",
          "Åtgärdat: åskådarlänken kunde åter visa grupperna i alfabetisk ordning, eftersom livesynkroniseringen skickade ett gammalt sparat tillstånd igen. Åskådare ser nu alltid samma gruppordning som turneringssidan."
        ]
      },
      "ht": {
        "title": "Chanje lòd gwoup yo ak bon lòd sou lyen espektatè yo",
        "items": [
          "Nan lis gwoup yo nan konfigirasyon an ak nan seksyon \"Jwè ak gwoup\" sou ekran an dirèk la, chak gwoup gen kounye a bouton pou monte l oswa desann li.",
          "Nouvo lòd gwoup yo aplike pou klasman an dirèk yo, filtè gwoup yo, wonn anvan yo, mòd TV a ak espektatè yo.",
          "Korije: lyen espektatè yo te ka montre gwoup yo ankò selon lòd alfabetik, paske senkronizasyon an dirèk la te revoye yon ansyen eta ki te sove. Kounye a espektatè yo toujou wè menm lòd gwoup ak paj tounwa a."
        ]
      }
    }
  },
  {
    "id": "court-group-setup-order",
    "version": "0.6.1",
    "date": "27.12.2026",
    "kind": "feature",
    "text": {
      "pt-BR": {
        "title": "Quadras e grupos na ordem de cadastro",
        "items": [
          "Em \"Partidas atuais\" e no modo TV, as partidas e os blocos de rodada dos grupos agora aparecem na ordem das quadras cadastradas (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Os grupos aparecem sempre na ordem em que foram cadastrados, também no link para espectadores, onde antes eram mostrados em ordem alfabética.",
          "Nas rodadas anteriores, as partidas de cada rodada também seguem a ordem das quadras.",
          "No modo TV com vários grupos, \"Todos os grupos\" mostra agora uma tabela de classificação separada para cada grupo, na ordem de cadastro, em vez de uma tabela única misturada.",
          "No modo TV com vários grupos, o cabeçalho e \"A seguir\" não mostram mais um único número de rodada. Cada jogo em andamento e cada jogo em \"A seguir\" mostra a quadra, o grupo e a rodada atual ou a próxima rodada daquele grupo, na ordem das quadras."
        ]
      },
      "de": {
        "title": "Plätze und Gruppen in Erfassungsreihenfolge",
        "items": [
          "Unter «Aktuelle Spiele» und im TV-Modus erscheinen die Spiele und die Rundenblöcke der Gruppen jetzt in der Reihenfolge der erfassten Plätze (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Die Gruppen erscheinen immer in der Reihenfolge, in der sie erfasst wurden, auch im Zuschauerlink, wo sie bisher alphabetisch angezeigt wurden.",
          "In den bisherigen Runden folgen die Spiele jeder Runde ebenfalls der Platzreihenfolge.",
          "Im TV-Modus zeigt «Alle Gruppen» bei mehreren Gruppen jetzt für jede Gruppe eine eigene Tabelle in Erfassungsreihenfolge, statt alle Spieler in einer gemeinsamen Tabelle zu mischen.",
          "Im TV-Modus mit mehreren Gruppen zeigen die Kopfzeile und «Als Nächstes» keine einzelne Rundennummer mehr. Jedes laufende Spiel und jedes Spiel unter «Als Nächstes» zeigt Platz, Gruppe und die aktuelle bzw. nächste Runde dieser Gruppe, in der Reihenfolge der Plätze."
        ]
      },
      "en": {
        "title": "Courts and groups in setup order",
        "items": [
          "In \"Current matches\" and in TV mode, matches and group round blocks now appear in the order the courts were entered (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Groups always appear in the order they were entered, including on the spectator link, where they were previously shown alphabetically.",
          "In past rounds, the matches of each round also follow the court order.",
          "In TV mode with several groups, \"All groups\" now shows a separate standings table for each group in setup order instead of one mixed table.",
          "In TV mode with several groups, the header and \"Up next\" no longer show a single round number. Every match in progress and every \"Up next\" match shows its court, its group and that group's current or next round, in court order."
        ]
      },
      "es": {
        "title": "Pistas y grupos en el orden de registro",
        "items": [
          "En \"Partidos actuales\" y en el modo TV, los partidos y los bloques de ronda de los grupos aparecen ahora en el orden de las pistas registradas (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Los grupos aparecen siempre en el orden en que se registraron, también en el enlace para espectadores, donde antes se mostraban en orden alfabético.",
          "En las rondas anteriores, los partidos de cada ronda también siguen el orden de las pistas.",
          "En el modo TV con varios grupos, \"Todos los grupos\" muestra ahora una tabla de clasificación separada para cada grupo, en el orden de registro, en lugar de una sola tabla mezclada.",
          "En el modo TV con varios grupos, el encabezado y \"A continuación\" ya no muestran un único número de ronda. Cada partido en curso y cada partido de \"A continuación\" muestra la pista, el grupo y la ronda actual o la siguiente de ese grupo, en el orden de las pistas."
        ]
      },
      "fr": {
        "title": "Terrains et groupes dans l'ordre de saisie",
        "items": [
          "Dans « Matchs en cours » et en mode TV, les matchs et les blocs de manche des groupes apparaissent désormais dans l'ordre des terrains saisis (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Les groupes apparaissent toujours dans l'ordre où ils ont été saisis, y compris sur le lien spectateur, où ils étaient auparavant affichés par ordre alphabétique.",
          "Dans les manches précédentes, les matchs de chaque manche suivent aussi l'ordre des terrains.",
          "En mode TV avec plusieurs groupes, « Tous les groupes » affiche désormais un classement distinct pour chaque groupe, dans l'ordre de saisie, au lieu d'un seul tableau mélangé.",
          "En mode TV avec plusieurs groupes, l'en-tête et « À suivre » n'affichent plus un numéro de tour unique. Chaque match en cours et chaque match « À suivre » indique le terrain, le groupe et le tour actuel ou suivant de ce groupe, dans l'ordre des terrains."
        ]
      },
      "it": {
        "title": "Campi e gruppi nell'ordine di inserimento",
        "items": [
          "In \"Partite attuali\" e nella modalità TV, le partite e i blocchi di turno dei gruppi ora appaiono nell'ordine dei campi inseriti (Quadra 1, Quadra 2, Quadra 3 ...).",
          "I gruppi appaiono sempre nell'ordine in cui sono stati inseriti, anche nel link per gli spettatori, dove prima erano mostrati in ordine alfabetico.",
          "Nei turni precedenti, anche le partite di ogni turno seguono l'ordine dei campi.",
          "Nella modalità TV con più gruppi, \"Tutti i gruppi\" mostra ora una classifica separata per ogni gruppo, nell'ordine di inserimento, invece di un'unica tabella mista.",
          "Nella modalità TV con più gruppi, l'intestazione e \"A seguire\" non mostrano più un unico numero di turno. Ogni partita in corso e ogni partita \"A seguire\" mostra il campo, il gruppo e il turno attuale o successivo di quel gruppo, nell'ordine dei campi."
        ]
      },
      "nl": {
        "title": "Banen en groepen in invoervolgorde",
        "items": [
          "Bij \"Huidige wedstrijden\" en in de tv-modus verschijnen wedstrijden en rondeblokken van groepen nu in de volgorde waarin de banen zijn ingevoerd (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Groepen verschijnen altijd in de volgorde waarin ze zijn ingevoerd, ook op de toeschouwerslink, waar ze eerder alfabetisch werden getoond.",
          "In eerdere rondes volgen de wedstrijden van elke ronde ook de baanvolgorde.",
          "In de tv-modus met meerdere groepen toont \"Alle groepen\" nu voor elke groep een aparte stand in invoervolgorde, in plaats van één gemengde tabel.",
          "In de tv-modus met meerdere groepen tonen de kop en \"Hierna\" geen enkel rondenummer meer. Elke lopende wedstrijd en elke wedstrijd onder \"Hierna\" toont de baan, de groep en de huidige of volgende ronde van die groep, in baanvolgorde."
        ]
      },
      "pl": {
        "title": "Korty i grupy w kolejności wprowadzania",
        "items": [
          "W sekcji \"Bieżące mecze\" i w trybie TV mecze oraz bloki rund grup pojawiają się teraz w kolejności wprowadzonych kortów (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Grupy zawsze pojawiają się w kolejności, w jakiej zostały wprowadzone, także w linku dla widzów, gdzie wcześniej były wyświetlane alfabetycznie.",
          "W poprzednich rundach mecze każdej rundy również są ułożone według kolejności kortów.",
          "W trybie TV z kilkoma grupami opcja \"Wszystkie grupy\" pokazuje teraz osobną tabelę dla każdej grupy w kolejności wprowadzania, zamiast jednej wspólnej tabeli.",
          "W trybie TV z kilkoma grupami nagłówek i sekcja \"Następnie\" nie pokazują już jednego numeru rundy. Każdy trwający mecz i każdy mecz w sekcji \"Następnie\" pokazuje kort, grupę oraz bieżącą lub następną rundę tej grupy, w kolejności kortów."
        ]
      },
      "ru": {
        "title": "Корты и группы в порядке ввода",
        "items": [
          "В разделе «Текущие матчи» и в режиме ТВ матчи и блоки раундов групп теперь отображаются в порядке введённых кортов (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Группы всегда отображаются в порядке, в котором они были введены, в том числе по ссылке для зрителей, где раньше они показывались по алфавиту.",
          "В прошлых раундах матчи каждого раунда также идут в порядке кортов.",
          "В режиме ТВ с несколькими группами пункт «Все группы» теперь показывает отдельную таблицу для каждой группы в порядке ввода, а не одну общую таблицу.",
          "В режиме ТВ с несколькими группами заголовок и раздел «Далее» больше не показывают один общий номер раунда. Каждый текущий матч и каждый матч в разделе «Далее» показывает корт, группу и текущий или следующий раунд этой группы, в порядке кортов."
        ]
      },
      "sv": {
        "title": "Banor och grupper i inmatningsordning",
        "items": [
          "Under \"Aktuella matcher\" och i TV-läget visas matcher och gruppernas rondblock nu i den ordning som banorna matades in (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Grupper visas alltid i den ordning de matades in, även på åskådarlänken, där de tidigare visades i alfabetisk ordning.",
          "I tidigare ronder följer matcherna i varje rond också banordningen.",
          "I TV-läget med flera grupper visar \"Alla grupper\" nu en separat tabell för varje grupp i inmatningsordning, i stället för en gemensam blandad tabell.",
          "I TV-läget med flera grupper visar rubriken och \"Härnäst\" inte längre ett enda rondnummer. Varje pågående match och varje match under \"Härnäst\" visar banan, gruppen och den gruppens aktuella eller nästa rond, i banordning."
        ]
      },
      "ht": {
        "title": "Teren ak gwoup nan lòd yo te antre yo",
        "items": [
          "Nan \"Match aktyèl\" ak nan mòd TV, match yo ak blòk wonn gwoup yo parèt kounye a nan lòd teren yo te antre yo (Quadra 1, Quadra 2, Quadra 3 ...).",
          "Gwoup yo toujou parèt nan lòd yo te antre yo, menm sou lyen pou espektatè yo, kote yo te parèt anvan selon lòd alfabetik.",
          "Nan wonn anvan yo, match chak wonn swiv lòd teren yo tou.",
          "Nan mòd TV ak plizyè gwoup, \"Tout gwoup\" montre kounye a yon tablo klasman apa pou chak gwoup, nan lòd yo te antre yo, olye yon sèl tablo melanje.",
          "Nan mòd TV ak plizyè gwoup, tèt paj la ak \"Apre sa\" pa montre yon sèl nimewo wonn ankò. Chak match kap dewoule ak chak match nan \"Apre sa\" montre teren an, gwoup la ak wonn aktyèl oswa pwochen wonn gwoup sa a, nan lòd teren yo."
        ]
      }
    }
  },
  {
    id: "svg-language-flags",
    version: "0.6.0",
    date: "27.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Bandeiras em SVG no menu de idiomas",
        items: [
          "As bandeiras do botão de idioma e da lista de idiomas agora são gráficos SVG nítidos, então aparecem corretamente também no Chrome, Edge e Firefox do Windows, onde antes surgiam apenas as letras DE, BR ou GB.",
          "A lista de idiomas não mostra mais uma barra de rolagem horizontal no Windows.",
        ],
      },
      "de": {
        title: "SVG-Flaggen im Sprachmenü",
        items: [
          "Die Flaggen im Sprachknopf und in der Sprachliste sind jetzt scharfe SVG-Grafiken und erscheinen deshalb auch in Chrome, Edge und Firefox unter Windows korrekt, wo vorher nur die Buchstaben DE, BR oder GB zu sehen waren.",
          "Die Sprachliste zeigt unter Windows keinen horizontalen Scrollbalken mehr.",
        ],
      },
      "en": {
        title: "SVG flags in the language menu",
        items: [
          "The flags on the language button and in the language list are now crisp SVG graphics, so they also show correctly in Chrome, Edge and Firefox on Windows, where previously only the letters DE, BR or GB appeared.",
          "The language list no longer shows a horizontal scrollbar on Windows.",
        ],
      },
      "es": {
        title: "Banderas SVG en el menú de idiomas",
        items: [
          "Las banderas del botón de idioma y de la lista de idiomas ahora son gráficos SVG nítidos, por lo que también se ven correctamente en Chrome, Edge y Firefox en Windows, donde antes solo aparecían las letras DE, BR o GB.",
          "La lista de idiomas ya no muestra una barra de desplazamiento horizontal en Windows.",
        ],
      },
      "fr": {
        title: "Drapeaux SVG dans le menu des langues",
        items: [
          "Les drapeaux du bouton de langue et de la liste des langues sont désormais des graphiques SVG nets ; ils s'affichent donc correctement aussi dans Chrome, Edge et Firefox sous Windows, où seules les lettres DE, BR ou GB apparaissaient auparavant.",
          "La liste des langues n'affiche plus de barre de défilement horizontale sous Windows.",
        ],
      },
      "it": {
        title: "Bandiere SVG nel menu delle lingue",
        items: [
          "Le bandiere sul pulsante della lingua e nell'elenco delle lingue ora sono grafiche SVG nitide, quindi si vedono correttamente anche in Chrome, Edge e Firefox su Windows, dove prima comparivano solo le lettere DE, BR o GB.",
          "L'elenco delle lingue non mostra più una barra di scorrimento orizzontale su Windows.",
        ],
      },
      "nl": {
        title: "SVG-vlaggen in het taalmenu",
        items: [
          "De vlaggen op de taalknop en in de talenlijst zijn nu scherpe SVG-afbeeldingen, zodat ze ook correct verschijnen in Chrome, Edge en Firefox op Windows, waar eerder alleen de letters DE, BR of GB stonden.",
          "De talenlijst toont op Windows geen horizontale schuifbalk meer.",
        ],
      },
      "pl": {
        title: "Flagi SVG w menu języków",
        items: [
          "Flagi na przycisku języka i na liście języków są teraz ostrymi grafikami SVG, więc wyświetlają się poprawnie także w Chrome, Edge i Firefox w systemie Windows, gdzie wcześniej pojawiały się tylko litery DE, BR lub GB.",
          "Lista języków nie pokazuje już poziomego paska przewijania w systemie Windows.",
        ],
      },
      "ru": {
        title: "SVG-флаги в меню языков",
        items: [
          "Флаги на кнопке языка и в списке языков теперь представляют собой чёткие SVG-изображения, поэтому они правильно отображаются и в Chrome, Edge и Firefox в Windows, где раньше были видны только буквы DE, BR или GB.",
          "В списке языков в Windows больше не появляется горизонтальная полоса прокрутки.",
        ],
      },
      "sv": {
        title: "SVG-flaggor i språkmenyn",
        items: [
          "Flaggorna på språkknappen och i språklistan är nu skarpa SVG-bilder, så de visas korrekt även i Chrome, Edge och Firefox på Windows, där tidigare bara bokstäverna DE, BR eller GB syntes.",
          "Språklistan visar inte längre en vågrät rullningslist på Windows.",
        ],
      },
      "ht": {
        title: "Drapo SVG nan meni lang yo",
        items: [
          "Drapo ki sou bouton lang lan ak nan lis lang yo se grafik SVG ki klè kounye a, kidonk yo parèt byen tou nan Chrome, Edge ak Firefox sou Windows, kote se sèlman lèt DE, BR oswa GB ki te parèt anvan.",
          "Lis lang yo pa montre yon ba defile orizontal sou Windows ankò.",
        ],
      },
    },
  },
  {
    id: "variant-explanations",
    version: "0.5.0",
    date: "27.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Explicações detalhadas das variantes de Mexicano e Americano",
        items: [
          "As janelas de informação do Mexicano e do Americano têm uma aba por variante e uma aba de comparação, com o funcionamento do pareamento, um exemplo curto, pontos fortes, pontos fracos e uma nota sobre diferenças de nível.",
          "O painel «Como se joga aqui» mostra as regras detalhadas do formato escolhido, e a janela do Mexicano pode mostrar o rating Elo atual por grupo.",
          "Correção: um torneio Rating-Elo mantém o pareamento por Elo ao gerar a rodada 1, e a tabela de classificação rola dentro do próprio cartão em celulares estreitos.",
        ],
      },
      "de": {
        title: "Ausführliche Erklärungen der Mexicano- und Americano-Varianten",
        items: [
          "Die Info-Dialoge für Mexicano und Americano haben einen Tab pro Variante und einen Vergleichs-Tab mit Ablauf der Paarung, kurzem Beispiel, Stärken, Schwächen und einem Hinweis zu Niveauunterschieden.",
          "Das Live-Panel «So wird hier gespielt» zeigt die ausführlichen Regeln des gewählten Formats, und der Mexicano-Dialog kann die aktuellen Elo-Werte pro Gruppe anzeigen.",
          "Korrektur: Ein Rating-Elo-Turnier behält die Elo-Paarung beim Erzeugen von Runde 1, und die Tabelle scrollt auf schmalen Handys innerhalb ihrer Karte.",
        ],
      },
      "en": {
        title: "Detailed Mexicano and Americano variant explanations",
        items: [
          "The Mexicano and Americano info dialogs have one tab per variant plus a comparison tab, showing how pairing works, a short example, strengths, weaknesses and a note on skill gaps.",
          "The live «How we play here» panel shows the detailed rules of the chosen format, and the Mexicano dialog can show the current Elo ratings per group.",
          "Fix: a Rating-Elo tournament keeps Elo pairing when round 1 is generated, and the standings table scrolls inside its card on narrow phones.",
        ],
      },
      "es": {
        title: "Explicaciones detalladas de las variantes de Mexicano y Americano",
        items: [
          "Las ventanas de información de Mexicano y Americano tienen una pestaña por variante y una pestaña de comparación, con cómo funciona el emparejamiento, un ejemplo breve, ventajas, desventajas y una nota sobre diferencias de nivel.",
          "El panel en vivo «Cómo se juega aquí» muestra las reglas detalladas del formato elegido, y la ventana de Mexicano puede mostrar la puntuación Elo actual por grupo.",
          "Corrección: un torneo Rating-Elo conserva el emparejamiento por Elo al generar la ronda 1, y la tabla de clasificación se desplaza dentro de su tarjeta en móviles estrechos.",
        ],
      },
      "fr": {
        title: "Explications détaillées des variantes Mexicano et Americano",
        items: [
          "Les fenêtres d'information Mexicano et Americano ont un onglet par variante et un onglet de comparaison, avec le fonctionnement des appariements, un court exemple, les points forts, les points faibles et une remarque sur les écarts de niveau.",
          "Le panneau en direct « Comment on joue ici » affiche les règles détaillées du format choisi, et la fenêtre Mexicano peut afficher les classements Elo actuels par groupe.",
          "Correction : un tournoi Rating-Elo conserve l'appariement Elo lors de la génération de la ronde 1, et le classement défile dans sa propre carte sur les petits téléphones.",
        ],
      },
      "it": {
        title: "Spiegazioni dettagliate delle varianti Mexicano e Americano",
        items: [
          "Le finestre informative di Mexicano e Americano hanno una scheda per variante e una scheda di confronto, con il funzionamento degli abbinamenti, un breve esempio, punti di forza, punti deboli e una nota sulle differenze di livello.",
          "Il pannello live «Come si gioca qui» mostra le regole dettagliate del formato scelto, e la finestra Mexicano può mostrare i rating Elo attuali per gruppo.",
          "Correzione: un torneo Rating-Elo mantiene l'abbinamento Elo quando viene generato il turno 1, e la classifica scorre dentro la propria scheda sui telefoni stretti.",
        ],
      },
      "nl": {
        title: "Uitgebreide uitleg van de Mexicano- en Americano-varianten",
        items: [
          "De infovensters van Mexicano en Americano hebben een tabblad per variant en een vergelijkingstabblad, met hoe de koppeling werkt, een kort voorbeeld, sterke en zwakke punten en een opmerking over niveauverschillen.",
          "Het livepaneel «Zo wordt hier gespeeld» toont de uitgebreide regels van het gekozen format, en het Mexicano-venster kan de huidige Elo-ratings per groep tonen.",
          "Correctie: een Rating-Elo-toernooi behoudt de Elo-koppeling bij het maken van ronde 1, en de stand schuift op smalle telefoons binnen de eigen kaart.",
        ],
      },
      "pl": {
        title: "Szczegółowe wyjaśnienia wariantów Mexicano i Americano",
        items: [
          "Okna informacyjne Mexicano i Americano mają kartę dla każdego wariantu oraz kartę porównania, z opisem doboru par, krótkim przykładem, zaletami, wadami i uwagą o różnicach poziomu.",
          "Panel na żywo «Jak się tu gra» pokazuje szczegółowe zasady wybranego formatu, a okno Mexicano może pokazać aktualne rankingi Elo w każdej grupie.",
          "Poprawka: turniej Rating-Elo zachowuje dobór par według Elo przy generowaniu rundy 1, a tabela klasyfikacji przewija się wewnątrz swojej karty na wąskich telefonach.",
        ],
      },
      "ru": {
        title: "Подробные объяснения вариантов Mexicano и Americano",
        items: [
          "В окнах информации Mexicano и Americano есть вкладка для каждого варианта и вкладка сравнения: как составляются пары, короткий пример, сильные и слабые стороны и примечание о разнице в уровне.",
          "Панель «Как здесь играют» во время турнира показывает подробные правила выбранного формата, а окно Mexicano может показать текущие рейтинги Elo по группам.",
          "Исправление: турнир Rating-Elo сохраняет составление пар по Elo при создании раунда 1, а таблица результатов на узких телефонах прокручивается внутри своей карточки.",
        ],
      },
      "sv": {
        title: "Utförliga förklaringar av Mexicano- och Americano-varianterna",
        items: [
          "Informationsrutorna för Mexicano och Americano har en flik per variant och en jämförelseflik, med hur parningen fungerar, ett kort exempel, styrkor, svagheter och en notering om nivåskillnader.",
          "Livepanelen «Så spelar vi här» visar de utförliga reglerna för det valda formatet, och Mexicano-rutan kan visa aktuella Elo-ratingar per grupp.",
          "Rättning: en Rating-Elo-turnering behåller Elo-parningen när rond 1 skapas, och tabellen rullar inom sitt eget kort på smala mobiler.",
        ],
      },
      "ht": {
        title: "Eksplikasyon detaye sou varyant Mexicano ak Americano",
        items: [
          "Fenèt enfòmasyon Mexicano ak Americano yo gen yon onglè pou chak varyant ak yon onglè konparezon, ki montre kijan yo fè pè yo, yon ti egzanp, pwen fò, pwen fèb ak yon nòt sou diferans nivo.",
          "Panno an dirèk «Kijan yo jwe isit la» montre règ detaye fòma yo chwazi a, epi fenèt Mexicano a ka montre klasman Elo aktyèl pou chak gwoup.",
          "Koreksyon: yon tounwa Rating-Elo kenbe fason fè pè selon Elo lè wonn 1 kreye, epi tablo klasman an deplase anndan pwòp kat li sou telefòn ki etwat.",
        ],
      },
    },
  },
  {
    id: "late-arrivals",
    version: "0.5.0",
    date: "27.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Desativar temporariamente jogadores atrasados",
        items: [
          "O organizador pode desativar temporariamente jogadores ou duplas fixas que ainda não chegaram e reativá-los quando chegarem. Só as partidas ainda não jogadas são recalculadas.",
          "O Americano inteligente antecipa partidas prontas enquanto alguém está ausente e prioriza as partidas adiadas quando a pessoa volta.",
          "Antes de reativar, o Mexicano mostra uma previsão de recuperação ao vivo: rodadas e horários aproximados até o jogador atrasado recuperar.",
        ],
      },
      "de": {
        title: "Verspätete Spieler vorübergehend deaktivieren",
        items: [
          "Der Organisator kann Spieler oder feste Teams, die noch nicht da sind, vorübergehend deaktivieren und bei Ankunft wieder aktivieren. Nur die noch nicht gespielten Partien werden neu berechnet.",
          "Smart Americano zieht bereite Partien vor, solange jemand fehlt, und bevorzugt zurückgestellte Partien nach der Rückkehr.",
          "Vor dem Reaktivieren zeigt Mexicano eine Live-Aufholprognose: Runden und ungefähre Uhrzeiten, bis der verspätete Spieler aufgeholt hat.",
        ],
      },
      "en": {
        title: "Temporarily disable late arrivals",
        items: [
          "Organizers can temporarily disable players or fixed teams that have not arrived yet and re-enable them when they arrive. Only the remaining unplayed matches are recalculated.",
          "Smart Americano brings ready matches forward while someone is absent and prioritizes deferred matches after they return.",
          "Before re-enabling, Mexicano shows a live catch-up estimate: rounds and approximate clock times until the late player has caught up.",
        ],
      },
      "es": {
        title: "Desactivar temporalmente a los jugadores que llegan tarde",
        items: [
          "El organizador puede desactivar temporalmente a jugadores o parejas fijas que aún no han llegado y reactivarlos cuando lleguen. Solo se recalculan los partidos que faltan por jugar.",
          "El Americano inteligente adelanta partidos listos mientras alguien está ausente y da prioridad a los partidos aplazados cuando la persona vuelve.",
          "Antes de reactivar, Mexicano muestra una estimación de recuperación en vivo: rondas y horas aproximadas hasta que el jugador rezagado se ponga al día.",
        ],
      },
      "fr": {
        title: "Désactiver temporairement les retardataires",
        items: [
          "L'organisateur peut désactiver temporairement les joueurs ou équipes fixes qui ne sont pas encore arrivés et les réactiver à leur arrivée. Seuls les matchs restant à jouer sont recalculés.",
          "L'Americano intelligent avance les matchs prêts pendant une absence et donne la priorité aux matchs reportés au retour du joueur.",
          "Avant la réactivation, le Mexicano affiche une estimation de rattrapage en direct : rondes et heures approximatives jusqu'à ce que le retardataire ait rattrapé son retard.",
        ],
      },
      "it": {
        title: "Disattivare temporaneamente i ritardatari",
        items: [
          "L'organizzatore può disattivare temporaneamente giocatori o coppie fisse non ancora arrivati e riattivarli al loro arrivo. Vengono ricalcolate solo le partite ancora da giocare.",
          "L'Americano intelligente anticipa le partite pronte mentre qualcuno è assente e dà priorità alle partite rinviate al suo ritorno.",
          "Prima della riattivazione, il Mexicano mostra una stima di recupero live: turni e orari approssimativi finché il giocatore in ritardo non ha recuperato.",
        ],
      },
      "nl": {
        title: "Laatkomers tijdelijk uitschakelen",
        items: [
          "De organisator kan spelers of vaste teams die er nog niet zijn tijdelijk uitschakelen en bij aankomst weer inschakelen. Alleen de nog niet gespeelde wedstrijden worden herberekend.",
          "Slimme Americano haalt speelklare wedstrijden naar voren zolang iemand ontbreekt en geeft uitgestelde wedstrijden voorrang na terugkeer.",
          "Voor het weer inschakelen toont Mexicano een live inhaalschatting: rondes en geschatte tijden tot de laatkomer is bijgebeend.",
        ],
      },
      "pl": {
        title: "Tymczasowe wyłączanie spóźnionych graczy",
        items: [
          "Organizator może tymczasowo wyłączyć graczy lub stałe pary, którzy jeszcze nie dotarli, i włączyć ich ponownie po przybyciu. Przeliczane są tylko pozostałe nierozegrane mecze.",
          "Inteligentny Americano przesuwa do przodu gotowe mecze, gdy kogoś brakuje, a po powrocie gracza daje pierwszeństwo meczom odłożonym.",
          "Przed ponownym włączeniem Mexicano pokazuje na żywo prognozę nadrobienia: liczbę rund i przybliżone godziny, aż spóźniony gracz nadrobi zaległości.",
        ],
      },
      "ru": {
        title: "Временное отключение опоздавших игроков",
        items: [
          "Организатор может временно отключить игроков или постоянные пары, которые ещё не пришли, и снова включить их по прибытии. Пересчитываются только оставшиеся несыгранные матчи.",
          "Умный Americano переносит вперёд готовые матчи, пока кого-то нет, а после возвращения отдаёт приоритет отложенным матчам.",
          "Перед повторным включением Mexicano показывает прогноз наверстывания в реальном времени: число раундов и примерное время, пока опоздавший игрок не догонит остальных.",
        ],
      },
      "sv": {
        title: "Inaktivera senkomna spelare tillfälligt",
        items: [
          "Organisatören kan tillfälligt inaktivera spelare eller fasta lag som ännu inte har kommit och aktivera dem igen när de kommer. Endast återstående ospelade matcher räknas om.",
          "Smart Americano flyttar fram spelbara matcher medan någon saknas och prioriterar uppskjutna matcher när personen är tillbaka.",
          "Innan återaktivering visar Mexicano en liveprognos för upphämtning: antal ronder och ungefärliga klockslag tills den senkomna spelaren har kommit i kapp.",
        ],
      },
      "ht": {
        title: "Dezaktive tanporèman jwè ki an reta",
        items: [
          "Òganizatè a ka dezaktive tanporèman jwè oswa ekip fiks ki poko rive epi aktive yo ankò lè yo rive. Se sèlman match ki poko jwe yo ki rekalkile.",
          "Americano entelijan an avanse match ki pare pandan yon moun pa la, epi li bay match ki te ranvwaye yo priyorite lè moun nan tounen.",
          "Anvan yo aktive l ankò, Mexicano montre yon estimasyon ratrapaj an dirèk: kantite wonn ak lè apwoksimatif jiskaske jwè ki an reta a ratrape.",
        ],
      },
    },
  },
  {
    id: "injury-substitution",
    version: "0.5.0",
    date: "27.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Substituir jogador lesionado durante o torneio",
        items: [
          "O organizador pode substituir um jogador lesionado ou que desistiu. O substituto assume todas as partidas ainda não jogadas; partidas com resultado ou anuladas mantêm os jogadores e placares originais.",
          "O substituto pode ser um jogador novo que chega, um jogador inativo ou um jogador ativo de outra dupla ou grupo.",
          "No Americano por equipes, o substituto mantém a vaga da dupla fixa e os pontos já conquistados.",
        ],
      },
      "de": {
        title: "Verletzte Spieler während des Turniers ersetzen",
        items: [
          "Der Organisator kann einen verletzten oder ausgeschiedenen Spieler ersetzen. Der Ersatz übernimmt alle noch nicht gespielten Partien; gespielte oder annullierte Partien behalten ihre ursprünglichen Spieler und Resultate.",
          "Als Ersatz kommen ein neu dazugekommener Spieler, ein inaktiver Spieler oder ein aktiver Spieler aus einem anderen Team oder einer anderen Gruppe in Frage.",
          "Im Team-Americano behält der Ersatz den Platz des festen Teams und dessen bisherige Punkte.",
        ],
      },
      "en": {
        title: "Substitute an injured player during the tournament",
        items: [
          "Organizers can replace an injured or withdrawn player. The substitute takes over all unplayed matches; scored or voided matches keep their original players and scores.",
          "The replacement can be a new walk-in player, an inactive player, or an active player from another team or group.",
          "In Team Americano the substitute keeps the fixed team slot and its earlier points.",
        ],
      },
      "es": {
        title: "Sustituir a un jugador lesionado durante el torneo",
        items: [
          "El organizador puede sustituir a un jugador lesionado o retirado. El sustituto asume todos los partidos aún no jugados; los partidos con resultado o anulados conservan sus jugadores y marcadores originales.",
          "El sustituto puede ser un jugador nuevo que llega, un jugador inactivo o un jugador activo de otra pareja o grupo.",
          "En el Americano por equipos, el sustituto conserva el puesto de la pareja fija y sus puntos anteriores.",
        ],
      },
      "fr": {
        title: "Remplacer un joueur blessé pendant le tournoi",
        items: [
          "L'organisateur peut remplacer un joueur blessé ou qui abandonne. Le remplaçant reprend tous les matchs restant à jouer ; les matchs joués ou annulés conservent leurs joueurs et scores d'origine.",
          "Le remplaçant peut être un nouveau joueur arrivé sur place, un joueur inactif ou un joueur actif d'une autre équipe ou d'un autre groupe.",
          "En Americano par équipes, le remplaçant conserve la place de l'équipe fixe et ses points déjà acquis.",
        ],
      },
      "it": {
        title: "Sostituire un giocatore infortunato durante il torneo",
        items: [
          "L'organizzatore può sostituire un giocatore infortunato o ritirato. Il sostituto prende tutte le partite ancora da giocare; le partite giocate o annullate mantengono i giocatori e i risultati originali.",
          "Il sostituto può essere un nuovo giocatore arrivato sul posto, un giocatore inattivo o un giocatore attivo di un'altra coppia o di un altro gruppo.",
          "Nell'Americano a squadre il sostituto mantiene il posto della coppia fissa e i punti già ottenuti.",
        ],
      },
      "nl": {
        title: "Geblesseerde speler tijdens het toernooi vervangen",
        items: [
          "De organisator kan een geblesseerde of teruggetrokken speler vervangen. De vervanger neemt alle nog niet gespeelde wedstrijden over; gespeelde of ongeldig verklaarde wedstrijden houden hun oorspronkelijke spelers en scores.",
          "De vervanger kan een nieuwe speler zijn die langskomt, een inactieve speler of een actieve speler uit een ander team of een andere groep.",
          "In team-Americano houdt de vervanger de plek van het vaste team en de eerder behaalde punten.",
        ],
      },
      "pl": {
        title: "Zmiana kontuzjowanego gracza w trakcie turnieju",
        items: [
          "Organizator może zastąpić gracza kontuzjowanego lub wycofanego. Zmiennik przejmuje wszystkie nierozegrane mecze; mecze rozegrane lub unieważnione zachowują pierwotnych graczy i wyniki.",
          "Zmiennikiem może być nowy gracz, który przyszedł na miejsce, gracz nieaktywny albo aktywny gracz z innej pary lub grupy.",
          "W Americano drużynowym zmiennik zachowuje miejsce stałej pary i jej dotychczasowe punkty.",
        ],
      },
      "ru": {
        title: "Замена травмированного игрока во время турнира",
        items: [
          "Организатор может заменить травмированного или выбывшего игрока. Заменяющий играет все оставшиеся несыгранные матчи; сыгранные или аннулированные матчи сохраняют исходных игроков и счёт.",
          "Заменой может стать новый игрок, пришедший на месте, неактивный игрок или активный игрок из другой пары или группы.",
          "В командном Americano заменяющий сохраняет место постоянной пары и её ранее набранные очки.",
        ],
      },
      "sv": {
        title: "Byt ut en skadad spelare under turneringen",
        items: [
          "Organisatören kan ersätta en skadad eller avhoppad spelare. Ersättaren tar över alla ospelade matcher; spelade eller ogiltigförklarade matcher behåller sina ursprungliga spelare och resultat.",
          "Ersättaren kan vara en ny spelare som dyker upp, en inaktiv spelare eller en aktiv spelare från ett annat lag eller en annan grupp.",
          "I lag-Americano behåller ersättaren det fasta lagets plats och dess tidigare poäng.",
        ],
      },
      "ht": {
        title: "Ranplase yon jwè ki blese pandan tounwa a",
        items: [
          "Òganizatè a ka ranplase yon jwè ki blese oswa ki retire. Ranplasan an pran tout match ki poko jwe; match ki gen rezilta oswa ki anile kenbe jwè ak eskò orijinal yo.",
          "Ranplasan an ka yon nouvo jwè ki rive, yon jwè ki pa aktif, oswa yon jwè aktif ki soti nan yon lòt ekip oswa gwoup.",
          "Nan Americano an ekip, ranplasan an kenbe plas ekip fiks la ak pwen li te deja genyen yo.",
        ],
      },
    },
  },
  {
    id: "void-and-group-moves",
    version: "0.5.0",
    date: "27.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Anular partidas e mudar jogadores de grupo durante o torneio",
        items: [
          "O organizador pode anular uma partida e restaurá-la depois. Uma partida anulada mantém o placar, mas deixa de contar para a classificação.",
          "Jogadores ou duplas fixas podem mudar de grupo com o torneio em andamento; o calendário e a classificação são recalculados.",
          "A mudança é recusada se deixar um grupo com menos de 4 jogadores ativos.",
        ],
      },
      "de": {
        title: "Partien annullieren und Gruppen während des Turniers wechseln",
        items: [
          "Der Organisator kann eine Partie annullieren und später wiederherstellen. Eine annullierte Partie behält ihr Resultat, zählt aber nicht mehr für die Tabelle.",
          "Spieler oder feste Teams können bei laufendem Turnier in eine andere Gruppe wechseln; Spielplan und Tabelle werden neu berechnet.",
          "Ein Wechsel wird abgelehnt, wenn eine Gruppe dadurch weniger als 4 aktive Spieler hätte.",
        ],
      },
      "en": {
        title: "Void matches and move groups during the tournament",
        items: [
          "Organizers can void a match and restore it later. A voided match keeps its score but no longer counts for the standings.",
          "Players or fixed teams can move to another group while the tournament is running; the schedule and standings are recalculated.",
          "A move is rejected if it would leave a group with fewer than 4 active players.",
        ],
      },
      "es": {
        title: "Anular partidos y cambiar de grupo durante el torneo",
        items: [
          "El organizador puede anular un partido y restaurarlo después. Un partido anulado conserva su marcador, pero deja de contar para la clasificación.",
          "Los jugadores o parejas fijas pueden cambiar de grupo con el torneo en marcha; el calendario y la clasificación se recalculan.",
          "El cambio se rechaza si dejaría un grupo con menos de 4 jugadores activos.",
        ],
      },
      "fr": {
        title: "Annuler des matchs et changer de groupe pendant le tournoi",
        items: [
          "L'organisateur peut annuler un match et le rétablir plus tard. Un match annulé conserve son score, mais ne compte plus pour le classement.",
          "Des joueurs ou équipes fixes peuvent changer de groupe pendant le tournoi ; le programme et le classement sont recalculés.",
          "Un changement est refusé s'il laisserait un groupe avec moins de 4 joueurs actifs.",
        ],
      },
      "it": {
        title: "Annullare partite e cambiare gruppo durante il torneo",
        items: [
          "L'organizzatore può annullare una partita e ripristinarla in seguito. Una partita annullata mantiene il risultato, ma non conta più per la classifica.",
          "Giocatori o coppie fisse possono passare a un altro gruppo a torneo in corso; calendario e classifica vengono ricalcolati.",
          "Il cambio viene rifiutato se lascerebbe un gruppo con meno di 4 giocatori attivi.",
        ],
      },
      "nl": {
        title: "Wedstrijden ongeldig verklaren en van groep wisselen tijdens het toernooi",
        items: [
          "De organisator kan een wedstrijd ongeldig verklaren en later herstellen. Een ongeldige wedstrijd houdt zijn score, maar telt niet meer mee voor de stand.",
          "Spelers of vaste teams kunnen tijdens het toernooi naar een andere groep; het schema en de stand worden herberekend.",
          "Een wissel wordt geweigerd als een groep daardoor minder dan 4 actieve spelers zou hebben.",
        ],
      },
      "pl": {
        title: "Unieważnianie meczów i zmiana grupy w trakcie turnieju",
        items: [
          "Organizator może unieważnić mecz i później go przywrócić. Unieważniony mecz zachowuje wynik, ale nie liczy się już do klasyfikacji.",
          "Gracze lub stałe pary mogą przejść do innej grupy w trakcie turnieju; harmonogram i klasyfikacja są przeliczane.",
          "Zmiana zostaje odrzucona, jeśli w grupie zostałoby mniej niż 4 aktywnych graczy.",
        ],
      },
      "ru": {
        title: "Аннулирование матчей и смена группы во время турнира",
        items: [
          "Организатор может аннулировать матч и позже восстановить его. Аннулированный матч сохраняет счёт, но больше не учитывается в таблице.",
          "Игроки или постоянные пары могут перейти в другую группу во время турнира; расписание и таблица пересчитываются.",
          "Переход отклоняется, если после него в группе осталось бы меньше 4 активных игроков.",
        ],
      },
      "sv": {
        title: "Ogiltigförklara matcher och byta grupp under turneringen",
        items: [
          "Organisatören kan ogiltigförklara en match och återställa den senare. En ogiltigförklarad match behåller sitt resultat men räknas inte längre i tabellen.",
          "Spelare eller fasta lag kan byta till en annan grupp medan turneringen pågår; schema och tabell räknas om.",
          "Ett byte nekas om en grupp då skulle få färre än 4 aktiva spelare.",
        ],
      },
      "ht": {
        title: "Anile match ak chanje gwoup pandan tounwa a",
        items: [
          "Òganizatè a ka anile yon match epi retabli li pita. Yon match ki anile kenbe eskò li, men li pa konte ankò nan klasman an.",
          "Jwè oswa ekip fiks ka chanje pou yon lòt gwoup pandan tounwa a ap dewoule; pwogram nan ak klasman an rekalkile.",
          "Chanjman an refize si li ta kite yon gwoup ak mwens pase 4 jwè aktif.",
        ],
      },
    },
  },
  {
    id: "per-group-finals",
    version: "0.4.0",
    date: "27.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Finais de Americano por grupo e horários estimados",
        items: [
          "Cada grupo pode disputar opcionalmente suas próprias finais de Americano, inclusive com oitavas de final (rodada de 32). As finais ficam desativadas por padrão.",
          "Os calendários do Americano mostram horários aproximados e dinâmicos de início das próximas partidas.",
        ],
      },
      "de": {
        title: "Americano-Finals pro Gruppe und geschätzte Startzeiten",
        items: [
          "Jede Gruppe kann optional eigene Americano-Finals spielen, auch mit Sechzehntelfinal (Runde der 32). Die Finals sind standardmässig aus.",
          "Americano-Spielpläne zeigen dynamische, ungefähre Startzeiten der nächsten Partien.",
        ],
      },
      "en": {
        title: "Americano finals per group and estimated start times",
        items: [
          "Each group can optionally play its own Americano finals, including a Round of 32. Finals stay off by default.",
          "Americano schedules show dynamic approximate start times for upcoming matches.",
        ],
      },
      "es": {
        title: "Finales de Americano por grupo y horas de inicio estimadas",
        items: [
          "Cada grupo puede jugar opcionalmente sus propias finales de Americano, incluso con dieciseisavos de final (ronda de 32). Las finales están desactivadas por defecto.",
          "Los calendarios de Americano muestran horas aproximadas y dinámicas de inicio de los próximos partidos.",
        ],
      },
      "fr": {
        title: "Finales Americano par groupe et heures de début estimées",
        items: [
          "Chaque groupe peut, en option, jouer ses propres finales Americano, y compris un seizième de finale (tour de 32). Les finales sont désactivées par défaut.",
          "Les programmes Americano affichent des heures de début approximatives et dynamiques pour les prochains matchs.",
        ],
      },
      "it": {
        title: "Finali Americano per gruppo e orari di inizio stimati",
        items: [
          "Ogni gruppo può, facoltativamente, giocare le proprie finali Americano, anche con i sedicesimi di finale (turno dei 32). Le finali sono disattivate per impostazione predefinita.",
          "I calendari Americano mostrano orari di inizio approssimativi e dinamici per le prossime partite.",
        ],
      },
      "nl": {
        title: "Americano-finales per groep en geschatte starttijden",
        items: [
          "Elke groep kan optioneel eigen Americano-finales spelen, ook met een zestiende finale (ronde van 32). Finales staan standaard uit.",
          "Americano-schema’s tonen dynamische, geschatte starttijden van komende wedstrijden.",
        ],
      },
      "pl": {
        title: "Finały Americano w każdej grupie i szacowane godziny rozpoczęcia",
        items: [
          "Każda grupa może opcjonalnie rozegrać własne finały Americano, także z 1/16 finału (runda 32). Finały są domyślnie wyłączone.",
          "Harmonogramy Americano pokazują dynamiczne, przybliżone godziny rozpoczęcia nadchodzących meczów.",
        ],
      },
      "ru": {
        title: "Финалы Americano в каждой группе и расчётное время начала",
        items: [
          "Каждая группа может по желанию провести собственные финалы Americano, в том числе с 1/16 финала (раунд 32). По умолчанию финалы выключены.",
          "В расписании Americano показывается динамическое примерное время начала предстоящих матчей.",
        ],
      },
      "sv": {
        title: "Americano-finaler per grupp och beräknade starttider",
        items: [
          "Varje grupp kan välja att spela egna Americano-finaler, även med sextondelsfinal (omgång med 32). Finalerna är avstängda som standard.",
          "Americano-scheman visar dynamiska, ungefärliga starttider för kommande matcher.",
        ],
      },
      "ht": {
        title: "Final Americano pou chak gwoup ak lè kòmansman estime",
        items: [
          "Chak gwoup ka chwazi jwe pwòp final Americano li, menm ak setyèm de final (wonn 32). Final yo dezaktive pa defo.",
          "Pwogram Americano yo montre lè kòmansman apwoksimatif ak dinamik pou pwochen match yo.",
        ],
      },
    },
  },
  {
    id: "americano-schedule-filter",
    version: "0.4.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Filtro do calendário por jogador e TV mais legível",
        items: [
          "No Americano, cada jogador pode filtrar o calendário para ver só as próprias próximas partidas.",
          "A tela da TV ficou mais legível e ganhou destaque para as fases finais.",
        ],
      },
      "de": {
        title: "Spielplanfilter pro Spieler und besser lesbares TV",
        items: [
          "Im Americano kann jeder Spieler den Spielplan filtern und nur die eigenen nächsten Partien sehen.",
          "Die TV-Ansicht ist besser lesbar und hebt die Finalphasen hervor.",
        ],
      },
      "en": {
        title: "Player schedule filter and easier-to-read TV",
        items: [
          "In Americano, each player can filter the schedule to see only their own upcoming matches.",
          "The TV screen is easier to read and highlights the final stages.",
        ],
      },
      "es": {
        title: "Filtro del calendario por jugador y TV más legible",
        items: [
          "En Americano, cada jugador puede filtrar el calendario para ver solo sus propios próximos partidos.",
          "La pantalla de TV es más legible y destaca las fases finales.",
        ],
      },
      "fr": {
        title: "Filtre du programme par joueur et TV plus lisible",
        items: [
          "En Americano, chaque joueur peut filtrer le programme pour ne voir que ses propres prochains matchs.",
          "L'écran TV est plus lisible et met en avant les phases finales.",
        ],
      },
      "it": {
        title: "Filtro del calendario per giocatore e TV più leggibile",
        items: [
          "Nell'Americano ogni giocatore può filtrare il calendario per vedere solo le proprie prossime partite.",
          "Lo schermo TV è più leggibile e mette in evidenza le fasi finali.",
        ],
      },
      "nl": {
        title: "Schemafilter per speler en beter leesbare tv",
        items: [
          "In Americano kan elke speler het schema filteren om alleen de eigen komende wedstrijden te zien.",
          "Het tv-scherm is beter leesbaar en licht de finalefasen uit.",
        ],
      },
      "pl": {
        title: "Filtr harmonogramu dla gracza i czytelniejszy ekran TV",
        items: [
          "W Americano każdy gracz może przefiltrować harmonogram, aby zobaczyć tylko własne nadchodzące mecze.",
          "Ekran TV jest czytelniejszy i wyróżnia fazy finałowe.",
        ],
      },
      "ru": {
        title: "Фильтр расписания по игроку и более читаемый ТВ-экран",
        items: [
          "В Americano каждый игрок может отфильтровать расписание и видеть только свои предстоящие матчи.",
          "ТВ-экран стал читабельнее и выделяет финальные стадии.",
        ],
      },
      "sv": {
        title: "Schemafilter per spelare och mer lättläst tv",
        items: [
          "I Americano kan varje spelare filtrera schemat för att bara se sina egna kommande matcher.",
          "Tv-skärmen är mer lättläst och lyfter fram finalfaserna.",
        ],
      },
      "ht": {
        title: "Filtè pwogram pa jwè ak TV ki pi fasil pou li",
        items: [
          "Nan Americano, chak jwè ka filtre pwogram nan pou wè sèlman pwòp pwochen match li yo.",
          "Ekran TV a pi fasil pou li epi li mete faz final yo an vedèt.",
        ],
      },
    },
  },
  {
    id: "ui-declutter",
    version: "0.4.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Interface mais limpa e lançamento de placar mais simples",
        items: [
          "A interface com sessão iniciada ficou menos carregada.",
          "Lançar um placar ficou mais simples, sem os botões de mais e menos.",
        ],
      },
      "de": {
        title: "Aufgeräumte Oberfläche und einfachere Resultateingabe",
        items: [
          "Die Oberfläche nach dem Anmelden ist weniger überladen.",
          "Ein Resultat lässt sich einfacher eingeben, ohne die Plus- und Minus-Tasten.",
        ],
      },
      "en": {
        title: "Cleaner interface and simpler score entry",
        items: [
          "The signed-in interface is less crowded.",
          "Entering a score is simpler, without the plus and minus buttons.",
        ],
      },
      "es": {
        title: "Interfaz más despejada y registro de resultados más sencillo",
        items: [
          "La interfaz con la sesión iniciada está menos cargada.",
          "Registrar un resultado es más sencillo, sin los botones de más y menos.",
        ],
      },
      "fr": {
        title: "Interface plus épurée et saisie des scores simplifiée",
        items: [
          "L'interface une fois connecté est moins chargée.",
          "La saisie d'un score est plus simple, sans les boutons plus et moins.",
        ],
      },
      "it": {
        title: "Interfaccia più ordinata e inserimento dei risultati più semplice",
        items: [
          "L'interfaccia dopo l'accesso è meno sovraccarica.",
          "Inserire un risultato è più semplice, senza i pulsanti più e meno.",
        ],
      },
      "nl": {
        title: "Overzichtelijkere interface en eenvoudigere score-invoer",
        items: [
          "De interface na het aanmelden is minder druk.",
          "Een score invoeren is eenvoudiger, zonder de plus- en minknoppen.",
        ],
      },
      "pl": {
        title: "Przejrzystszy interfejs i prostsze wpisywanie wyników",
        items: [
          "Interfejs po zalogowaniu jest mniej przeładowany.",
          "Wpisywanie wyniku jest prostsze, bez przycisków plus i minus.",
        ],
      },
      "ru": {
        title: "Более чистый интерфейс и упрощённый ввод счёта",
        items: [
          "Интерфейс после входа стал менее перегруженным.",
          "Вводить счёт стало проще, без кнопок «плюс» и «минус».",
        ],
      },
      "sv": {
        title: "Renare gränssnitt och enklare resultatinmatning",
        items: [
          "Gränssnittet efter inloggning är mindre överlastat.",
          "Det är enklare att mata in ett resultat, utan plus- och minusknapparna.",
        ],
      },
      "ht": {
        title: "Entèfas ki pi pwòp ak antre eskò ki pi senp",
        items: [
          "Entèfas la lè ou konekte mwens chaje.",
          "Antre yon eskò pi senp, san bouton plis ak mwens yo.",
        ],
      },
    },
  },
  {
    id: "eleven-languages",
    version: "0.4.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "App em 11 idiomas",
        items: [
          "A interface está disponível em 11 idiomas, com 18 bandeiras de clubes no menu de idiomas.",
          "Se o idioma do navegador não for suportado, o app inicia em inglês.",
        ],
      },
      "de": {
        title: "App in 11 Sprachen",
        items: [
          "Die Oberfläche ist in 11 Sprachen verfügbar, mit 18 Club-Flaggen im Sprachmenü.",
          "Wird die Browsersprache nicht unterstützt, startet die App auf Englisch.",
        ],
      },
      "en": {
        title: "App in 11 languages",
        items: [
          "The interface is available in 11 languages, with 18 club flags in the language menu.",
          "If the browser language is not supported, the app starts in English.",
        ],
      },
      "es": {
        title: "App en 11 idiomas",
        items: [
          "La interfaz está disponible en 11 idiomas, con 18 banderas de clubes en el menú de idiomas.",
          "Si el idioma del navegador no es compatible, la app se inicia en inglés.",
        ],
      },
      "fr": {
        title: "Application en 11 langues",
        items: [
          "L'interface est disponible en 11 langues, avec 18 drapeaux de clubs dans le menu des langues.",
          "Si la langue du navigateur n'est pas prise en charge, l'application démarre en anglais.",
        ],
      },
      "it": {
        title: "App in 11 lingue",
        items: [
          "L'interfaccia è disponibile in 11 lingue, con 18 bandiere dei club nel menu delle lingue.",
          "Se la lingua del browser non è supportata, l'app si avvia in inglese.",
        ],
      },
      "nl": {
        title: "App in 11 talen",
        items: [
          "De interface is beschikbaar in 11 talen, met 18 clubvlaggen in het taalmenu.",
          "Als de browsertaal niet wordt ondersteund, start de app in het Engels.",
        ],
      },
      "pl": {
        title: "Aplikacja w 11 językach",
        items: [
          "Interfejs jest dostępny w 11 językach, z 18 flagami klubowymi w menu języków.",
          "Jeśli język przeglądarki nie jest obsługiwany, aplikacja uruchamia się po angielsku.",
        ],
      },
      "ru": {
        title: "Приложение на 11 языках",
        items: [
          "Интерфейс доступен на 11 языках, в меню языков — 18 флагов клубов.",
          "Если язык браузера не поддерживается, приложение запускается на английском.",
        ],
      },
      "sv": {
        title: "Appen på 11 språk",
        items: [
          "Gränssnittet finns på 11 språk, med 18 klubbflaggor i språkmenyn.",
          "Om webbläsarens språk inte stöds startar appen på engelska.",
        ],
      },
      "ht": {
        title: "App la an 11 lang",
        items: [
          "Entèfas la disponib an 11 lang, ak 18 drapo klib nan meni lang yo.",
          "Si lang navigatè a pa sipòte, app la kòmanse an angle.",
        ],
      },
    },
  },
  {
    id: "edit-past-scores",
    version: "0.4.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Corrigir placares de rodadas anteriores",
        items: [
          "O organizador pode corrigir o placar de uma rodada anterior.",
          "É possível escolher se a rodada seguinte deve ser recalculada.",
        ],
      },
      "de": {
        title: "Resultate früherer Runden korrigieren",
        items: [
          "Der Organisator kann das Resultat einer früheren Runde korrigieren.",
          "Dabei lässt sich wählen, ob die folgende Runde neu berechnet wird.",
        ],
      },
      "en": {
        title: "Edit scores of past rounds",
        items: [
          "Organizers can correct the score of an earlier round.",
          "They can choose whether the following round is recalculated.",
        ],
      },
      "es": {
        title: "Corregir resultados de rondas anteriores",
        items: [
          "El organizador puede corregir el resultado de una ronda anterior.",
          "Se puede elegir si la ronda siguiente se recalcula.",
        ],
      },
      "fr": {
        title: "Corriger les scores des rondes précédentes",
        items: [
          "L'organisateur peut corriger le score d'une ronde précédente.",
          "Il peut choisir si la ronde suivante est recalculée.",
        ],
      },
      "it": {
        title: "Correggere i risultati dei turni precedenti",
        items: [
          "L'organizzatore può correggere il risultato di un turno precedente.",
          "Si può scegliere se ricalcolare il turno successivo.",
        ],
      },
      "nl": {
        title: "Scores van eerdere rondes aanpassen",
        items: [
          "De organisator kan de score van een eerdere ronde corrigeren.",
          "Daarbij kan worden gekozen of de volgende ronde opnieuw wordt berekend.",
        ],
      },
      "pl": {
        title: "Poprawianie wyników wcześniejszych rund",
        items: [
          "Organizator może poprawić wynik wcześniejszej rundy.",
          "Można wybrać, czy następna runda ma zostać przeliczona.",
        ],
      },
      "ru": {
        title: "Исправление счёта прошлых раундов",
        items: [
          "Организатор может исправить счёт предыдущего раунда.",
          "При этом можно выбрать, пересчитывать ли следующий раунд.",
        ],
      },
      "sv": {
        title: "Ändra resultat från tidigare ronder",
        items: [
          "Organisatören kan rätta resultatet från en tidigare rond.",
          "Det går att välja om nästa rond ska räknas om.",
        ],
      },
      "ht": {
        title: "Korije eskò wonn anvan yo",
        items: [
          "Òganizatè a ka korije eskò yon wonn anvan.",
          "Li ka chwazi si pwochen wonn nan dwe rekalkile.",
        ],
      },
    },
  },
  {
    id: "form-spacing-live-publish",
    version: "0.4.0",
    date: "26.12.2026",
    kind: "tech",
    text: {
      "pt-BR": {
        title: "Espaçamento mais claro nos formulários e publicação para a sincronização ao vivo",
        items: [
          "Login, redefinição de senha e gestão de usuários têm um espaço claro entre campos e botões, e os campos de convite ficam empilhados em celulares estreitos. Depois de criar um torneio, o estado atual é enviado para a sincronização ao vivo.",
        ],
      },
      "de": {
        title: "Klarere Abstände in Formularen und Übertragung an den Live-Sync",
        items: [
          "Anmeldung, Passwort-Zurücksetzen und Benutzerverwaltung haben einen klaren Abstand zwischen Feldern und Schaltflächen, und die Einladungsfelder stehen auf schmalen Handys untereinander. Nach dem Erstellen eines Turniers wird der aktuelle Stand an den Live-Sync übertragen.",
        ],
      },
      "en": {
        title: "Clearer spacing in forms and live-sync publishing",
        items: [
          "Login, password reset and user management have a clear gap between fields and buttons, and invite fields stack on narrow phones. After a tournament is created, the current state is sent to the live sync.",
        ],
      },
      "es": {
        title: "Espaciado más claro en formularios y envío a la sincronización en vivo",
        items: [
          "El inicio de sesión, el restablecimiento de contraseña y la gestión de usuarios tienen una separación clara entre campos y botones, y los campos de invitación se apilan en móviles estrechos. Tras crear un torneo, el estado actual se envía a la sincronización en vivo.",
        ],
      },
      "fr": {
        title: "Espacement plus clair dans les formulaires et envoi vers la synchronisation en direct",
        items: [
          "La connexion, la réinitialisation du mot de passe et la gestion des utilisateurs ont un espace net entre les champs et les boutons, et les champs d'invitation s'empilent sur les petits téléphones. Après la création d'un tournoi, l'état actuel est envoyé à la synchronisation en direct.",
        ],
      },
      "it": {
        title: "Spaziatura più chiara nei moduli e invio alla sincronizzazione live",
        items: [
          "Accesso, reimpostazione della password e gestione utenti hanno uno spazio netto tra campi e pulsanti, e i campi di invito si impilano sui telefoni stretti. Dopo la creazione di un torneo, lo stato attuale viene inviato alla sincronizzazione live.",
        ],
      },
      "nl": {
        title: "Duidelijkere afstand in formulieren en verzending naar de livesynchronisatie",
        items: [
          "Aanmelden, wachtwoord herstellen en gebruikersbeheer hebben een duidelijke ruimte tussen velden en knoppen, en uitnodigingsvelden staan op smalle telefoons onder elkaar. Na het aanmaken van een toernooi wordt de huidige stand naar de livesynchronisatie gestuurd.",
        ],
      },
      "pl": {
        title: "Czytelniejsze odstępy w formularzach i wysyłanie do synchronizacji na żywo",
        items: [
          "Logowanie, resetowanie hasła i zarządzanie użytkownikami mają wyraźny odstęp między polami a przyciskami, a pola zaproszeń układają się jedno pod drugim na wąskich telefonach. Po utworzeniu turnieju bieżący stan jest wysyłany do synchronizacji na żywo.",
        ],
      },
      "ru": {
        title: "Более понятные отступы в формах и передача данных для синхронизации",
        items: [
          "На экранах входа, сброса пароля и управления пользователями между полями и кнопками есть чёткий отступ, а поля приглашения на узких телефонах располагаются друг под другом. После создания турнира текущее состояние передаётся для синхронизации в реальном времени.",
        ],
      },
      "sv": {
        title: "Tydligare avstånd i formulär och överföring till livesynken",
        items: [
          "Inloggning, återställning av lösenord och användarhantering har ett tydligt avstånd mellan fält och knappar, och inbjudningsfälten staplas på smala mobiler. När en turnering har skapats skickas det aktuella läget till livesynken.",
        ],
      },
      "ht": {
        title: "Espas ki pi klè nan fòm yo ak voye done pou senkronizasyon an dirèk",
        items: [
          "Koneksyon, reyajiste modpas ak jesyon itilizatè gen yon espas klè ant chan ak bouton, epi chan envitasyon yo mete youn anba lòt sou telefòn ki etwat. Apre yo kreye yon tounwa, eta aktyèl la voye bay senkronizasyon an dirèk la.",
        ],
      },
    },
  },
  {
    id: "tournament-photos",
    version: "0.3.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Fotos do torneio",
        items: [
          "O organizador pode enviar fotos do torneio, comprimidas em WebP no próprio aparelho.",
          "Os dados de localização (GPS) ficam ocultos por padrão. Uma galeria mostra as fotos, com aviso de privacidade.",
        ],
      },
      "de": {
        title: "Turnierfotos",
        items: [
          "Der Organisator kann Turnierfotos hochladen, die direkt auf dem Gerät als WebP komprimiert werden.",
          "Standortdaten (GPS) bleiben standardmässig verborgen. Eine Galerie zeigt die Fotos mit Datenschutzhinweis.",
        ],
      },
      "en": {
        title: "Tournament photos",
        items: [
          "Organizers can upload tournament photos, compressed to WebP on the device.",
          "Location data (GPS) stays hidden by default. A gallery shows the photos, with a privacy notice.",
        ],
      },
      "es": {
        title: "Fotos del torneo",
        items: [
          "El organizador puede subir fotos del torneo, comprimidas en WebP en el propio dispositivo.",
          "Los datos de ubicación (GPS) permanecen ocultos por defecto. Una galería muestra las fotos, con un aviso de privacidad.",
        ],
      },
      "fr": {
        title: "Photos du tournoi",
        items: [
          "L'organisateur peut téléverser des photos du tournoi, compressées en WebP sur l'appareil.",
          "Les données de localisation (GPS) restent masquées par défaut. Une galerie affiche les photos, avec un avis de confidentialité.",
        ],
      },
      "it": {
        title: "Foto del torneo",
        items: [
          "L'organizzatore può caricare foto del torneo, compresse in WebP sul dispositivo.",
          "I dati di posizione (GPS) restano nascosti per impostazione predefinita. Una galleria mostra le foto, con un avviso sulla privacy.",
        ],
      },
      "nl": {
        title: "Toernooifoto’s",
        items: [
          "De organisator kan toernooifoto’s uploaden, die op het apparaat naar WebP worden gecomprimeerd.",
          "Locatiegegevens (gps) blijven standaard verborgen. Een galerij toont de foto’s, met een privacyverklaring.",
        ],
      },
      "pl": {
        title: "Zdjęcia z turnieju",
        items: [
          "Organizator może przesyłać zdjęcia z turnieju, kompresowane do formatu WebP na urządzeniu.",
          "Dane lokalizacji (GPS) są domyślnie ukryte. Galeria pokazuje zdjęcia wraz z informacją o prywatności.",
        ],
      },
      "ru": {
        title: "Фотографии турнира",
        items: [
          "Организатор может загружать фотографии турнира, которые сжимаются в WebP прямо на устройстве.",
          "Данные о местоположении (GPS) по умолчанию скрыты. Галерея показывает фотографии с уведомлением о конфиденциальности.",
        ],
      },
      "sv": {
        title: "Turneringsfoton",
        items: [
          "Organisatören kan ladda upp turneringsfoton som komprimeras till WebP på enheten.",
          "Platsdata (GPS) är dold som standard. Ett galleri visar fotona, med ett integritetsmeddelande.",
        ],
      },
      "ht": {
        title: "Foto tounwa",
        items: [
          "Òganizatè a ka voye foto tounwa, ki konprese an WebP sou aparèy la.",
          "Done kote (GPS) rete kache pa defo. Yon galri montre foto yo, ak yon avi sou vi prive.",
        ],
      },
    },
  },
  {
    id: "setup-validation",
    version: "0.3.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Avisos de validação perto da ação",
        items: [
          "O botão de preparar o torneio continua clicável e verifica a configuração.",
          "O primeiro campo inválido é destacado e trazido para a tela, e o aviso sobre um torneio existente fica logo acima do botão.",
        ],
      },
      "de": {
        title: "Prüfhinweise direkt bei der Aktion",
        items: [
          "Die Schaltfläche zum Vorbereiten des Turniers bleibt anklickbar und prüft die Eingaben.",
          "Das erste ungültige Feld wird hervorgehoben und in den sichtbaren Bereich gescrollt, und der Hinweis zu einem bestehenden Turnier steht direkt über der Schaltfläche.",
        ],
      },
      "en": {
        title: "Setup checks next to the action",
        items: [
          "The prepare-tournament button stays clickable and checks the setup.",
          "The first invalid field is highlighted and scrolled into view, and the notice about an existing tournament sits directly above the button.",
        ],
      },
      "es": {
        title: "Avisos de validación junto a la acción",
        items: [
          "El botón para preparar el torneo sigue siendo pulsable y comprueba la configuración.",
          "El primer campo no válido se resalta y se desplaza a la vista, y el aviso sobre un torneo existente aparece justo encima del botón.",
        ],
      },
      "fr": {
        title: "Contrôles de saisie près de l’action",
        items: [
          "Le bouton de préparation du tournoi reste cliquable et vérifie la configuration.",
          "Le premier champ non valide est mis en évidence et amené à l'écran, et l'avis concernant un tournoi existant se trouve juste au-dessus du bouton.",
        ],
      },
      "it": {
        title: "Avvisi di convalida vicino all’azione",
        items: [
          "Il pulsante per preparare il torneo resta cliccabile e controlla la configurazione.",
          "Il primo campo non valido viene evidenziato e portato sullo schermo, e l'avviso su un torneo esistente si trova subito sopra il pulsante.",
        ],
      },
      "nl": {
        title: "Controlemeldingen direct bij de actie",
        items: [
          "De knop om het toernooi voor te bereiden blijft klikbaar en controleert de instellingen.",
          "Het eerste ongeldige veld wordt gemarkeerd en in beeld gescrold, en de melding over een bestaand toernooi staat direct boven de knop.",
        ],
      },
      "pl": {
        title: "Komunikaty walidacji przy akcji",
        items: [
          "Przycisk przygotowania turnieju pozostaje klikalny i sprawdza ustawienia.",
          "Pierwsze nieprawidłowe pole zostaje wyróżnione i przewinięte do widoku, a komunikat o istniejącym turnieju znajduje się bezpośrednio nad przyciskiem.",
        ],
      },
      "ru": {
        title: "Подсказки проверки рядом с действием",
        items: [
          "Кнопка подготовки турнира остаётся активной и проверяет настройки.",
          "Первое неверно заполненное поле выделяется и прокручивается в видимую область, а уведомление о существующем турнире находится прямо над кнопкой.",
        ],
      },
      "sv": {
        title: "Kontrollmeddelanden nära åtgärden",
        items: [
          "Knappen för att förbereda turneringen går fortfarande att trycka på och kontrollerar inställningarna.",
          "Det första ogiltiga fältet markeras och rullas fram, och meddelandet om en befintlig turnering står direkt ovanför knappen.",
        ],
      },
      "ht": {
        title: "Avi validasyon toupre aksyon an",
        items: [
          "Bouton pou prepare tounwa a toujou ka klike epi li verifye konfigirasyon an.",
          "Premye chan ki pa valab la make epi li vin parèt sou ekran an, epi avi sou yon tounwa ki deja egziste a chita dirèkteman anwo bouton an.",
        ],
      },
    },
  },
  {
    id: "narrow-phone-layout",
    version: "0.3.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Layout para celulares estreitos",
        items: [
          "A meta de pontuação pode ser apagada durante a digitação, e trocar o modo de pontuação aplica valores padrão adequados.",
          "Configuração, jogo ao vivo e gestão de usuários cabem em celulares de 320 a 390 px.",
        ],
      },
      "de": {
        title: "Layout für schmale Handys",
        items: [
          "Das Punkteziel lässt sich beim Tippen leeren, und beim Wechsel des Wertungsmodus gelten passende Standardwerte.",
          "Setup, Live-Ansicht und Benutzerverwaltung passen auf Handys von 320 bis 390 px.",
        ],
      },
      "en": {
        title: "Layout for narrow phones",
        items: [
          "The scoring target can be cleared while typing, and switching the scoring mode applies suitable defaults.",
          "Setup, live view and user management fit phones from 320 to 390 px.",
        ],
      },
      "es": {
        title: "Diseño para móviles estrechos",
        items: [
          "El objetivo de puntuación se puede borrar mientras se escribe, y al cambiar el modo de puntuación se aplican valores predeterminados adecuados.",
          "La configuración, la vista en vivo y la gestión de usuarios caben en móviles de 320 a 390 px.",
        ],
      },
      "fr": {
        title: "Mise en page pour petits téléphones",
        items: [
          "L'objectif de score peut être effacé pendant la saisie, et le changement de mode de score applique des valeurs par défaut adaptées.",
          "La configuration, la vue en direct et la gestion des utilisateurs tiennent sur des téléphones de 320 à 390 px.",
        ],
      },
      "it": {
        title: "Layout per telefoni stretti",
        items: [
          "L'obiettivo di punteggio può essere cancellato durante la digitazione, e il cambio della modalità di punteggio applica valori predefiniti adatti.",
          "Configurazione, vista live e gestione utenti entrano su telefoni da 320 a 390 px.",
        ],
      },
      "nl": {
        title: "Indeling voor smalle telefoons",
        items: [
          "Het scoredoel kan tijdens het typen worden gewist, en bij het wisselen van scoremodus gelden passende standaardwaarden.",
          "Instellingen, liveweergave en gebruikersbeheer passen op telefoons van 320 tot 390 px.",
        ],
      },
      "pl": {
        title: "Układ dla wąskich telefonów",
        items: [
          "Cel punktowy można wyczyścić podczas wpisywania, a zmiana trybu punktacji ustawia odpowiednie wartości domyślne.",
          "Konfiguracja, widok na żywo i zarządzanie użytkownikami mieszczą się na telefonach o szerokości od 320 do 390 px.",
        ],
      },
      "ru": {
        title: "Компоновка для узких телефонов",
        items: [
          "Целевое значение очков можно очистить во время ввода, а при смене режима подсчёта подставляются подходящие значения по умолчанию.",
          "Настройка, экран турнира и управление пользователями помещаются на телефонах шириной от 320 до 390 px.",
        ],
      },
      "sv": {
        title: "Layout för smala mobiler",
        items: [
          "Poängmålet kan tömmas medan man skriver, och när poängläget byts används lämpliga standardvärden.",
          "Inställningar, livevy och användarhantering får plats på mobiler från 320 till 390 px.",
        ],
      },
      "ht": {
        title: "Dispozisyon pou telefòn ki etwat",
        items: [
          "Objektif pwen an ka efase pandan w ap tape, epi lè ou chanje mòd nòt la, valè pa defo ki apwopriye yo aplike.",
          "Konfigirasyon, vi an dirèk ak jesyon itilizatè antre sou telefòn ant 320 ak 390 px.",
        ],
      },
    },
  },
  {
    id: "group-round-animation",
    version: "0.3.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Animação de rodada por grupo",
        items: [
          "Só o grupo que avança mostra a animação para a próxima rodada, agora mais lenta e visível.",
          "Soltar o dedo depois de abrir o seletor de placar não escolhe mais um número por engano.",
        ],
      },
      "de": {
        title: "Rundenanimation pro Gruppe",
        items: [
          "Nur die Gruppe, die weiterrückt, zeigt die Animation zur nächsten Runde, jetzt langsamer und deutlicher.",
          "Das Loslassen des Fingers nach dem Öffnen der Resultatauswahl wählt nicht mehr versehentlich eine Zahl.",
        ],
      },
      "en": {
        title: "Round animation per group",
        items: [
          "Only the group that advances animates to the next round, now more slowly and visibly.",
          "Lifting the finger after opening the score picker no longer selects a number by accident.",
        ],
      },
      "es": {
        title: "Animación de ronda por grupo",
        items: [
          "Solo el grupo que avanza muestra la animación hacia la siguiente ronda, ahora más lenta y visible.",
          "Levantar el dedo después de abrir el selector de resultado ya no elige un número por accidente.",
        ],
      },
      "fr": {
        title: "Animation de ronde par groupe",
        items: [
          "Seul le groupe qui avance affiche l'animation vers la ronde suivante, désormais plus lente et plus visible.",
          "Relâcher le doigt après avoir ouvert le sélecteur de score ne choisit plus un nombre par accident.",
        ],
      },
      "it": {
        title: "Animazione del turno per gruppo",
        items: [
          "Solo il gruppo che avanza mostra l'animazione verso il turno successivo, ora più lenta e visibile.",
          "Sollevare il dito dopo aver aperto il selettore del risultato non sceglie più un numero per sbaglio.",
        ],
      },
      "nl": {
        title: "Rondeanimatie per groep",
        items: [
          "Alleen de groep die doorgaat toont de animatie naar de volgende ronde, nu langzamer en duidelijker.",
          "Het optillen van de vinger na het openen van de scorekiezer kiest niet meer per ongeluk een getal.",
        ],
      },
      "pl": {
        title: "Animacja rundy dla każdej grupy",
        items: [
          "Tylko grupa, która przechodzi dalej, pokazuje animację przejścia do następnej rundy, teraz wolniejszą i wyraźniejszą.",
          "Podniesienie palca po otwarciu wyboru wyniku nie wybiera już przypadkowo liczby.",
        ],
      },
      "ru": {
        title: "Анимация раунда для каждой группы",
        items: [
          "Анимацию перехода к следующему раунду показывает только та группа, которая переходит дальше; теперь она медленнее и заметнее.",
          "Если отпустить палец после открытия выбора счёта, число больше не выбирается случайно.",
        ],
      },
      "sv": {
        title: "Rondanimation per grupp",
        items: [
          "Bara den grupp som går vidare visar animationen till nästa rond, nu långsammare och tydligare.",
          "Att lyfta fingret efter att ha öppnat resultatväljaren väljer inte längre ett tal av misstag.",
        ],
      },
      "ht": {
        title: "Animasyon wonn pou chak gwoup",
        items: [
          "Se sèlman gwoup ki avanse a ki montre animasyon pou pwochen wonn nan, kounye a pi dousman e pi vizib.",
          "Leve dwèt la apre yo louvri chwa eskò a pa chwazi yon chif pa aksidan ankò.",
        ],
      },
    },
  },
  {
    id: "score-scroll-guard",
    version: "0.3.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Proteção do placar ao rolar a tela",
        items: [
          "Em telas sensíveis ao toque, o campo de placar só abre depois de um toque prolongado, para que rolar a lista não altere um resultado.",
          "Alterar um resultado depois do dia do torneio pede uma confirmação extra.",
        ],
      },
      "de": {
        title: "Schutz der Resultate beim Scrollen",
        items: [
          "Auf Touch-Geräten öffnet sich ein Resultatfeld erst nach kurzem Gedrückthalten, damit Scrollen in der Liste kein Resultat verändert.",
          "Das Ändern eines Resultats nach dem Turniertag verlangt eine zusätzliche Bestätigung.",
        ],
      },
      "en": {
        title: "Score protection while scrolling",
        items: [
          "On touch devices, a score field opens only after a short press and hold, so scrolling the list no longer changes a result.",
          "Changing a result after the tournament day asks for an extra confirmation.",
        ],
      },
      "es": {
        title: "Protección del resultado al desplazarse",
        items: [
          "En dispositivos táctiles, el campo de resultado solo se abre tras mantener pulsado un momento, para que desplazarse por la lista no cambie un resultado.",
          "Cambiar un resultado después del día del torneo pide una confirmación adicional.",
        ],
      },
      "fr": {
        title: "Protection des scores pendant le défilement",
        items: [
          "Sur les appareils tactiles, un champ de score ne s'ouvre qu'après un appui prolongé, afin que le défilement de la liste ne modifie pas un résultat.",
          "Modifier un résultat après le jour du tournoi demande une confirmation supplémentaire.",
        ],
      },
      "it": {
        title: "Protezione dei risultati durante lo scorrimento",
        items: [
          "Sui dispositivi touch un campo risultato si apre solo dopo una breve pressione prolungata, così scorrere l'elenco non modifica un risultato.",
          "Modificare un risultato dopo il giorno del torneo richiede una conferma aggiuntiva.",
        ],
      },
      "nl": {
        title: "Scorebescherming tijdens scrollen",
        items: [
          "Op touchscreens opent een scoreveld pas na kort ingedrukt houden, zodat scrollen door de lijst geen resultaat verandert.",
          "Een resultaat wijzigen na de toernooidag vraagt om een extra bevestiging.",
        ],
      },
      "pl": {
        title: "Ochrona wyników podczas przewijania",
        items: [
          "Na urządzeniach dotykowych pole wyniku otwiera się dopiero po krótkim przytrzymaniu, aby przewijanie listy nie zmieniało wyniku.",
          "Zmiana wyniku po dniu turnieju wymaga dodatkowego potwierdzenia.",
        ],
      },
      "ru": {
        title: "Защита счёта при прокрутке",
        items: [
          "На сенсорных устройствах поле счёта открывается только после короткого удержания, чтобы прокрутка списка не меняла результат.",
          "Изменение результата после дня турнира требует дополнительного подтверждения.",
        ],
      },
      "sv": {
        title: "Skydd av resultat vid rullning",
        items: [
          "På pekskärmar öppnas ett resultatfält först efter en kort tryckning och hållning, så att rullning i listan inte ändrar ett resultat.",
          "Att ändra ett resultat efter turneringsdagen kräver en extra bekräftelse.",
        ],
      },
      "ht": {
        title: "Pwoteksyon eskò pandan w ap fè lis la deplase",
        items: [
          "Sou aparèy taktil, yon chan eskò louvri sèlman apre yon ti peze ki kenbe, pou deplase lis la pa chanje yon rezilta.",
          "Chanje yon rezilta apre jou tounwa a mande yon konfimasyon anplis.",
        ],
      },
    },
  },
  {
    id: "private-test-tournaments",
    version: "0.3.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Torneios de teste privados",
        items: [
          "Um torneio de teste pode ficar visível apenas para quem o criou.",
          "Quem criou ainda pode convidar co-organizadores e compartilhar um link secreto de espectador. Torneios de teste privados aparecem com o selo «Teste».",
        ],
      },
      "de": {
        title: "Private Testturniere",
        items: [
          "Ein Testturnier kann nur für die Person sichtbar bleiben, die es erstellt hat.",
          "Diese Person kann weiterhin Co-Organisatoren einladen und einen geheimen Zuschauerlink teilen. Private Testturniere sind mit dem Abzeichen «Test» markiert.",
        ],
      },
      "en": {
        title: "Private test tournaments",
        items: [
          "A test tournament can stay visible only to the person who created it.",
          "The creator can still invite co-organizers and share a secret spectator link. Private test tournaments are marked with a «Test» badge.",
        ],
      },
      "es": {
        title: "Torneos de prueba privados",
        items: [
          "Un torneo de prueba puede quedar visible solo para quien lo creó.",
          "Quien lo creó puede seguir invitando a coorganizadores y compartir un enlace secreto de espectador. Los torneos de prueba privados llevan la insignia «Prueba».",
        ],
      },
      "fr": {
        title: "Tournois de test privés",
        items: [
          "Un tournoi de test peut rester visible uniquement pour la personne qui l'a créé.",
          "Cette personne peut toujours inviter des co-organisateurs et partager un lien spectateur secret. Les tournois de test privés portent le badge « Test ».",
        ],
      },
      "it": {
        title: "Tornei di prova privati",
        items: [
          "Un torneo di prova può restare visibile solo a chi lo ha creato.",
          "Chi lo ha creato può comunque invitare co-organizzatori e condividere un link spettatore segreto. I tornei di prova privati sono contrassegnati dal badge «Test».",
        ],
      },
      "nl": {
        title: "Privé testtoernooien",
        items: [
          "Een testtoernooi kan alleen zichtbaar blijven voor wie het heeft aangemaakt.",
          "De maker kan nog steeds medeorganisatoren uitnodigen en een geheime toeschouwerslink delen. Privé testtoernooien zijn gemarkeerd met het label «Test».",
        ],
      },
      "pl": {
        title: "Prywatne turnieje testowe",
        items: [
          "Turniej testowy może być widoczny tylko dla osoby, która go utworzyła.",
          "Twórca nadal może zapraszać współorganizatorów i udostępniać tajny link dla widzów. Prywatne turnieje testowe są oznaczone etykietą «Test».",
        ],
      },
      "ru": {
        title: "Приватные тестовые турниры",
        items: [
          "Тестовый турнир может быть виден только тому, кто его создал.",
          "Создатель по-прежнему может приглашать соорганизаторов и делиться секретной ссылкой для зрителей. Приватные тестовые турниры отмечены значком «Тест».",
        ],
      },
      "sv": {
        title: "Privata testturneringar",
        items: [
          "En testturnering kan vara synlig bara för den som skapade den.",
          "Skaparen kan fortfarande bjuda in medorganisatörer och dela en hemlig åskådarlänk. Privata testturneringar är märkta med märket «Test».",
        ],
      },
      "ht": {
        title: "Tounwa tès prive",
        items: [
          "Yon tounwa tès ka rete vizib sèlman pou moun ki kreye l la.",
          "Moun ki kreye l la ka toujou envite ko-òganizatè epi pataje yon lyen espektatè sekrè. Tounwa tès prive yo make ak badj «Tès».",
        ],
      },
    },
  },
  {
    id: "user-management",
    version: "0.3.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Gestão de usuários e redefinição de senha",
        items: [
          "Administradores podem gerenciar contas de usuário e o status delas.",
          "Um link de redefinição de senha de uso único vale por 60 minutos.",
        ],
      },
      "de": {
        title: "Benutzerverwaltung und Passwort-Zurücksetzen",
        items: [
          "Administratoren können Benutzerkonten und deren Status verwalten.",
          "Ein Einmal-Link zum Zurücksetzen des Passworts ist 60 Minuten gültig.",
        ],
      },
      "en": {
        title: "User management and password reset",
        items: [
          "Admins can manage user accounts and their status.",
          "A one-time password reset link is valid for 60 minutes.",
        ],
      },
      "es": {
        title: "Gestión de usuarios y restablecimiento de contraseña",
        items: [
          "Los administradores pueden gestionar las cuentas de usuario y su estado.",
          "Un enlace de un solo uso para restablecer la contraseña es válido durante 60 minutos.",
        ],
      },
      "fr": {
        title: "Gestion des utilisateurs et réinitialisation du mot de passe",
        items: [
          "Les administrateurs peuvent gérer les comptes utilisateurs et leur statut.",
          "Un lien à usage unique de réinitialisation du mot de passe est valable 60 minutes.",
        ],
      },
      "it": {
        title: "Gestione utenti e reimpostazione della password",
        items: [
          "Gli amministratori possono gestire gli account utente e il loro stato.",
          "Un link monouso per reimpostare la password è valido per 60 minuti.",
        ],
      },
      "nl": {
        title: "Gebruikersbeheer en wachtwoord herstellen",
        items: [
          "Beheerders kunnen gebruikersaccounts en hun status beheren.",
          "Een eenmalige link om het wachtwoord te herstellen is 60 minuten geldig.",
        ],
      },
      "pl": {
        title: "Zarządzanie użytkownikami i resetowanie hasła",
        items: [
          "Administratorzy mogą zarządzać kontami użytkowników i ich statusem.",
          "Jednorazowy link do resetowania hasła jest ważny przez 60 minut.",
        ],
      },
      "ru": {
        title: "Управление пользователями и сброс пароля",
        items: [
          "Администраторы могут управлять учётными записями пользователей и их статусом.",
          "Одноразовая ссылка для сброса пароля действует 60 минут.",
        ],
      },
      "sv": {
        title: "Användarhantering och återställning av lösenord",
        items: [
          "Administratörer kan hantera användarkonton och deras status.",
          "En engångslänk för att återställa lösenordet gäller i 60 minuter.",
        ],
      },
      "ht": {
        title: "Jesyon itilizatè ak reyajiste modpas",
        items: [
          "Administratè yo ka jere kont itilizatè ak estati yo.",
          "Yon lyen yon sèl fwa pou reyajiste modpas la valab pandan 60 minit.",
        ],
      },
    },
  },
  {
    id: "email-password-login",
    version: "0.3.0",
    date: "26.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Login neutro com e-mail e senha",
        items: [
          "O login agora usa e-mail e senha, com um botão para mostrar ou ocultar a senha.",
          "Um selo compacto no cabeçalho mostra quem está conectado.",
        ],
      },
      "de": {
        title: "Neutrale Anmeldung mit E-Mail und Passwort",
        items: [
          "Die Anmeldung erfolgt jetzt mit E-Mail und Passwort, mit einer Schaltfläche zum Ein- und Ausblenden des Passworts.",
          "Ein kompaktes Abzeichen im Kopfbereich zeigt, wer angemeldet ist.",
        ],
      },
      "en": {
        title: "Neutral email and password login",
        items: [
          "Sign-in now uses email and password, with a button to show or hide the password.",
          "A compact badge in the header shows who is signed in.",
        ],
      },
      "es": {
        title: "Inicio de sesión neutro con correo y contraseña",
        items: [
          "El inicio de sesión ahora usa correo y contraseña, con un botón para mostrar u ocultar la contraseña.",
          "Una insignia compacta en el encabezado muestra quién ha iniciado sesión.",
        ],
      },
      "fr": {
        title: "Connexion neutre par e-mail et mot de passe",
        items: [
          "La connexion se fait désormais par e-mail et mot de passe, avec un bouton pour afficher ou masquer le mot de passe.",
          "Un badge compact dans l'en-tête indique qui est connecté.",
        ],
      },
      "it": {
        title: "Accesso neutro con e-mail e password",
        items: [
          "L'accesso ora avviene con e-mail e password, con un pulsante per mostrare o nascondere la password.",
          "Un badge compatto nell'intestazione mostra chi ha effettuato l'accesso.",
        ],
      },
      "nl": {
        title: "Neutrale aanmelding met e-mail en wachtwoord",
        items: [
          "Aanmelden gebeurt nu met e-mail en wachtwoord, met een knop om het wachtwoord te tonen of te verbergen.",
          "Een compact label in de kop toont wie is aangemeld.",
        ],
      },
      "pl": {
        title: "Neutralne logowanie adresem e-mail i hasłem",
        items: [
          "Logowanie odbywa się teraz za pomocą adresu e-mail i hasła, z przyciskiem do pokazywania lub ukrywania hasła.",
          "Kompaktowa plakietka w nagłówku pokazuje, kto jest zalogowany.",
        ],
      },
      "ru": {
        title: "Нейтральный вход по эл. почте и паролю",
        items: [
          "Вход теперь выполняется по адресу эл. почты и паролю, с кнопкой показа или скрытия пароля.",
          "Компактный значок в шапке показывает, кто вошёл в систему.",
        ],
      },
      "sv": {
        title: "Neutral inloggning med e-post och lösenord",
        items: [
          "Inloggning sker nu med e-post och lösenord, med en knapp för att visa eller dölja lösenordet.",
          "Ett kompakt märke i sidhuvudet visar vem som är inloggad.",
        ],
      },
      "ht": {
        title: "Koneksyon net ak imèl ak modpas",
        items: [
          "Kounye a koneksyon an fèt ak imèl ak modpas, ak yon bouton pou montre oswa kache modpas la.",
          "Yon ti badj nan antèt la montre kiyès ki konekte.",
        ],
      },
    },
  },
  {
    id: "tournament-overview",
    version: "0.2.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Visão geral dos torneios e isolamento dos torneios de teste",
        items: [
          "A entrada de torneios no menu abre uma visão geral para listar, abrir, criar e excluir torneios locais ou salvos no servidor, com confirmação antes de excluir.",
          "Os torneios de teste ficam separados dos torneios reais nas visões de organizador, espectador e sincronização ao vivo.",
        ],
      },
      "de": {
        title: "Turnierübersicht und Trennung der Testturniere",
        items: [
          "Der Turnier-Eintrag im Menü öffnet eine Übersicht zum Auflisten, Öffnen, Erstellen und Löschen lokaler oder auf dem Server gespeicherter Turniere, mit Bestätigung vor dem Löschen.",
          "Testturniere bleiben in Organisator-, Zuschauer- und Live-Sync-Ansichten von echten Turnieren getrennt.",
        ],
      },
      "en": {
        title: "Tournament overview and test-tournament isolation",
        items: [
          "The tournaments menu entry opens an overview for listing, opening, creating and deleting local or server-saved tournaments, with confirmation before deletion.",
          "Test tournaments stay separate from real tournaments in organizer, spectator and live-sync views.",
        ],
      },
      "es": {
        title: "Resumen de torneos y aislamiento de los torneos de prueba",
        items: [
          "La entrada de torneos del menú abre un resumen para listar, abrir, crear y eliminar torneos locales o guardados en el servidor, con confirmación antes de eliminar.",
          "Los torneos de prueba se mantienen separados de los torneos reales en las vistas de organizador, espectador y sincronización en vivo.",
        ],
      },
      "fr": {
        title: "Vue d’ensemble des tournois et isolation des tournois de test",
        items: [
          "L'entrée tournois du menu ouvre une vue d'ensemble pour lister, ouvrir, créer et supprimer des tournois locaux ou enregistrés sur le serveur, avec confirmation avant suppression.",
          "Les tournois de test restent séparés des vrais tournois dans les vues organisateur, spectateur et synchronisation en direct.",
        ],
      },
      "it": {
        title: "Panoramica dei tornei e isolamento dei tornei di prova",
        items: [
          "La voce tornei del menu apre una panoramica per elencare, aprire, creare ed eliminare tornei locali o salvati sul server, con conferma prima dell'eliminazione.",
          "I tornei di prova restano separati dai tornei reali nelle viste organizzatore, spettatore e sincronizzazione live.",
        ],
      },
      "nl": {
        title: "Toernooioverzicht en afscherming van testtoernooien",
        items: [
          "Het menu-item voor toernooien opent een overzicht om lokale of op de server opgeslagen toernooien te tonen, openen, aanmaken en verwijderen, met bevestiging voor het verwijderen.",
          "Testtoernooien blijven gescheiden van echte toernooien in de weergaven voor organisator, toeschouwer en livesynchronisatie.",
        ],
      },
      "pl": {
        title: "Przegląd turniejów i izolacja turniejów testowych",
        items: [
          "Pozycja turniejów w menu otwiera przegląd do wyświetlania, otwierania, tworzenia i usuwania turniejów lokalnych lub zapisanych na serwerze, z potwierdzeniem przed usunięciem.",
          "Turnieje testowe pozostają oddzielone od prawdziwych turniejów w widokach organizatora, widzów i synchronizacji na żywo.",
        ],
      },
      "ru": {
        title: "Обзор турниров и изоляция тестовых турниров",
        items: [
          "Пункт меню с турнирами открывает обзор, где можно просматривать, открывать, создавать и удалять локальные или сохранённые на сервере турниры, с подтверждением перед удалением.",
          "Тестовые турниры отделены от настоящих в представлениях организатора, зрителей и синхронизации в реальном времени.",
        ],
      },
      "sv": {
        title: "Turneringsöversikt och avskiljning av testturneringar",
        items: [
          "Menyposten för turneringar öppnar en översikt för att lista, öppna, skapa och ta bort lokala eller serverlagrade turneringar, med bekräftelse före borttagning.",
          "Testturneringar hålls åtskilda från riktiga turneringar i organisatörs-, åskådar- och livesynkvyer.",
        ],
      },
      "ht": {
        title: "Apèsi tounwa ak separasyon tounwa tès yo",
        items: [
          "Antre tounwa nan meni an louvri yon apèsi pou montre, louvri, kreye ak efase tounwa lokal oswa tounwa ki anrejistre sou sèvè a, ak konfimasyon anvan efase.",
          "Tounwa tès yo rete separe ak vrè tounwa yo nan vi òganizatè, espektatè ak senkronizasyon an dirèk.",
        ],
      },
    },
  },
  {
    id: "offline-pwa",
    version: "0.2.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "App instalável que funciona offline",
        items: [
          "O app pode ser instalado e continua funcionando sem internet: a interface fica em cache, e os dados são salvos no IndexedDB.",
          "Alterações feitas offline entram em uma fila de sincronização e são enviadas quando a conexão volta. Um aviso mostra o estado da conexão.",
        ],
      },
      "de": {
        title: "Installierbare App mit Offline-Betrieb",
        items: [
          "Die App lässt sich installieren und funktioniert ohne Internet weiter: Die Oberfläche wird zwischengespeichert, die Daten liegen in IndexedDB.",
          "Offline vorgenommene Änderungen kommen in eine Sync-Warteschlange und werden bei Rückkehr der Verbindung gesendet. Ein Hinweis zeigt den Verbindungsstatus.",
        ],
      },
      "en": {
        title: "Installable app that works offline",
        items: [
          "The app can be installed and keeps working without internet: the interface is cached, and data is stored in IndexedDB.",
          "Changes made offline go into a sync queue and are sent when the connection returns. A banner shows the connection status.",
        ],
      },
      "es": {
        title: "App instalable que funciona sin conexión",
        items: [
          "La app se puede instalar y sigue funcionando sin internet: la interfaz se guarda en caché y los datos se almacenan en IndexedDB.",
          "Los cambios hechos sin conexión pasan a una cola de sincronización y se envían cuando vuelve la conexión. Un aviso muestra el estado de la conexión.",
        ],
      },
      "fr": {
        title: "Application installable fonctionnant hors ligne",
        items: [
          "L'application peut être installée et continue de fonctionner sans internet : l'interface est mise en cache et les données sont stockées dans IndexedDB.",
          "Les modifications faites hors ligne sont placées dans une file de synchronisation et envoyées au retour de la connexion. Un bandeau indique l'état de la connexion.",
        ],
      },
      "it": {
        title: "App installabile che funziona offline",
        items: [
          "L'app può essere installata e continua a funzionare senza internet: l'interfaccia viene salvata nella cache e i dati sono memorizzati in IndexedDB.",
          "Le modifiche fatte offline finiscono in una coda di sincronizzazione e vengono inviate quando torna la connessione. Un avviso mostra lo stato della connessione.",
        ],
      },
      "nl": {
        title: "Installeerbare app die offline werkt",
        items: [
          "De app kan worden geïnstalleerd en blijft zonder internet werken: de interface wordt in de cache bewaard en gegevens staan in IndexedDB.",
          "Offline gemaakte wijzigingen komen in een synchronisatiewachtrij en worden verzonden zodra de verbinding terug is. Een melding toont de verbindingsstatus.",
        ],
      },
      "pl": {
        title: "Instalowalna aplikacja działająca offline",
        items: [
          "Aplikację można zainstalować i działa ona dalej bez internetu: interfejs jest zapisywany w pamięci podręcznej, a dane w IndexedDB.",
          "Zmiany wprowadzone offline trafiają do kolejki synchronizacji i są wysyłane po powrocie połączenia. Komunikat pokazuje stan połączenia.",
        ],
      },
      "ru": {
        title: "Устанавливаемое приложение с работой без интернета",
        items: [
          "Приложение можно установить, и оно продолжает работать без интернета: интерфейс сохраняется в кэше, а данные — в IndexedDB.",
          "Изменения, сделанные без сети, попадают в очередь синхронизации и отправляются при восстановлении соединения. Баннер показывает состояние соединения.",
        ],
      },
      "sv": {
        title: "Installerbar app som fungerar offline",
        items: [
          "Appen kan installeras och fortsätter att fungera utan internet: gränssnittet sparas i cache och data lagras i IndexedDB.",
          "Ändringar som görs offline hamnar i en synkroniseringskö och skickas när anslutningen kommer tillbaka. En banner visar anslutningsstatus.",
        ],
      },
      "ht": {
        title: "App ki ka enstale epi ki mache san entènèt",
        items: [
          "App la ka enstale epi li kontinye mache san entènèt: entèfas la sere nan kach, epi done yo sere nan IndexedDB.",
          "Chanjman ki fèt san entènèt antre nan yon keu senkronizasyon epi yo voye lè koneksyon an tounen. Yon banyè montre eta koneksyon an.",
        ],
      },
    },
  },
  {
    id: "ocr-player-import",
    version: "0.2.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Importar jogadores de fotos e capturas de tela",
        items: [
          "Os nomes dos jogadores podem ser lidos de uma foto ou captura de tela diretamente no aparelho, com reconhecimento de texto.",
          "Os nomes reconhecidos aparecem em uma lista editável, sem duplicados, antes de serem adicionados ao torneio.",
        ],
      },
      "de": {
        title: "Spieler aus Fotos und Screenshots importieren",
        items: [
          "Spielernamen lassen sich direkt auf dem Gerät per Texterkennung aus einem Foto oder Screenshot lesen.",
          "Die erkannten Namen erscheinen vor dem Übernehmen in einer bearbeitbaren Liste ohne Duplikate.",
        ],
      },
      "en": {
        title: "Import players from photos and screenshots",
        items: [
          "Player names can be read from a photo or screenshot directly on the device, using text recognition.",
          "Recognized names appear in an editable list without duplicates before they are added to the tournament.",
        ],
      },
      "es": {
        title: "Importar jugadores desde fotos y capturas de pantalla",
        items: [
          "Los nombres de los jugadores se pueden leer de una foto o captura de pantalla directamente en el dispositivo, mediante reconocimiento de texto.",
          "Los nombres reconocidos aparecen en una lista editable, sin duplicados, antes de añadirlos al torneo.",
        ],
      },
      "fr": {
        title: "Importer des joueurs depuis des photos et captures d’écran",
        items: [
          "Les noms des joueurs peuvent être lus à partir d'une photo ou d'une capture d'écran directement sur l'appareil, par reconnaissance de texte.",
          "Les noms reconnus apparaissent dans une liste modifiable, sans doublons, avant d'être ajoutés au tournoi.",
        ],
      },
      "it": {
        title: "Importare giocatori da foto e screenshot",
        items: [
          "I nomi dei giocatori possono essere letti da una foto o da uno screenshot direttamente sul dispositivo, tramite riconoscimento del testo.",
          "I nomi riconosciuti compaiono in un elenco modificabile, senza duplicati, prima di essere aggiunti al torneo.",
        ],
      },
      "nl": {
        title: "Spelers importeren uit foto’s en schermafbeeldingen",
        items: [
          "Spelersnamen kunnen met tekstherkenning direct op het apparaat uit een foto of schermafbeelding worden gelezen.",
          "De herkende namen verschijnen in een bewerkbare lijst zonder duplicaten voordat ze aan het toernooi worden toegevoegd.",
        ],
      },
      "pl": {
        title: "Import graczy ze zdjęć i zrzutów ekranu",
        items: [
          "Nazwiska graczy można odczytać ze zdjęcia lub zrzutu ekranu bezpośrednio na urządzeniu za pomocą rozpoznawania tekstu.",
          "Rozpoznane nazwiska pojawiają się na edytowalnej liście bez duplikatów, zanim zostaną dodane do turnieju.",
        ],
      },
      "ru": {
        title: "Импорт игроков из фотографий и снимков экрана",
        items: [
          "Имена игроков можно распознать по фотографии или снимку экрана прямо на устройстве с помощью распознавания текста.",
          "Распознанные имена появляются в редактируемом списке без дубликатов, прежде чем попасть в турнир.",
        ],
      },
      "sv": {
        title: "Importera spelare från foton och skärmbilder",
        items: [
          "Spelarnamn kan läsas från ett foto eller en skärmbild direkt på enheten med textigenkänning.",
          "De igenkända namnen visas i en redigerbar lista utan dubbletter innan de läggs till i turneringen.",
        ],
      },
      "ht": {
        title: "Enpòte jwè apati foto ak kapti ekran",
        items: [
          "Non jwè yo ka li apati yon foto oswa yon kapti ekran dirèkteman sou aparèy la, ak rekonesans tèks.",
          "Non yo rekonèt yo parèt nan yon lis ki ka modifye, san doub, anvan yo ajoute yo nan tounwa a.",
        ],
      },
    },
  },
  {
    id: "live-sync",
    version: "0.1.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Sincronização ao vivo para espectadores e TV do clube",
        items: [
          "As visões de espectador e TV atualizam por WebSocket assim que o organizador salva placares.",
          "Se a conexão ao vivo cair ou o Worker ainda não estiver publicado, a consulta ETag econômica continua. O temporizador de 15 segundos sai da tela.",
        ],
      },
      "de": {
        title: "Live-Sync für Zuschauer und Club-TV",
        items: [
          "Zuschauer- und TV-Ansichten aktualisieren sich per WebSocket, sobald der Organisator Resultate speichert.",
          "Faellt die Live-Verbindung aus oder ist der Worker noch nicht bereit, bleibt die sparsame ETag-Abfrage aktiv. Die 15-Sekunden-Countdown-Anzeige entfaellt.",
        ],
      },
      "en": {
        title: "Live sync for spectators and club TV",
        items: [
          "Spectator and TV views update via WebSocket as soon as the organizer saves scores.",
          "If the live connection drops or the Worker is not deployed yet, the economical ETag polling stays active. The 15-second countdown display is gone.",
        ],
      },
      "es": {
        title: "Sincronización en vivo para espectadores y TV del club",
        items: [
          "Las vistas de espectador y TV se actualizan por WebSocket en cuanto el organizador guarda los resultados.",
          "Si la conexión en vivo se cae o el Worker aún no está publicado, sigue activa la consulta ETag económica. La cuenta regresiva de 15 segundos desaparece de la pantalla.",
        ],
      },
      "fr": {
        title: "Synchronisation en direct pour les spectateurs et la TV du club",
        items: [
          "Les vues spectateur et TV se mettent à jour par WebSocket dès que l'organisateur enregistre les scores.",
          "Si la connexion en direct est coupée ou si le Worker n'est pas encore déployé, l'interrogation ETag économique reste active. Le compte à rebours de 15 secondes disparaît de l'écran.",
        ],
      },
      "it": {
        title: "Sincronizzazione live per spettatori e TV del club",
        items: [
          "Le viste spettatore e TV si aggiornano via WebSocket appena l'organizzatore salva i risultati.",
          "Se la connessione live cade o il Worker non è ancora pubblicato, resta attivo il polling ETag economico. Il conto alla rovescia di 15 secondi non viene più mostrato.",
        ],
      },
      "nl": {
        title: "Livesynchronisatie voor toeschouwers en club-tv",
        items: [
          "Toeschouwers- en tv-weergaven worden via WebSocket bijgewerkt zodra de organisator scores opslaat.",
          "Valt de liveverbinding weg of is de Worker nog niet gepubliceerd, dan blijft de zuinige ETag-controle actief. De aftelweergave van 15 seconden verdwijnt.",
        ],
      },
      "pl": {
        title: "Synchronizacja na żywo dla widzów i TV klubu",
        items: [
          "Widoki dla widzów i TV aktualizują się przez WebSocket, gdy tylko organizator zapisze wyniki.",
          "Jeśli połączenie na żywo zostanie przerwane lub Worker nie jest jeszcze wdrożony, nadal działa oszczędne odpytywanie ETag. Odliczanie 15 sekund znika z ekranu.",
        ],
      },
      "ru": {
        title: "Синхронизация в реальном времени для зрителей и клубного ТВ",
        items: [
          "Экраны для зрителей и ТВ обновляются через WebSocket, как только организатор сохраняет счёт.",
          "Если соединение прерывается или Worker ещё не развёрнут, продолжает работать экономный опрос ETag. Обратный отсчёт 15 секунд больше не отображается.",
        ],
      },
      "sv": {
        title: "Livesynk för åskådare och klubb-tv",
        items: [
          "Åskådar- och tv-vyer uppdateras via WebSocket så snart organisatören sparar resultat.",
          "Om liveanslutningen bryts eller Workern ännu inte är publicerad fortsätter den sparsamma ETag-kontrollen. Nedräkningen på 15 sekunder visas inte längre.",
        ],
      },
      "ht": {
        title: "Senkronizasyon an dirèk pou espektatè ak TV klib la",
        items: [
          "Vi espektatè ak TV yo mete ajou pa WebSocket kou òganizatè a anrejistre eskò yo.",
          "Si koneksyon an dirèk la koupe oswa Worker la poko pibliye, verifikasyon ETag ki ekonomize a rete aktif. Kont a rebò 15 segonn lan disparèt sou ekran an.",
        ],
      },
    },
  },
  {
    id: "organizer-invites",
    version: "0.1.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Convidar organizadores por link único e código QR",
        items: [
          "Links únicos pessoais (24 h) e códigos QR ao vivo (15 min) para o organizador principal e co-organizadores, sem e-mail obrigatório.",
          "O token fica só depois de «#». Abrir mostra primeiro «Entrar como organizador?»; só «Ativar acesso» usa o link uma vez e grava um cookie HttpOnly assinado.",
          "Compartilhar por WhatsApp, e-mail ou cópia. Os códigos QR são gerados localmente. Revogar e «Novo link» valem para acessos abertos e ativos.",
        ],
      },
      "de": {
        title: "Organisatoren per Einmal-Link und QR-Code einladen",
        items: [
          "Persönliche Einmal-Links (24 Std.) und Live-QR-Codes (15 Min.) für Haupt-Organisator und Co-Organisatoren, ohne Pflicht-E-Mail.",
          "Das Token steht nur hinter «#». Öffnen zeigt zuerst «Als Organisator anmelden?»; erst «Zugang aktivieren» löst den Link einmalig ein und setzt ein signiertes HttpOnly-Cookie.",
          "Teilen per WhatsApp, E-Mail oder Kopieren. QR-Codes werden lokal erzeugt. Widerrufen und «Neuer Link» gelten für offene und aktive Zugänge.",
        ],
      },
      "en": {
        title: "Invite organizers via one-time link and QR code",
        items: [
          "Personal one-time links (24 h) and live QR codes (15 min) for the main organizer and co-organizers, without a required email.",
          "The token is only placed after «#». Opening first shows «Sign in as organizer?»; only «Activate access» redeems the link once and sets a signed HttpOnly cookie.",
          "Share via WhatsApp, email or copy. QR codes are generated locally. Revoke and «New link» apply to open and active access.",
        ],
      },
      "es": {
        title: "Invitar a organizadores con enlace de un solo uso y código QR",
        items: [
          "Enlaces personales de un solo uso (24 h) y códigos QR en vivo (15 min) para el organizador principal y los coorganizadores, sin correo electrónico obligatorio.",
          "El token solo va detrás de «#». Al abrirlo aparece primero «¿Entrar como organizador?»; solo «Activar acceso» usa el enlace una vez y crea una cookie HttpOnly firmada.",
          "Compartir por WhatsApp, correo o copia. Los códigos QR se generan localmente. Revocar y «Nuevo enlace» valen para accesos abiertos y activos.",
        ],
      },
      "fr": {
        title: "Inviter des organisateurs par lien à usage unique et QR code",
        items: [
          "Liens personnels à usage unique (24 h) et QR codes en direct (15 min) pour l'organisateur principal et les co-organisateurs, sans e-mail obligatoire.",
          "Le jeton se trouve uniquement après « # ». L'ouverture affiche d'abord « Se connecter comme organisateur ? » ; seul « Activer l'accès » utilise le lien une fois et crée un cookie HttpOnly signé.",
          "Partage par WhatsApp, e-mail ou copie. Les QR codes sont générés localement. Révoquer et « Nouveau lien » s'appliquent aux accès ouverts et actifs.",
        ],
      },
      "it": {
        title: "Invitare gli organizzatori con link monouso e codice QR",
        items: [
          "Link personali monouso (24 h) e codici QR live (15 min) per l'organizzatore principale e i co-organizzatori, senza e-mail obbligatoria.",
          "Il token si trova solo dopo «#». All'apertura compare prima «Accedere come organizzatore?»; solo «Attiva accesso» usa il link una volta e imposta un cookie HttpOnly firmato.",
          "Condivisione via WhatsApp, e-mail o copia. I codici QR vengono generati localmente. Revoca e «Nuovo link» valgono per accessi aperti e attivi.",
        ],
      },
      "nl": {
        title: "Organisatoren uitnodigen met een eenmalige link en QR-code",
        items: [
          "Persoonlijke eenmalige links (24 uur) en live QR-codes (15 min) voor de hoofdorganisator en medeorganisatoren, zonder verplichte e-mail.",
          "Het token staat alleen achter «#». Bij openen verschijnt eerst «Aanmelden als organisator?»; pas «Toegang activeren» gebruikt de link één keer en zet een ondertekende HttpOnly-cookie.",
          "Delen via WhatsApp, e-mail of kopiëren. QR-codes worden lokaal gemaakt. Intrekken en «Nieuwe link» gelden voor open en actieve toegangen.",
        ],
      },
      "pl": {
        title: "Zapraszanie organizatorów jednorazowym linkiem i kodem QR",
        items: [
          "Osobiste jednorazowe linki (24 godz.) i kody QR na żywo (15 min) dla głównego organizatora i współorganizatorów, bez obowiązkowego adresu e-mail.",
          "Token znajduje się tylko za «#». Po otwarciu najpierw pojawia się «Zalogować się jako organizator?»; dopiero «Aktywuj dostęp» wykorzystuje link jeden raz i ustawia podpisane ciasteczko HttpOnly.",
          "Udostępnianie przez WhatsApp, e-mail lub kopiowanie. Kody QR są generowane lokalnie. Unieważnienie i «Nowy link» dotyczą otwartych i aktywnych dostępów.",
        ],
      },
      "ru": {
        title: "Приглашение организаторов по одноразовой ссылке и QR-коду",
        items: [
          "Персональные одноразовые ссылки (24 ч) и QR-коды с ограниченным сроком (15 мин) для главного организатора и соорганизаторов, без обязательного адреса эл. почты.",
          "Токен находится только после «#». При открытии сначала появляется «Войти как организатор?»; только «Активировать доступ» использует ссылку один раз и устанавливает подписанный cookie HttpOnly.",
          "Поделиться через WhatsApp, эл. почту или копирование. QR-коды создаются локально. Отзыв и «Новая ссылка» действуют для открытых и активных доступов.",
        ],
      },
      "sv": {
        title: "Bjud in organisatörer med engångslänk och QR-kod",
        items: [
          "Personliga engångslänkar (24 h) och QR-koder med kort giltighet (15 min) för huvudorganisatören och medorganisatörer, utan krav på e-post.",
          "Token finns bara efter «#». När länken öppnas visas först «Logga in som organisatör?»; först «Aktivera åtkomst» använder länken en gång och sätter en signerad HttpOnly-cookie.",
          "Dela via WhatsApp, e-post eller kopiering. QR-koder skapas lokalt. Återkalla och «Ny länk» gäller öppna och aktiva åtkomster.",
        ],
      },
      "ht": {
        title: "Envite òganizatè ak yon lyen yon sèl fwa ak yon kòd QR",
        items: [
          "Lyen pèsonèl yon sèl fwa (24 è) ak kòd QR an dirèk (15 min) pou òganizatè prensipal la ak ko-òganizatè yo, san imèl obligatwa.",
          "Token an sèlman apre «#». Lè yo louvri li, «Konekte kòm òganizatè?» parèt an premye; se sèlman «Aktive aksè» ki itilize lyen an yon sèl fwa epi mete yon bonbon HttpOnly siyen.",
          "Pataje pa WhatsApp, imèl oswa kopye. Kòd QR yo kreye lokalman. Anile ak «Nouvo lyen» valab pou aksè ki ouvè ak aksè ki aktif.",
        ],
      },
    },
  },
  {
    id: "system-status",
    version: "0.1.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Estado do sistema / Limites e histórico de versões",
        items: [
          "Página própria «Estado do sistema / Limites» com limites gratuitos do Cloudflare D1, Workers e Cloudinary, semáforo de alerta antecipado e horário de reset no fuso local do navegador.",
          "Cada alerta tem links https diretos para as páginas oficiais de limites. Sem Functions, o app mostra o armazenamento local do navegador e os limites de referência, sem mensagem de erro.",
          "A versão no fim do menu abre o histórico de versões, distinguindo novidades de atualizações técnicas.",
        ],
      },
      "de": {
        title: "Systemstatus / Limits & Versionshistorie",
        items: [
          "Eigene Seite «Systemstatus / Limits» mit Gratis-Limits für Cloudflare D1, Workers und Cloudinary, Ampel-Frühwarnung und Reset-Zeit in der lokalen Browser-Zeit inklusive Zeitzone.",
          "Jede Warnung hat direkte https-Links zu den offiziellen Limit-Seiten. Ohne Functions zeigt die App lokale Browser-Speicherwerte und die Referenz-Limits ohne Fehlermeldung.",
          "Die Versionsanzeige unten im Menü öffnet die Versionshistorie mit Unterscheidung zwischen neuen Funktionen und technischen Updates.",
        ],
      },
      "en": {
        title: "System status / Limits & version history",
        items: [
          "Dedicated «System status / Limits» page with free limits for Cloudflare D1, Workers and Cloudinary, traffic-light early warning and reset time in the local browser time including time zone.",
          "Every warning has direct https links to the official limit pages. Without Functions, the app shows local browser storage values and the reference limits without an error message.",
          "The version display at the bottom of the menu opens the version history, distinguishing new features from technical updates.",
        ],
      },
      "es": {
        title: "Estado del sistema / Límites e historial de versiones",
        items: [
          "Página propia «Estado del sistema / Límites» con los límites gratuitos de Cloudflare D1, Workers y Cloudinary, semáforo de alerta temprana y hora de reinicio en la hora local del navegador, incluida la zona horaria.",
          "Cada alerta tiene enlaces https directos a las páginas oficiales de límites. Sin Functions, la app muestra el almacenamiento local del navegador y los límites de referencia, sin mensaje de error.",
          "La versión al final del menú abre el historial de versiones, que distingue novedades de actualizaciones técnicas.",
        ],
      },
      "fr": {
        title: "État du système / Limites et historique des versions",
        items: [
          "Page dédiée « État du système / Limites » avec les limites gratuites de Cloudflare D1, Workers et Cloudinary, un feu tricolore d'alerte précoce et l'heure de réinitialisation dans l'heure locale du navigateur, fuseau horaire compris.",
          "Chaque alerte comporte des liens https directs vers les pages officielles des limites. Sans Functions, l'application affiche le stockage local du navigateur et les limites de référence, sans message d'erreur.",
          "La version en bas du menu ouvre l'historique des versions, qui distingue les nouveautés des mises à jour techniques.",
        ],
      },
      "it": {
        title: "Stato del sistema / Limiti e cronologia versioni",
        items: [
          "Pagina dedicata «Stato del sistema / Limiti» con i limiti gratuiti di Cloudflare D1, Workers e Cloudinary, semaforo di preallarme e orario di reset nell'ora locale del browser, fuso orario incluso.",
          "Ogni avviso ha link https diretti alle pagine ufficiali dei limiti. Senza Functions, l'app mostra la memoria locale del browser e i limiti di riferimento, senza messaggi di errore.",
          "La versione in fondo al menu apre la cronologia delle versioni, che distingue le novità dagli aggiornamenti tecnici.",
        ],
      },
      "nl": {
        title: "Systeemstatus / Limieten en versiegeschiedenis",
        items: [
          "Eigen pagina «Systeemstatus / Limieten» met de gratis limieten van Cloudflare D1, Workers en Cloudinary, een stoplicht als vroege waarschuwing en de resettijd in de lokale browsertijd inclusief tijdzone.",
          "Elke waarschuwing heeft directe https-links naar de officiële limietpagina’s. Zonder Functions toont de app de lokale browseropslag en de referentielimieten, zonder foutmelding.",
          "De versie onderaan het menu opent de versiegeschiedenis, die nieuwe functies onderscheidt van technische updates.",
        ],
      },
      "pl": {
        title: "Stan systemu / Limity i historia wersji",
        items: [
          "Osobna strona «Stan systemu / Limity» z bezpłatnymi limitami Cloudflare D1, Workers i Cloudinary, sygnalizacją wczesnego ostrzegania oraz czasem resetu w lokalnym czasie przeglądarki wraz ze strefą czasową.",
          "Każde ostrzeżenie ma bezpośrednie linki https do oficjalnych stron limitów. Bez Functions aplikacja pokazuje lokalną pamięć przeglądarki i limity referencyjne, bez komunikatu o błędzie.",
          "Wersja na dole menu otwiera historię wersji, która odróżnia nowości od aktualizacji technicznych.",
        ],
      },
      "ru": {
        title: "Состояние системы / Лимиты и история версий",
        items: [
          "Отдельная страница «Состояние системы / Лимиты» с бесплатными лимитами Cloudflare D1, Workers и Cloudinary, светофором раннего предупреждения и временем сброса по местному времени браузера с указанием часового пояса.",
          "У каждого предупреждения есть прямые https-ссылки на официальные страницы лимитов. Без Functions приложение показывает локальное хранилище браузера и справочные лимиты без сообщения об ошибке.",
          "Версия внизу меню открывает историю версий, где новые функции отделены от технических обновлений.",
        ],
      },
      "sv": {
        title: "Systemstatus / Gränser och versionshistorik",
        items: [
          "Egen sida «Systemstatus / Gränser» med gratisgränserna för Cloudflare D1, Workers och Cloudinary, trafikljus för tidig varning och återställningstid i webbläsarens lokala tid inklusive tidszon.",
          "Varje varning har direkta https-länkar till de officiella gränssidorna. Utan Functions visar appen webbläsarens lokala lagring och referensgränserna, utan felmeddelande.",
          "Versionen längst ned i menyn öppnar versionshistoriken, som skiljer nya funktioner från tekniska uppdateringar.",
        ],
      },
      "ht": {
        title: "Eta sistèm / Limit ak istwa vèsyon",
        items: [
          "Paj apa «Eta sistèm / Limit» ak limit gratis Cloudflare D1, Workers ak Cloudinary, limyè avètisman bonè ak lè reset nan lè lokal navigatè a ansanm ak zòn lè a.",
          "Chak avètisman gen lyen https dirèk pou paj limit ofisyèl yo. San Functions, app la montre espas lokal navigatè a ak limit referans yo, san mesaj erè.",
          "Vèsyon an anba meni an louvri istwa vèsyon yo, ki fè diferans ant nouvote ak mizajou teknik.",
        ],
      },
    },
  },
  {
    id: "spectator-tv",
    version: "0.1.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Visão de espectador e modo TV do clube",
        items: [
          "Rota pública somente leitura /t/<slug> com classificação ao vivo, tabela de rodadas e filtro de jogadores sem diferenciar maiúsculas, minúsculas ou acentos.",
          "Modo TV 16:9 do clube junto ao torneio atual, sem filtro, com conexão ao vivo e fallback ETag.",
        ],
      },
      "de": {
        title: "Zuschaueransicht & Club-TV-Modus",
        items: [
          "Öffentliche Nur-Lesen-Route /t/<slug> mit Live-Stand, Rundenplan und Spielerfilter ohne Gross-/Kleinschreibung und Akzente.",
          "16:9 Club-TV-Modus unter dem aktuellen Turnier, ungefiltert, mit Live-Verbindung und ETag-Fallback.",
        ],
      },
      "en": {
        title: "Spectator view & club TV mode",
        items: [
          "Public read-only route /t/<slug> with live standings, round schedule and player filter ignoring case and accents.",
          "16:9 club TV mode next to the current tournament, unfiltered, with live connection and ETag fallback.",
        ],
      },
      "es": {
        title: "Vista de espectador y modo TV del club",
        items: [
          "Ruta pública de solo lectura /t/<slug> con clasificación en vivo, calendario de rondas y filtro de jugadores que ignora mayúsculas, minúsculas y acentos.",
          "Modo TV 16:9 del club junto al torneo actual, sin filtro, con conexión en vivo y respaldo ETag.",
        ],
      },
      "fr": {
        title: "Vue spectateur et mode TV du club",
        items: [
          "Route publique en lecture seule /t/<slug> avec classement en direct, programme des rondes et filtre de joueurs insensible à la casse et aux accents.",
          "Mode TV 16:9 du club à côté du tournoi en cours, sans filtre, avec connexion en direct et repli ETag.",
        ],
      },
      "it": {
        title: "Vista spettatore e modalità TV del club",
        items: [
          "Percorso pubblico in sola lettura /t/<slug> con classifica live, calendario dei turni e filtro giocatori che ignora maiuscole, minuscole e accenti.",
          "Modalità TV 16:9 del club accanto al torneo corrente, senza filtro, con connessione live e fallback ETag.",
        ],
      },
      "nl": {
        title: "Toeschouwersweergave en club-tv-modus",
        items: [
          "Openbare alleen-lezenroute /t/<slug> met live stand, rondeschema en spelersfilter dat geen onderscheid maakt tussen hoofdletters, kleine letters en accenten.",
          "16:9 club-tv-modus bij het huidige toernooi, zonder filter, met liveverbinding en ETag-terugval.",
        ],
      },
      "pl": {
        title: "Widok dla widzów i tryb TV klubu",
        items: [
          "Publiczna trasa tylko do odczytu /t/<slug> z klasyfikacją na żywo, harmonogramem rund i filtrem graczy bez rozróżniania wielkości liter i akcentów.",
          "Tryb TV 16:9 klubu przy bieżącym turnieju, bez filtra, z połączeniem na żywo i awaryjnym odpytywaniem ETag.",
        ],
      },
      "ru": {
        title: "Экран для зрителей и режим клубного ТВ",
        items: [
          "Публичный маршрут только для чтения /t/<slug> с таблицей в реальном времени, расписанием раундов и фильтром игроков без учёта регистра и диакритики.",
          "Режим клубного ТВ 16:9 рядом с текущим турниром, без фильтра, с соединением в реальном времени и резервным опросом ETag.",
        ],
      },
      "sv": {
        title: "Åskådarvy och klubbens tv-läge",
        items: [
          "Publik skrivskyddad adress /t/<slug> med ställning i realtid, rondschema och spelarfilter som bortser från stora och små bokstäver och accenter.",
          "Klubbens tv-läge i 16:9 vid den aktuella turneringen, utan filter, med liveanslutning och ETag-reserv.",
        ],
      },
      "ht": {
        title: "Vi espektatè ak mòd TV klib la",
        items: [
          "Wout piblik pou lekti sèlman /t/<slug> ak klasman an dirèk, pwogram wonn yo ak filtè jwè ki pa fè diferans ant gwo lèt, ti lèt ak aksan.",
          "Mòd TV 16:9 klib la bò kote tounwa aktyèl la, san filtè, ak koneksyon an dirèk ak ETag kòm sekou.",
        ],
      },
    },
  },
  {
    id: "setup-live",
    version: "0.1.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Configuração do torneio e dia de jogos ao vivo",
        items: [
          "Interface mobile-first do organizador com cabeçalho compacto, idioma pt-BR/de, modelos, cartões de jogadores, lançamento de placar e classificação ao vivo.",
          "A interface segue o protótipo validado v0.9.12 em layout, cores e uso.",
        ],
      },
      "de": {
        title: "Turnier-Setup & Live-Spieltag",
        items: [
          "Mobile-first Organisator-Oberfläche mit kompaktem Header, Sprachwahl pt-BR/de, Vorlagen, Spielerkarten, Resultateingabe und Live-Tabelle.",
          "Oberfläche folgt dem validierten Prototyp v0.9.12 für Layout, Farben und Bedienung.",
        ],
      },
      "en": {
        title: "Tournament setup & live match day",
        items: [
          "Mobile-first organizer interface with compact header, language selection, templates, player cards, score entry and live standings.",
          "The interface follows the validated prototype v0.9.12 for layout, colors and operation.",
        ],
      },
      "es": {
        title: "Configuración del torneo y jornada en vivo",
        items: [
          "Interfaz del organizador pensada primero para el móvil, con encabezado compacto, selección de idioma, plantillas, tarjetas de jugadores, registro de resultados y clasificación en vivo.",
          "La interfaz sigue el prototipo validado v0.9.12 en diseño, colores y manejo.",
        ],
      },
      "fr": {
        title: "Configuration du tournoi et journée en direct",
        items: [
          "Interface organisateur mobile d'abord, avec en-tête compact, choix de la langue, modèles, cartes de joueurs, saisie des scores et classement en direct.",
          "L'interface suit le prototype validé v0.9.12 pour la mise en page, les couleurs et l'utilisation.",
        ],
      },
      "it": {
        title: "Configurazione del torneo e giornata live",
        items: [
          "Interfaccia organizzatore mobile-first con intestazione compatta, scelta della lingua, modelli, schede dei giocatori, inserimento dei risultati e classifica live.",
          "L'interfaccia segue il prototipo convalidato v0.9.12 per layout, colori e utilizzo.",
        ],
      },
      "nl": {
        title: "Toernooi-instelling en live speeldag",
        items: [
          "Mobile-first organisatorinterface met compacte kop, taalkeuze, sjablonen, spelerskaarten, score-invoer en live stand.",
          "De interface volgt het gevalideerde prototype v0.9.12 qua indeling, kleuren en bediening.",
        ],
      },
      "pl": {
        title: "Konfiguracja turnieju i dzień meczowy na żywo",
        items: [
          "Interfejs organizatora mobile-first z kompaktowym nagłówkiem, wyborem języka, szablonami, kartami graczy, wpisywaniem wyników i klasyfikacją na żywo.",
          "Interfejs odwzorowuje zweryfikowany prototyp v0.9.12 pod względem układu, kolorów i obsługi.",
        ],
      },
      "ru": {
        title: "Настройка турнира и игровой день в реальном времени",
        items: [
          "Интерфейс организатора, рассчитанный прежде всего на смартфон: компактная шапка, выбор языка, шаблоны, карточки игроков, ввод счёта и таблица в реальном времени.",
          "Интерфейс повторяет проверенный прототип v0.9.12 по компоновке, цветам и управлению.",
        ],
      },
      "sv": {
        title: "Turneringsinställning och livespeldag",
        items: [
          "Mobilanpassat organisatörsgränssnitt med kompakt sidhuvud, språkval, mallar, spelarkort, resultatinmatning och ställning i realtid.",
          "Gränssnittet följer den validerade prototypen v0.9.12 vad gäller layout, färger och användning.",
        ],
      },
      "ht": {
        title: "Konfigirasyon tounwa ak jou match an dirèk",
        items: [
          "Entèfas òganizatè ki fèt pou telefòn an premye, ak yon antèt konpak, chwa lang, modèl, kat jwè, antre eskò ak klasman an dirèk.",
          "Entèfas la swiv pwototip valide v0.9.12 la pou dispozisyon, koulè ak itilizasyon.",
        ],
      },
    },
  },
  {
    id: "engine",
    version: "0.1.0",
    date: "25.12.2026",
    kind: "feature",
    text: {
      "pt-BR": {
        title: "Motor Americano e Mexicano",
        items: [
          "Motor TypeScript puro para Americano (padrão em duplas, individual, misto) e Mexicano com seis opções de pareamento, placar flexível, inscrição tardia e compensação de pausa.",
        ],
      },
      "de": {
        title: "Americano- & Mexicano-Engine",
        items: [
          "Reine TypeScript-Engine für Americano (Team-Standard, Einzel, Mixed) und Mexicano mit sechs Paarungsoptionen, flexiblem Scoring, Nachzüglern und Pausenausgleich.",
        ],
      },
      "en": {
        title: "Americano & Mexicano engine",
        items: [
          "Pure TypeScript engine for Americano (team default, individual, mixed) and Mexicano with six pairing options, flexible scoring, late entries and break compensation.",
        ],
      },
      "es": {
        title: "Motor Americano y Mexicano",
        items: [
          "Motor en TypeScript puro para Americano (por equipos por defecto, individual, mixto) y Mexicano con seis opciones de emparejamiento, puntuación flexible, llegadas tardías y compensación de descansos.",
        ],
      },
      "fr": {
        title: "Moteur Americano et Mexicano",
        items: [
          "Moteur en TypeScript pur pour l'Americano (par équipes par défaut, individuel, mixte) et le Mexicano avec six options d'appariement, un score flexible, les arrivées tardives et la compensation des pauses.",
        ],
      },
      "it": {
        title: "Motore Americano e Mexicano",
        items: [
          "Motore in TypeScript puro per Americano (a squadre predefinito, individuale, misto) e Mexicano con sei opzioni di abbinamento, punteggio flessibile, arrivi tardivi e compensazione delle pause.",
        ],
      },
      "nl": {
        title: "Americano- en Mexicano-engine",
        items: [
          "Pure TypeScript-engine voor Americano (teams standaard, individueel, gemengd) en Mexicano met zes koppelingsopties, flexibele score, laatkomers en pauzecompensatie.",
        ],
      },
      "pl": {
        title: "Silnik Americano i Mexicano",
        items: [
          "Silnik w czystym TypeScripcie dla Americano (domyślnie drużynowy, indywidualny, mieszany) i Mexicano z sześcioma opcjami doboru par, elastyczną punktacją, spóźnionymi graczami i wyrównaniem pauz.",
        ],
      },
      "ru": {
        title: "Движок Americano и Mexicano",
        items: [
          "Движок на чистом TypeScript для Americano (по умолчанию командный, индивидуальный, смешанный) и Mexicano с шестью вариантами составления пар, гибким подсчётом очков, опоздавшими игроками и компенсацией пауз.",
        ],
      },
      "sv": {
        title: "Motor för Americano och Mexicano",
        items: [
          "Motor i ren TypeScript för Americano (lag som standard, individuell, mixed) och Mexicano med sex parningsalternativ, flexibel poängräkning, senkomna spelare och kompensation för pauser.",
        ],
      },
      "ht": {
        title: "Motè Americano ak Mexicano",
        items: [
          "Motè an TypeScript pi pou Americano (an ekip pa defo, endividyèl, miks) ak Mexicano ak sis opsyon pou fè pè, nòt fleksib, jwè ki rive an reta ak konpansasyon poz.",
        ],
      },
    },
  },
  {
    id: "bootstrap",
    version: "0.1.0",
    date: "25.12.2026",
    kind: "tech",
    text: {
      "pt-BR": {
        title: "Base do repositório e cabeçalhos de segurança",
        items: [
          "Repositório público com Rsbuild, React 19, TypeScript, base Cloudflare Pages/D1, /api/health e cabeçalhos de segurança.",
        ],
      },
      "de": {
        title: "Repository-Grundlage & Sicherheitsheader",
        items: [
          "Öffentliches Repository mit Rsbuild, React 19, TypeScript, Cloudflare Pages/D1-Grundlage, /api/health und Sicherheitsheadern.",
        ],
      },
      "en": {
        title: "Repository foundation & security headers",
        items: [
          "Public repository with Rsbuild, React 19, TypeScript, Cloudflare Pages/D1 foundation, /api/health and security headers.",
        ],
      },
      "es": {
        title: "Base del repositorio y cabeceras de seguridad",
        items: [
          "Repositorio público con Rsbuild, React 19, TypeScript, base de Cloudflare Pages/D1, /api/health y cabeceras de seguridad.",
        ],
      },
      "fr": {
        title: "Base du dépôt et en-têtes de sécurité",
        items: [
          "Dépôt public avec Rsbuild, React 19, TypeScript, base Cloudflare Pages/D1, /api/health et en-têtes de sécurité.",
        ],
      },
      "it": {
        title: "Base del repository e header di sicurezza",
        items: [
          "Repository pubblico con Rsbuild, React 19, TypeScript, base Cloudflare Pages/D1, /api/health e header di sicurezza.",
        ],
      },
      "nl": {
        title: "Basis van de repository en beveiligingsheaders",
        items: [
          "Openbare repository met Rsbuild, React 19, TypeScript, basis voor Cloudflare Pages/D1, /api/health en beveiligingsheaders.",
        ],
      },
      "pl": {
        title: "Podstawa repozytorium i nagłówki bezpieczeństwa",
        items: [
          "Publiczne repozytorium z Rsbuild, React 19, TypeScript, podstawą Cloudflare Pages/D1, /api/health i nagłówkami bezpieczeństwa.",
        ],
      },
      "ru": {
        title: "Основа репозитория и заголовки безопасности",
        items: [
          "Публичный репозиторий с Rsbuild, React 19, TypeScript, основой Cloudflare Pages/D1, /api/health и заголовками безопасности.",
        ],
      },
      "sv": {
        title: "Grund för kodförrådet och säkerhetsrubriker",
        items: [
          "Publikt kodförråd med Rsbuild, React 19, TypeScript, grund för Cloudflare Pages/D1, /api/health och säkerhetsrubriker.",
        ],
      },
      "ht": {
        title: "Baz depo a ak antèt sekirite",
        items: [
          "Depo piblik ak Rsbuild, React 19, TypeScript, baz Cloudflare Pages/D1, /api/health ak antèt sekirite.",
        ],
      },
    },
  },
];

/** Title and items of a changelog entry in the active language. */
export function changelogText(entry: ChangelogEntry, locale: Locale): ChangelogText {
  return entry.text[locale] ?? entry.text.en;
}
