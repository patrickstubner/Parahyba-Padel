export type Locale = 'pt-BR' | 'de';

export interface CopyBundle {
  languageLabel: string;
  versionLabel: string;
  menuLabel: string;
  openMenu: string;
  closeMenu: string;
  setupNav: string;
  setupNavDetail: string;
  liveNav: string;
  liveNavDetail: string;
  standingsNav: string;
  standingsNavDetail: string;
  templatesNav: string;
  demoPreset: string;
  demoPresetDetail: string;
  currentOpen: string;
  currentRunning: string;
  currentRecent: string;
  openTournament: string;
  setupTitle: string;
  liveTitle: string;
  standingsTitle: string;
  tournamentName: string;
  eventDate: string;
  formatLabel: string;
  teamAmericano: string;
  individualAmericano: string;
  mixedAmericano: string;
  mexicano: string;
  mexicanoRanked: string;
  mexicanoRandom: string;
  mexicanoRematch: string;
  mexicanoBalanced: string;
  mexicanoCourtPriority: string;
  mexicanoSuper8: string;
  scoreUnitLabel: string;
  games: string;
  points: string;
  scoreModeLabel: string;
  targetMode: string;
  totalMode: string;
  targetValue: string;
  groupsLabel: string;
  openTournamentHint: string;
  groupedHint: string;
  addGroup: string;
  newGroup: string;
  groupName: string;
  removeGroup: string;
  courtsLabel: string;
  addCourt: string;
  removeCourt: string;
  courtName: string;
  livestreamUrl: string;
  livestreamInvalid: string;
  livestreamHint: string;
  courtPriority: string;
  courtPriorityHint: string;
  participants: string;
  playerName: string;
  addPlayer: string;
  removePlayer: string;
  movePlayer: string;
  moveUp: string;
  moveDown: string;
  moveToGroup: string;
  dragHandle: string;
  mixedPool: string;
  startTournament: string;
  nextRound: string;
  nextGroupRound: string;
  lateJoiner: string;
  addLateJoiner: string;
  mergeGroups: string;
  mergeSelected: string;
  swapScore: string;
  scoreFor: string;
  increaseScore: string;
  decreaseScore: string;
  rank: string;
  player: string;
  team: string;
  diff: string;
  wins: string;
  draws: string;
  losses: string;
  played: string;
  winsShort: string;
  drawsShort: string;
  lossesShort: string;
  playedShort: string;
  compensation: string;
  compensationLegend: string;
  sittingOut: string;
  roundLabel: string;
  vs: string;
  liveBadge: string;
  errorGeneric: string;
  needPlayers: string;
  super8NeedEight: string;
  evenTeams: string;
  savedOffline: string;
  templatesTitle: string;
  applyTemplate: string;
  noActiveTournament: string;
  finishHint: string;
  groupRound: string;
}

export const APP_VERSION = '0.1.0';

export const COPY: Record<Locale, CopyBundle> = {
  'pt-BR': {
    languageLabel: 'Idioma',
    versionLabel: 'Versao',
    menuLabel: 'Menu',
    openMenu: 'Abrir menu',
    closeMenu: 'Fechar menu',
    setupNav: 'Configurar torneio',
    setupNavDetail: 'Formato, grupos, quadras e participantes',
    liveNav: 'Dia do torneio',
    liveNavDetail: 'Rodadas, placares e proximas partidas',
    standingsNav: 'Classificacao',
    standingsNavDetail: 'Pontos, saldo e jogos disputados',
    templatesNav: 'Modelos',
    demoPreset: 'Demo em 1 toque',
    demoPresetDetail: 'Team-Americano com 8 jogadores, pronto para marcar',
    currentOpen: 'Atual · Inscricoes abertas',
    currentRunning: 'Atual · Em andamento',
    currentRecent: 'Encerrado recentemente',
    openTournament: 'Abrir torneio',
    setupTitle: 'Configurar torneio',
    liveTitle: 'Dia do torneio',
    standingsTitle: 'Classificacao ao vivo',
    tournamentName: 'Nome do torneio',
    eventDate: 'Data',
    formatLabel: 'Formato',
    teamAmericano: 'Team-Americano (duplas fixas)',
    individualAmericano: 'Americano individual',
    mixedAmericano: 'Americano misto',
    mexicano: 'Mexicano',
    mexicanoRanked: 'Classificado',
    mexicanoRandom: 'Aleatorio',
    mexicanoRematch: 'Evitar revanche',
    mexicanoBalanced: 'Equilibrado',
    mexicanoCourtPriority: 'Prioridade de quadra',
    mexicanoSuper8: 'Super 8 (8 jogadores)',
    scoreUnitLabel: 'Unidade',
    games: 'Games (padrao)',
    points: 'Pontos',
    scoreModeLabel: 'Contagem',
    targetMode: 'Ate X para vencer',
    totalMode: 'Total',
    targetValue: 'Valor alvo',
    groupsLabel: 'Grupos (opcional)',
    openTournamentHint: 'Sem grupos, todos jogam juntos.',
    groupedHint: 'Cada grupo joga e avanca de forma independente.',
    addGroup: 'Adicionar grupo',
    newGroup: 'Novo grupo',
    groupName: 'Nome do grupo',
    removeGroup: 'Remover grupo',
    courtsLabel: 'Quadras',
    addCourt: 'Adicionar quadra',
    removeCourt: 'Remover quadra',
    courtName: 'Nome da quadra',
    livestreamUrl: 'Link da transmissao (opcional, https://)',
    livestreamInvalid: 'Somente links https:// sao aceitos.',
    livestreamHint: 'Deixe em branco se nao houver transmissao.',
    courtPriority: 'Prioridade de quadra (opcional)',
    courtPriorityHint: 'Quadras com prioridade recebem as partidas mais fortes, sem rotacao forcada.',
    participants: 'Participantes',
    playerName: 'Nome do jogador',
    addPlayer: 'Adicionar jogador',
    removePlayer: 'Remover jogador',
    movePlayer: 'Mover jogador',
    moveUp: 'Mover para cima',
    moveDown: 'Mover para baixo',
    moveToGroup: 'Mover para o grupo',
    dragHandle: 'Arraste para mover',
    mixedPool: 'Pote',
    startTournament: 'Iniciar torneio',
    nextRound: 'Proxima rodada',
    nextGroupRound: 'Proxima rodada do grupo',
    lateJoiner: 'Jogador atrasado',
    addLateJoiner: 'Incluir a partir da proxima rodada',
    mergeGroups: 'Unir grupos',
    mergeSelected: 'Unir grupos selecionados',
    swapScore: 'Inverter placar',
    scoreFor: 'Placar de',
    increaseScore: 'Aumentar placar',
    decreaseScore: 'Diminuir placar',
    rank: 'Pos.',
    player: 'Jogador',
    team: 'Dupla',
    diff: 'Saldo',
    wins: 'Vitorias',
    draws: 'Empates',
    losses: 'Derrotas',
    played: 'Jogos',
    winsShort: 'V',
    drawsShort: 'E',
    lossesShort: 'D',
    playedShort: 'J',
    compensation: 'Compensacao',
    compensationLegend: 'Pontos entre parenteses incluem compensacao de folga do Mexicano.',
    sittingOut: 'De folga',
    roundLabel: 'Rodada',
    vs: 'vs',
    liveBadge: 'Ao vivo',
    errorGeneric: 'Nao foi possivel concluir esta acao.',
    needPlayers: 'Sao necessarios pelo menos 4 jogadores.',
    super8NeedEight: 'Super 8 exige exatamente 8 jogadores.',
    evenTeams: 'Team-Americano exige um numero par de jogadores.',
    savedOffline: 'Salvo neste aparelho. Funciona offline.',
    templatesTitle: 'Modelos de torneio',
    applyTemplate: 'Usar modelo',
    noActiveTournament: 'Nenhum torneio ativo nos ultimos 7 dias.',
    finishHint: 'Marque todos os placares da rodada para avancar.',
    groupRound: 'Rodada do grupo',
  },
  de: {
    languageLabel: 'Sprache',
    versionLabel: 'Version',
    menuLabel: 'Menue',
    openMenu: 'Menue oeffnen',
    closeMenu: 'Menue schliessen',
    setupNav: 'Turnier einrichten',
    setupNavDetail: 'Format, Gruppen, Plaetze und Teilnehmer',
    liveNav: 'Turniertag',
    liveNavDetail: 'Runden, Resultate und naechste Spiele',
    standingsNav: 'Rangliste',
    standingsNavDetail: 'Punkte, Differenz und gespielte Spiele',
    templatesNav: 'Vorlagen',
    demoPreset: 'Demo mit 1 Tipp',
    demoPresetDetail: 'Team-Americano mit 8 Spielern, sofort bereit zum Eintragen',
    currentOpen: 'Aktuell · Anmeldung offen',
    currentRunning: 'Aktuell · Laeuft',
    currentRecent: 'Kuerzlich abgeschlossen',
    openTournament: 'Turnier oeffnen',
    setupTitle: 'Turnier einrichten',
    liveTitle: 'Turniertag',
    standingsTitle: 'Live-Rangliste',
    tournamentName: 'Turniername',
    eventDate: 'Datum',
    formatLabel: 'Format',
    teamAmericano: 'Team-Americano (feste Paare)',
    individualAmericano: 'Einzel-Americano',
    mixedAmericano: 'Mixed-Americano',
    mexicano: 'Mexicano',
    mexicanoRanked: 'Klassisch nach Rang',
    mexicanoRandom: 'Zufaellig',
    mexicanoRematch: 'Revanche vermeiden',
    mexicanoBalanced: 'Ausgewogen',
    mexicanoCourtPriority: 'Platz-Prioritaet',
    mexicanoSuper8: 'Super 8 (8 Spieler)',
    scoreUnitLabel: 'Zaehlweise',
    games: 'Games (Standard)',
    points: 'Punkte',
    scoreModeLabel: 'Wertung',
    targetMode: 'Gewinnzahl (bis X)',
    totalMode: 'Gesamtanzahl',
    targetValue: 'Zielwert',
    groupsLabel: 'Gruppen (optional)',
    openTournamentHint: 'Ohne Gruppen spielen alle zusammen.',
    groupedHint: 'Jede Gruppe spielt und rueckt unabhaengig vor.',
    addGroup: 'Gruppe hinzufuegen',
    newGroup: 'Neue Gruppe',
    groupName: 'Gruppenname',
    removeGroup: 'Gruppe entfernen',
    courtsLabel: 'Plaetze',
    addCourt: 'Platz hinzufuegen',
    removeCourt: 'Platz entfernen',
    courtName: 'Platzname',
    livestreamUrl: 'Livestream-Link (optional, https://)',
    livestreamInvalid: 'Nur https://-Links werden akzeptiert.',
    livestreamHint: 'Leer lassen, wenn kein Livestream geplant ist.',
    courtPriority: 'Platz-Prioritaet (optional)',
    courtPriorityHint: 'Priorisierte Plaetze erhalten die staerksten Spiele, ohne Zwangsrotation.',
    participants: 'Teilnehmer',
    playerName: 'Spielername',
    addPlayer: 'Spieler hinzufuegen',
    removePlayer: 'Spieler entfernen',
    movePlayer: 'Spieler verschieben',
    moveUp: 'Nach oben',
    moveDown: 'Nach unten',
    moveToGroup: 'In Gruppe verschieben',
    dragHandle: 'Zum Verschieben ziehen',
    mixedPool: 'Topf',
    startTournament: 'Turnier starten',
    nextRound: 'Naechste Runde',
    nextGroupRound: 'Naechste Gruppenrunde',
    lateJoiner: 'Nachzuegler',
    addLateJoiner: 'Ab der naechsten Runde einplanen',
    mergeGroups: 'Gruppen zusammenlegen',
    mergeSelected: 'Ausgewaehlte Gruppen zusammenlegen',
    swapScore: 'Resultat tauschen',
    scoreFor: 'Resultat von',
    increaseScore: 'Resultat erhoehen',
    decreaseScore: 'Resultat verringern',
    rank: 'Rang',
    player: 'Spieler',
    team: 'Team',
    diff: 'Diff.',
    wins: 'Siege',
    draws: 'Unentschieden',
    losses: 'Niederlagen',
    played: 'Spiele',
    winsShort: 'S',
    drawsShort: 'U',
    lossesShort: 'N',
    playedShort: 'Sp.',
    compensation: 'Ausgleich',
    compensationLegend: 'Werte in Klammern enthalten den Mexicano-Ausgleich fuer aussetzende Spieler.',
    sittingOut: 'Setzt aus',
    roundLabel: 'Runde',
    vs: 'vs',
    liveBadge: 'Live',
    errorGeneric: 'Diese Aktion konnte nicht ausgefuehrt werden.',
    needPlayers: 'Mindestens 4 Spieler sind erforderlich.',
    super8NeedEight: 'Super 8 braucht genau 8 Spieler.',
    evenTeams: 'Team-Americano braucht eine gerade Spielerzahl.',
    savedOffline: 'Auf diesem Geraet gespeichert. Funktioniert offline.',
    templatesTitle: 'Turniervorlagen',
    applyTemplate: 'Vorlage verwenden',
    noActiveTournament: 'Kein aktives Turnier in den letzten 7 Tagen.',
    finishHint: 'Trage alle Resultate der Runde ein, um weiterzugehen.',
    groupRound: 'Gruppenrunde',
  },
};

export function isSupportedLocale(value: string): value is Locale {
  return value === 'pt-BR' || value === 'de';
}

export function collectCopyStrings(bundle: CopyBundle): string[] {
  return Object.values(bundle);
}
