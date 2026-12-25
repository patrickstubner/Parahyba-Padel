export type Locale = 'pt-BR' | 'de';

export interface CopyBundle {
  languageLabel: string;
  versionLabel: string;
  clubKicker: string;
  headerSetup: string;
  headerOverview: string;
  menuLabel: string;
  menuOrganizer: string;
  openMenu: string;
  closeMenu: string;
  newTournament: string;
  newTournamentDetail: string;
  tournamentsNav: string;
  tournamentsNavDetail: string;
  tvMode: string;
  tvModeDetail: string;
  inviteOrganizer: string;
  inviteOrganizerDetail: string;
  systemStatus: string;
  systemStatusDetail: string;
  installApp: string;
  installAppDetail: string;
  comingSoon: string;
  currentOpen: string;
  currentRunning: string;
  currentRecent: string;
  openTournament: string;
  setupTitle: string;
  participantsTitle: string;
  courtWord: string;
  courtsWord: string;
  tournamentName: string;
  dateCalendar: string;
  startTime: string;
  endTimeOptional: string;
  planned: string;
  formatLabel: string;
  americanoFixed: string;
  mexicanoDynamic: string;
  americanoVariant: string;
  teamAmericano: string;
  individualAmericano: string;
  mixedAmericano: string;
  mexicanoFormats: string;
  algoClassic: string;
  algoRotation: string;
  algoSwiss: string;
  algoElo: string;
  algoSuper8: string;
  algoRei: string;
  scoreUnitLabel: string;
  gamesDefault: string;
  points: string;
  totalMode: string;
  targetMode: string;
  targetValue: string;
  scoreNoteTotal: string;
  scoreNoteTarget: string;
  groupsLabel: string;
  groupActive: string;
  groupName: string;
  removeGroup: string;
  newGroup: string;
  newGroupName: string;
  addGroup: string;
  openGroupsHint: string;
  groupedHint: string;
  courtsLabel: string;
  courtRange: string;
  courtName: string;
  livestreamPlaceholder: string;
  livestreamInvalid: string;
  courtPriorities: string;
  courtPriorityHint: string;
  prioNone: string;
  prioAuto: string;
  minPlayers: string;
  maxPlayers: string;
  playerName: string;
  addPlayer: string;
  scanPhoto: string;
  scanSoon: string;
  prepareTournament: string;
  startTournament: string;
  settingsPlayers: string;
  nextRound: string;
  randomRound: string;
  moreActions: string;
  lateJoin: string;
  finishTournament: string;
  firstMatches: string;
  currentMatches: string;
  lastMatches: string;
  roundLabel: string;
  liveTable: string;
  startTable: string;
  finalTable: string;
  liveTables: string;
  startTables: string;
  finalTables: string;
  perGroup: string;
  allGroups: string;
  allFilter: string;
  player: string;
  team: string;
  wins: string;
  draws: string;
  losses: string;
  played: string;
  winsShort: string;
  drawsShort: string;
  lossesShort: string;
  playedShort: string;
  phaseUpcoming: string;
  phaseLive: string;
  phaseFinished: string;
  resultsLocked: string;
  shareLink: string;
  linkCopied: string;
  blockCourts: string;
  blockCourtsHint: string;
  courtBlocked: string;
  courtBlockedNotice: string;
  courtWaiting: string;
  moveCourt: string;
  moveTo: string;
  afterMatch: string;
  noOtherCourt: string;
  keepOneCourt: string;
  scoreHintTotal: string;
  scoreHintTarget: string;
  swapSides: string;
  swapScore: string;
  pickScore: string;
  lessFor: string;
  moreFor: string;
  scoreTeam: string;
  previewRound: string;
  pastRounds: string;
  allRoundsLocked: string;
  courtsLivestream: string;
  howWePlay: string;
  podium: string;
  reopenTournament: string;
  mexicanoLogic: string;
  appliesNextRound: string;
  eloHint: string;
  close: string;
  cancel: string;
  movePlayer: string;
  moveUp: string;
  moveDown: string;
  positionInGroup: string;
  currentGroup: string;
  dragHint: string;
  dropHere: string;
  newBadge: string;
  newLegend: string;
  ok: string;
  playersWord: string;
  playerWord: string;
  templateChoose: string;
  templateSave: string;
  templateDelete: string;
  templateName: string;
  templateOverwrite: string;
  templateSaveHint: string;
  templateNameExists: string;
  templateDeleteAsk: string;
  templateDeleteYes: string;
  mergeTitle: string;
  mergeSmall: string;
  mergeAll: string;
  mergeName: string;
  mergeAllHint: string;
  mergeStart: string;
  mergeSelected: string;
  mergeNeedTwo: string;
  mergeNeedPlayers: string;
  mergeWithoutOne: string;
  mergeWithoutMany: string;
  startNeedFour: string;
  minGreaterMax: string;
  minNotReached: string;
  maxExceeded: string;
  maxReachedHint: string;
  super8NeedEight: string;
  evenTeams: string;
  needPlayers: string;
  errorGeneric: string;
  overwriteWarning: string;
  confirmOverwrite: string;
  cancelOverwrite: string;
  lateJoinBlocked: string;
  mergeFailed: string;
  offlinePending: string;
  langSoonToast: string;
  coOrganizers: string;
  coOrganizersSoon: string;
  maxRounds: string;
  allRounds: string;
  fullRound: string;
  partialPlan: string;
  oddPlayers: string;
  noPartner: string;
  fixedPairs: string;
  poolA: string;
  poolB: string;
  poolToggleHint: string;
  mixedMin: string;
  mixedUneven: string;
  groupSmaller: string;
  groupDone: string;
  groupWaitingCourt: string;
  groupStartRound: string;
  groupNextRound: string;
  oneMatchOpen: string;
  matchesOpen: string;
  groupTooSmall: string;
  noFreeCourt: string;
  randomBadge: string;
  liveShort: string;
  reiBadge: string;
  compensationLegend: string;
  vs: string;
  chooseTemplate: string;
  gamesUnit: string;
  totalPrefix: string;
  untilPrefix: string;
  toWin: string;
  playersRegistered: string;
  ofPlayers: string;
  freeSlots: string;
  untilMinimum: string;
  maxReached: string;
  maxExceededShort: string;
  stillNeed: string;
  untilMinOf: string;
  morePlayersThan: string;
  maxOfPlayers: string;
  reached: string;
  minGreaterMaxHint: string;
  super8GroupNeed: string;
  ofExactlyEight: string;
  currently: string;
  lateAdded: string;
  fromNextRound: string;
  playerExists: string;
  needFourRemove: string;
  templateLoaded: string;
  playersUnchanged: string;
  templateSaved: string;
  templateOverwritten: string;
  templateDeleted: string;
  templateNeedName: string;
  groupExists: string;
  groupAdded: string;
  groupRemoved: string;
  movedTo: string;
  movedPos: string;
  courtFreed: string;
  courtClosedToast: string;
  matchMoved: string;
  matchWaits: string;
  scoreSwapped: string;
  tournamentStarted: string;
  tournamentFinished: string;
  tournamentReopened: string;
  roundGenerated: string;
  randomMixed: string;
  noActiveTournament: string;
  overviewSoon: string;
  readOnly: string;
  filterPlayer: string;
  filterPlayerPlaceholder: string;
  filterClear: string;
  filterOneMatch: string;
  filterManyMatches: string;
  filterForPrefix: string;
  filterEmptyPrefix: string;
  filterQuoteEnd: string;
  filterNameTitle: string;
  tvModeOpen: string;
  tvHeading: string;
  tvStandings: string;
  tvLiveMatches: string;
  tvNext: string;
  autoRefreshIn: string;
  autoRefreshEtag: string;
  autoRefreshPaused: string;
  autoRefreshOn: string;
  autoRefreshOff: string;
  against: string;
  spectatorNotFound: string;
  offlineNow: string;
  rankPos: string;
}

export const APP_VERSION = '0.1.0';

export const COPY: Record<Locale, CopyBundle> = {
  'pt-BR': {
    languageLabel: 'Idioma',
    versionLabel: 'Versão',
    clubKicker: 'PARAHYBA PADEL · JOÃO PESSOA',
    headerSetup: 'Novo torneio',
    headerOverview: 'Torneios',
    menuLabel: 'MENU',
    menuOrganizer: 'ORGANIZADOR',
    openMenu: 'Abrir menu',
    closeMenu: 'Fechar menu',
    newTournament: 'Criar novo torneio',
    newTournamentDetail: 'Nome, data, horários, formato, participantes',
    tournamentsNav: 'Torneios',
    tournamentsNavDetail: 'Visão geral e torneios do clube já jogados',
    tvMode: 'Modo TV',
    tvModeDetail: 'Tela cheia para monitor ou projetor do clube',
    inviteOrganizer: 'Convidar organizador',
    inviteOrganizerDetail: 'Link único ou código QR para co-organizadores',
    systemStatus: 'Estado do sistema / Limites',
    systemStatusDetail: 'Limites gratuitos: armazenamento, consultas, requisições, fotos',
    installApp: 'Instalar app',
    installAppDetail: 'Adicionar à tela inicial',
    comingSoon: 'Em breve',
    currentOpen: 'Atual · Inscrições abertas',
    currentRunning: 'Atual · Em andamento',
    currentRecent: 'Encerrado recentemente',
    openTournament: 'Abrir torneio',
    setupTitle: 'CONFIGURAR TORNEIO',
    participantsTitle: 'PARTICIPANTES',
    courtWord: 'QUADRA',
    courtsWord: 'QUADRAS',
    tournamentName: 'Nome do torneio',
    dateCalendar: 'Data (calendário)',
    startTime: 'Hora de início',
    endTimeOptional: 'Hora de término (opcional)',
    planned: 'Programado: ',
    formatLabel: 'Formato do torneio',
    americanoFixed: 'Americano (tabela fixa)',
    mexicanoDynamic: 'Mexicano (dinâmico)',
    americanoVariant: 'Variante Americano',
    teamAmericano: 'Team-Americano',
    individualAmericano: 'Americano individual',
    mixedAmericano: 'Misto / 2 Potes',
    mexicanoFormats: 'Formatos e lógica',
    algoClassic: 'Clássico',
    algoRotation: 'Rotação de duplas',
    algoSwiss: 'Misto suíço',
    algoElo: 'Rating Elo',
    algoSuper8: 'Super 8',
    algoRei: 'Rei da Quadra',
    scoreUnitLabel: 'Forma de contagem',
    gamesDefault: 'Games (padrão)',
    points: 'Pontos',
    totalMode: 'Total',
    targetMode: 'Até X para vencer',
    targetValue: 'Valor alvo',
    scoreNoteTotal: 'As duas duplas jogam juntas exatamente ',
    scoreNoteTarget: 'Vence quem chegar primeiro a ',
    groupsLabel: 'Grupos (opcional)',
    groupActive: ' ativo',
    groupName: 'Nome do grupo ',
    removeGroup: 'Remover grupo: ',
    newGroup: 'Novo grupo',
    newGroupName: 'Nome do novo grupo',
    addGroup: '+ Grupo',
    openGroupsHint: 'Sem grupos, todos jogam juntos.',
    groupedHint: 'Somente dentro do grupo, uma classificação por grupo. ',
    courtsLabel: 'Quadras',
    courtRange: '1 a 8 quadras',
    courtName: 'Nome da quadra ',
    livestreamPlaceholder: 'Link da transmissão ao vivo (opcional) · https://youtube.com/live/...',
    livestreamInvalid: 'Somente links https:// são exibidos.',
    courtPriorities: 'Prioridades de quadra por grupo (opcional)',
    courtPriorityHint:
      'Se um grupo tiver mais jogos, pode usar uma quadra de prioridade 2 livre de um grupo com menos jogos.',
    prioNone: 'nenhuma',
    prioAuto: 'automática',
    minPlayers: 'Mín. de jogadores (opcional)',
    maxPlayers: 'Máx. de jogadores (opcional)',
    playerName: 'Digite o nome do jogador',
    addPlayer: '+ Adicionar',
    scanPhoto: 'Print / foto',
    scanSoon: 'A leitura de print / foto chega em breve.',
    prepareTournament: 'Preparar torneio (rodada 1)',
    startTournament: 'Iniciar torneio',
    settingsPlayers: 'Configurações e jogadores',
    nextRound: 'Próxima rodada',
    randomRound: 'Rodada aleatória',
    moreActions: 'Mais ações',
    lateJoin: 'Inscrição tardia',
    finishTournament: 'Encerrar torneio',
    firstMatches: 'PRIMEIROS JOGOS',
    currentMatches: 'JOGOS ATUAIS',
    lastMatches: 'ÚLTIMOS JOGOS',
    roundLabel: 'RODADA',
    liveTable: 'CLASSIFICAÇÃO AO VIVO',
    startTable: 'CLASSIFICAÇÃO (INÍCIO)',
    finalTable: 'CLASSIFICAÇÃO FINAL',
    liveTables: 'CLASSIFICAÇÕES AO VIVO',
    startTables: 'CLASSIFICAÇÕES (INÍCIO)',
    finalTables: 'CLASSIFICAÇÕES FINAIS',
    perGroup: 'POR GRUPO',
    allGroups: 'Todos os grupos',
    allFilter: 'Todos',
    player: 'Jogador',
    team: 'Dupla',
    wins: 'Vitórias',
    draws: 'Empates',
    losses: 'Derrotas',
    played: 'Jogos disputados',
    winsShort: 'V',
    drawsShort: 'E',
    lossesShort: 'D',
    playedShort: 'J',
    phaseUpcoming: 'Antes do início',
    phaseLive: 'Em andamento',
    phaseFinished: 'Encerrado',
    resultsLocked: 'resultados bloqueados',
    shareLink: 'Compartilhar link',
    linkCopied: 'Link copiado!',
    blockCourts: 'Bloquear quadras (clima/chuva)',
    blockCourtsHint:
      'As quadras bloqueadas são puladas nas novas rodadas e quem ficou parado joga primeiro. Partidas abertas em quadra bloqueada podem ser movidas.',
    courtBlocked: 'bloqueada',
    courtBlockedNotice: 'Quadra bloqueada, mova a partida',
    courtWaiting: 'Aguarda ',
    moveCourt: 'Quadra',
    moveTo: 'Mover para',
    afterMatch: 'depois',
    noOtherCourt: 'Nenhuma outra quadra aberta.',
    keepOneCourt: 'Pelo menos uma quadra precisa ficar aberta.',
    scoreHintTotal: 'Digite o número ou use − / +. A dupla adversária é completada automaticamente até ',
    scoreHintTarget: 'Digite o número ou use − / +. As duas duplas separadamente, até ',
    swapSides: 'inverte os lados.',
    swapScore: 'Inverter placar',
    pickScore: 'Escolher placar',
    lessFor: 'Menos para a dupla ',
    moreFor: 'Mais para a dupla ',
    scoreTeam: 'Placar da dupla ',
    previewRound: 'Prévia da rodada',
    pastRounds: 'RODADAS ANTERIORES',
    allRoundsLocked: 'TODAS AS RODADAS E RESULTADOS',
    courtsLivestream: 'QUADRAS E TRANSMISSÃO',
    howWePlay: 'Como se joga aqui',
    podium: 'PÓDIO',
    reopenTournament: 'Reabrir torneio (correção)',
    mexicanoLogic: 'Lógica Mexicano',
    appliesNextRound: 'vale a partir da próxima rodada',
    eloHint: 'O rating roda em segundo plano e pode ser visto na caixa de informação.',
    close: 'Fechar',
    cancel: 'Cancelar',
    movePlayer: ' mover',
    moveUp: '↑ Para cima',
    moveDown: '↓ Para baixo',
    positionInGroup: 'Posição no grupo',
    currentGroup: '✓ atual',
    dragHint: 'Arraste para mover',
    dropHere: 'Arraste jogadores para cá',
    newBadge: 'NOVO',
    newLegend: 'Marcado em azul = recém-adicionado. Arraste ou toque para mover.',
    ok: 'OK',
    playersWord: 'jogadores',
    playerWord: 'jogador',
    templateChoose: 'Escolher modelo …',
    templateSave: 'Salvar',
    templateDelete: 'Excluir',
    templateName: 'Nome do modelo',
    templateOverwrite: 'Substituir',
    templateSaveHint: 'Salva todas as configurações sem os jogadores.',
    templateNameExists: 'Esse nome já existe: salvar substitui o modelo.',
    templateDeleteAsk: 'Excluir modelo «',
    templateDeleteYes: 'Sim, excluir',
    mergeTitle: 'Poucos jogadores no grupo',
    mergeSmall: 'Com menos de 4 jogadores: ',
    mergeAll: 'Selecionar todos os grupos',
    mergeName: 'Nome do grupo unido',
    mergeAllHint: 'Todos jogam juntos sem divisão em grupos (uma rodada e uma classificação comuns).',
    mergeStart: 'Unir e começar',
    mergeSelected: 'Unir selecionados',
    mergeNeedTwo: 'Selecione pelo menos 2 grupos.',
    mergeNeedPlayers: 'Faltam ',
    mergeWithoutOne: 'Começar sem o grupo ',
    mergeWithoutMany: 'Começar sem ',
    startNeedFour: 'No total são necessários pelo menos 4 jogadores, atualmente ',
    minGreaterMax: 'O mínimo de jogadores é maior que o máximo. Corrija os valores.',
    minNotReached: 'Mínimo de ',
    maxExceeded: 'Há mais jogadores cadastrados (',
    maxReachedHint: 'Aumente o máximo ou remova jogadores. O início e novas entradas estão bloqueados.',
    super8NeedEight: 'Super 8 exige exatamente 8 jogadores (para outro número, escolha Americano ou uma variante Mexicano).',
    evenTeams: 'Team-Americano exige um número par de jogadores.',
    needPlayers: 'São necessários pelo menos 4 jogadores.',
    errorGeneric: 'Não foi possível concluir esta ação.',
    overwriteWarning: 'Já existe um torneio ativo. Confirme para substituí-lo.',
    confirmOverwrite: 'Substituir torneio',
    cancelOverwrite: 'Manter torneio atual',
    lateJoinBlocked: 'Inscrições tardias bloqueadas no Super 8: ',
    mergeFailed: 'Não foi possível unir os grupos selecionados.',
    offlinePending: 'Offline · ',
    langSoonToast: 'Este idioma chegará em breve.',
    coOrganizers: 'OUTROS ORGANIZADORES',
    coOrganizersSoon: 'O convite de co-organizadores chega em breve.',
    maxRounds: 'Máx. rodadas (opcional)',
    allRounds: 'Todas',
    fullRound: 'Todos contra todos: ',
    partialPlan: 'Tabela parcial equilibrada: ',
    oddPlayers: 'Número ímpar de jogadores: duplas fixas precisam de número par. ',
    noPartner: ' está sem parceiro no momento.',
    fixedPairs: 'Duplas fixas (1+2, 3+4, …): ',
    poolA: 'Pote A: ',
    poolB: 'Pote B: ',
    poolToggleHint: 'Clique em A/B no jogador para trocar o pote',
    mixedMin: 'Pelo menos 2 jogadores por pote são necessários.',
    mixedUneven: 'Potes desiguais: no pote maior há pausas mais longas.',
    groupSmaller: 'Grupo bem menor',
    groupDone: 'concluídos',
    groupWaitingCourt: 'Aguardando quadra livre',
    groupStartRound: 'Iniciar rodada',
    groupNextRound: 'Próxima rodada',
    oneMatchOpen: 'Falta 1 jogo',
    matchesOpen: ' jogos',
    groupTooSmall: 'Menos de 4 jogadores: este grupo não joga agora.',
    noFreeCourt: 'Nenhuma quadra livre para este grupo.',
    randomBadge: 'Aleatória',
    liveShort: 'Ao vivo',
    reiBadge: 'Rei',
    compensationLegend: 'Compensação técnica por jogos a menos: ½ × ',
    vs: 'vs',
    chooseTemplate: 'Escolher modelo',
    gamesUnit: 'Games',
    totalPrefix: 'Total ',
    untilPrefix: 'Até ',
    toWin: ' para vencer',
    playersRegistered: ' jogadores cadastrados',
    ofPlayers: ' de ',
    freeSlots: ' vaga(s)',
    untilMinimum: ' para o mínimo',
    maxReached: ' · máximo atingido',
    maxExceededShort: ' · máximo excedido',
    stillNeed: ' · faltam ',
    untilMinOf: ' jogador(es) para o mínimo de ',
    morePlayersThan: 'Há mais jogadores cadastrados do que o máximo de ',
    maxOfPlayers: 'Máximo de ',
    reached: ' jogadores atingido.',
    minGreaterMaxHint: 'O mínimo de jogadores é maior que o máximo.',
    super8GroupNeed: 'Super 8: cada grupo precisa de exatamente 8 jogadores. ',
    ofExactlyEight: ' de exatamente 8 jogadores',
    currently: 'Atualmente ',
    lateAdded: ' adicionado depois (0 ',
    fromNextRound: '). Entra a partir da próxima rodada.',
    playerExists: 'O jogador já está na lista.',
    needFourRemove: 'São necessários pelo menos 4 jogadores.',
    templateLoaded: 'Modelo carregado: ',
    playersUnchanged: ' (jogadores inalterados)',
    templateSaved: 'Modelo salvo: ',
    templateOverwritten: 'Modelo substituído: ',
    templateDeleted: 'Modelo excluído: ',
    templateNeedName: 'Digite um nome para o modelo.',
    groupExists: 'Esse grupo já existe.',
    groupAdded: '» adicionado.',
    groupRemoved: '» removido.',
    movedTo: ' movido para ',
    movedPos: ' movido para a posição ',
    courtFreed: ' liberada novamente. Fica disponível a partir da próxima rodada.',
    courtClosedToast: ' bloqueada (clima/chuva). As novas rodadas não a usam mais.',
    matchMoved: 'Partida movida para ',
    matchWaits: 'Partida aguarda ',
    scoreSwapped: 'Placar invertido.',
    tournamentStarted: 'Torneio iniciado. A rodada 1 está em andamento.',
    tournamentFinished: 'Torneio encerrado. Os resultados estão bloqueados.',
    tournamentReopened: 'Torneio reaberto.',
    roundGenerated: ' gerada.',
    randomMixed: ' sorteada aleatoriamente.',
    noActiveTournament: 'Nenhum torneio ativo nos últimos 7 dias.',
    overviewSoon: 'A visão geral de torneios chega em breve.',
    readOnly: 'somente leitura',
    filterPlayer: 'Filtrar jogador',
    filterPlayerPlaceholder: 'Filtrar jogador...',
    filterClear: 'Limpar',
    filterOneMatch: '1 jogo encontrado',
    filterManyMatches: ' jogos encontrados',
    filterForPrefix: ' para «',
    filterEmptyPrefix: 'Sem jogos para «',
    filterQuoteEnd: '»',
    filterNameTitle: 'Mostrar apenas jogos de ',
    tvModeOpen: 'Abrir modo TV',
    tvHeading: 'MODO TV',
    tvStandings: 'CLASSIFICAÇÃO ATUAL',
    tvLiveMatches: 'JOGOS EM ANDAMENTO',
    tvNext: 'A SEGUIR',
    autoRefreshIn: 'Atualização automática em ',
    autoRefreshEtag: 's (ETag econômico)',
    autoRefreshPaused: 'Atualização automática pausada',
    autoRefreshOn: 'Atualização automática LIGADA',
    autoRefreshOff: 'Atualização automática DESLIGADA',
    against: 'contra',
    spectatorNotFound: 'Torneio não encontrado.',
    offlineNow: 'Offline',
    rankPos: 'POS.',
  },
  de: {
    languageLabel: 'Sprache',
    versionLabel: 'Version',
    clubKicker: 'PARAHYBA PADEL · JOÃO PESSOA',
    headerSetup: 'Neues Turnier',
    headerOverview: 'Turniere',
    menuLabel: 'MENÜ',
    menuOrganizer: 'ORGANISATOR',
    openMenu: 'Menü öffnen',
    closeMenu: 'Menü schliessen',
    newTournament: 'Neues Turnier erfassen',
    newTournamentDetail: 'Name, Datum, Zeiten, Format, Teilnehmer',
    tournamentsNav: 'Turniere',
    tournamentsNavDetail: 'Übersicht und bereits gespielte Club-Turniere',
    tvMode: 'TV-Modus',
    tvModeDetail: 'Vollbild für Club-Monitor oder Beamer',
    inviteOrganizer: 'Organisator einladen',
    inviteOrganizerDetail: 'Einmal-Link oder QR-Code für Co-Organisatoren',
    systemStatus: 'Systemstatus / Limits',
    systemStatusDetail: 'Gratis-Limits: Speicher, Abfragen, Requests, Fotos',
    installApp: 'App installieren',
    installAppDetail: 'Auf den Homescreen',
    comingSoon: 'Folgt später',
    currentOpen: 'Aktuell · Anmeldung offen',
    currentRunning: 'Aktuell · Läuft',
    currentRecent: 'Kürzlich abgeschlossen',
    openTournament: 'Turnier öffnen',
    setupTitle: 'TURNIER EINRICHTEN',
    participantsTitle: 'TEILNEHMER',
    courtWord: 'PLATZ',
    courtsWord: 'PLÄTZE',
    tournamentName: 'Turniername',
    dateCalendar: 'Datum (Kalender)',
    startTime: 'Startzeit (Uhrzeit)',
    endTimeOptional: 'Endzeit (optional)',
    planned: 'Geplant: ',
    formatLabel: 'Turnierformat',
    americanoFixed: 'Americano (fester Plan)',
    mexicanoDynamic: 'Mexicano (dynamisch)',
    americanoVariant: 'Americano-Variante',
    teamAmericano: 'Team-Americano',
    individualAmericano: 'Einzel-Americano',
    mixedAmericano: 'Mixed / 2-Topf',
    mexicanoFormats: 'Mexicano & Spezialformate',
    algoClassic: 'Klassisch',
    algoRotation: 'Partner-Rotation',
    algoSwiss: 'Schweizer Mix',
    algoElo: 'Rating-Elo',
    algoSuper8: 'Super 8',
    algoRei: 'Rei da Quadra',
    scoreUnitLabel: 'Zählweise',
    gamesDefault: 'Games (Standard)',
    points: 'Punkte',
    totalMode: 'Gesamtanzahl',
    targetMode: 'Gewinnzahl (bis X)',
    targetValue: 'Zielwert',
    scoreNoteTotal: 'Beide Teams spielen zusammen genau ',
    scoreNoteTarget: 'Es spielt, wer zuerst ',
    groupsLabel: 'Gruppen (optional)',
    groupActive: ' aktiv',
    groupName: 'Gruppenname ',
    removeGroup: 'Gruppe entfernen: ',
    newGroup: 'Neue Gruppe',
    newGroupName: 'Name der neuen Gruppe',
    addGroup: '+ Gruppe',
    openGroupsHint: 'Ohne Gruppen spielen alle zusammen.',
    groupedHint: 'Nur innerhalb der Gruppe, je Gruppe eine Tabelle. ',
    courtsLabel: 'Plätze (Quadras)',
    courtRange: '1 bis 8 Plätze',
    courtName: 'Name von Platz ',
    livestreamPlaceholder: 'Livestream-Link (optional) · https://youtube.com/live/...',
    livestreamInvalid: 'Nur https://-Links werden angezeigt.',
    courtPriorities: 'Platz-Prioritäten pro Gruppe (optional)',
    courtPriorityHint:
      'Hat eine Gruppe mehr Spiele, darf sie auf einen freien Prio-2-Platz einer Gruppe mit weniger Spielen ausweichen.',
    prioNone: 'keine',
    prioAuto: 'automatisch',
    minPlayers: 'Min. Spieler (optional)',
    maxPlayers: 'Max. Spieler (optional)',
    playerName: 'Spielername eingeben',
    addPlayer: '+ Hinzufügen',
    scanPhoto: 'Screenshot / Foto',
    scanSoon: 'Screenshot- und Foto-Import folgt später.',
    prepareTournament: 'Turnier vorbereiten (Runde 1)',
    startTournament: 'Turnier starten',
    settingsPlayers: 'Einstellungen & Spieler',
    nextRound: 'Nächste Runde',
    randomRound: 'Random-Runde',
    moreActions: 'Weitere Aktionen',
    lateJoin: 'Spieler nachmelden',
    finishTournament: 'Turnier abschliessen',
    firstMatches: 'ERSTE SPIELE',
    currentMatches: 'AKTUELLE SPIELE',
    lastMatches: 'LETZTE SPIELE',
    roundLabel: 'RUNDE',
    liveTable: 'LIVE-TABELLE',
    startTable: 'TABELLE (START)',
    finalTable: 'SCHLUSSTABELLE',
    liveTables: 'LIVE-TABELLEN',
    startTables: 'TABELLEN (START)',
    finalTables: 'SCHLUSSTABELLEN',
    perGroup: 'PRO GRUPPE',
    allGroups: 'Alle Gruppen',
    allFilter: 'Alle',
    player: 'Spieler',
    team: 'Team',
    wins: 'Siege',
    draws: 'Unentschieden',
    losses: 'Niederlagen',
    played: 'Gespielte Spiele',
    winsShort: 'S',
    drawsShort: 'U',
    lossesShort: 'N',
    playedShort: 'Sp.',
    phaseUpcoming: 'Vor dem Start',
    phaseLive: 'Läuft',
    phaseFinished: 'Abgeschlossen',
    resultsLocked: 'Resultate gesperrt',
    shareLink: 'Link teilen',
    linkCopied: 'Link kopiert!',
    blockCourts: 'Plätze sperren (Wetter/Regen)',
    blockCourtsHint:
      'Gesperrte Plätze werden in neuen Runden übersprungen, Pausierende kommen als Erste wieder dran. Offene Spiele auf einem gesperrten Platz lassen sich verlegen.',
    courtBlocked: 'gesperrt',
    courtBlockedNotice: 'Platz gesperrt, bitte verlegen',
    courtWaiting: 'Wartet auf ',
    moveCourt: 'Platz',
    moveTo: 'Verlegen auf',
    afterMatch: 'danach',
    noOtherCourt: 'Kein anderer Platz offen.',
    keepOneCourt: 'Mindestens ein Platz muss offen bleiben.',
    scoreHintTotal: 'Zahl eintippen oder − / + nutzen. Das Gegnerteam wird automatisch auf ',
    scoreHintTarget: 'Zahl eintippen oder − / + nutzen. Beide Teams unabhängig, bis ',
    swapSides: 'tauscht die Seiten.',
    swapScore: 'Resultat tauschen',
    pickScore: 'Resultat wählen',
    lessFor: 'Weniger für Team ',
    moreFor: 'Mehr für Team ',
    scoreTeam: 'Resultat Team ',
    previewRound: 'Vorschau Runde',
    pastRounds: 'BISHERIGE RUNDEN',
    allRoundsLocked: 'ALLE RUNDEN & RESULTATE',
    courtsLivestream: 'PLÄTZE & LIVESTREAM',
    howWePlay: 'So wird hier gespielt',
    podium: 'PODIUM',
    reopenTournament: 'Turnier wieder öffnen (Korrektur)',
    mexicanoLogic: 'Mexicano-Logik',
    appliesNextRound: 'gilt ab der nächsten Runde',
    eloHint: 'Das Rating läuft im Hintergrund und ist in der Info-Box sichtbar.',
    close: 'Schliessen',
    cancel: 'Abbrechen',
    movePlayer: ' verschieben',
    moveUp: '↑ Nach oben',
    moveDown: '↓ Nach unten',
    positionInGroup: 'Position in Gruppe',
    currentGroup: '✓ aktuell',
    dragHint: 'Zum Verschieben ziehen',
    dropHere: 'Spieler hierher ziehen',
    newBadge: 'NEU',
    newLegend: 'Blau markiert = neu hinzugefügt. Zum Verschieben ziehen oder antippen und Zielgruppe wählen.',
    ok: 'OK',
    playersWord: 'Spieler',
    playerWord: 'Spieler',
    templateChoose: 'Vorlage wählen …',
    templateSave: 'Speichern',
    templateDelete: 'Löschen',
    templateName: 'Name der Vorlage',
    templateOverwrite: 'Überschreiben',
    templateSaveHint: 'Speichert alle Einstellungen ohne Spieler.',
    templateNameExists: 'Dieser Name existiert schon: Speichern überschreibt die Vorlage.',
    templateDeleteAsk: 'Vorlage «',
    templateDeleteYes: 'Ja, löschen',
    mergeTitle: 'Zu wenige Spieler in Gruppe',
    mergeSmall: 'Unter 4 Spielern: ',
    mergeAll: 'Alle Gruppen wählen',
    mergeName: 'Name der zusammengelegten Gruppe',
    mergeAllHint: 'Alle spielen zusammen ohne Gruppenaufteilung (eine gemeinsame Turnierrunde und Tabelle).',
    mergeStart: 'Zusammenlegen & starten',
    mergeSelected: 'Ausgewählte zusammenlegen',
    mergeNeedTwo: 'Mindestens 2 Gruppen wählen.',
    mergeNeedPlayers: 'Noch ',
    mergeWithoutOne: 'Ohne Gruppe ',
    mergeWithoutMany: 'Ohne ',
    startNeedFour: 'Insgesamt mindestens 4 Spieler nötig, aktuell ',
    minGreaterMax: 'Min. Spieler ist grösser als Max. Spieler. Bitte Angaben korrigieren.',
    minNotReached: 'Minimum von ',
    maxExceeded: 'Es sind mehr Spieler eingetragen (',
    maxReachedHint: 'Bitte Maximum erhöhen oder Spieler entfernen. Start und weitere Zugänge sind gesperrt.',
    super8NeedEight:
      'Super 8 benötigt genau 8 Spieler (für andere Zahlen bitte Americano oder eine Mexicano-Variante wählen).',
    evenTeams: 'Team-Americano braucht eine gerade Spielerzahl.',
    needPlayers: 'Mindestens 4 Spieler erforderlich.',
    errorGeneric: 'Diese Aktion konnte nicht ausgeführt werden.',
    overwriteWarning: 'Es gibt bereits ein aktives Turnier. Bestätige, um es zu ersetzen.',
    confirmOverwrite: 'Turnier ersetzen',
    cancelOverwrite: 'Aktuelles Turnier behalten',
    lateJoinBlocked: 'Nachzügler sind bei Super 8 gesperrt: ',
    mergeFailed: 'Die ausgewählten Gruppen konnten nicht zusammengelegt werden.',
    offlinePending: 'Offline · ',
    langSoonToast: 'Diese Sprache folgt später.',
    coOrganizers: 'WEITERE ORGANISATOREN',
    coOrganizersSoon: 'Co-Organisatoren einladen folgt später.',
    maxRounds: 'Max. Runden (optional)',
    allRounds: 'Alle',
    fullRound: 'Vollrunde: ',
    partialPlan: 'Teilspielplan: ',
    oddPlayers: 'Ungerade Spielerzahl: Feste Paare brauchen eine gerade Anzahl. ',
    noPartner: ' hat aktuell keinen Partner.',
    fixedPairs: 'Feste Paare (1+2, 3+4, …): ',
    poolA: 'Topf A: ',
    poolB: 'Topf B: ',
    poolToggleHint: 'Klick auf A/B beim Spieler ändert den Topf',
    mixedMin: 'Mindestens 2 Spieler pro Topf nötig.',
    mixedUneven: 'Ungleiche Töpfe: Im grösseren Topf gibt es längere Pausen.',
    groupSmaller: 'Gruppe ist deutlich kleiner',
    groupDone: 'fertig',
    groupWaitingCourt: 'Wartet auf freien Platz',
    groupStartRound: 'Runde starten',
    groupNextRound: 'Nächste Runde',
    oneMatchOpen: 'Noch 1 Spiel offen',
    matchesOpen: ' Spiele offen',
    groupTooSmall: 'Weniger als 4 Spieler: diese Gruppe spielt gerade nicht.',
    noFreeCourt: 'Kein freier Platz für diese Gruppe.',
    randomBadge: 'Random',
    liveShort: 'Live',
    reiBadge: 'Rei',
    compensationLegend: 'Technischer Ausgleich für fehlende Spiele: ½ × ',
    vs: 'vs',
    chooseTemplate: 'Vorlage wählen',
    gamesUnit: 'Games',
    totalPrefix: 'Gesamt ',
    untilPrefix: 'Bis ',
    toWin: ' (Gewinnzahl)',
    playersRegistered: ' Spieler erfasst',
    ofPlayers: ' von ',
    freeSlots: ' frei',
    untilMinimum: ' bis Minimum',
    maxReached: ' · Maximum erreicht',
    maxExceededShort: ' · Maximum überschritten',
    stillNeed: ' · noch ',
    untilMinOf: ' Spieler bis zum Minimum von ',
    morePlayersThan: 'Es sind mehr Spieler eingetragen als das Maximum von ',
    maxOfPlayers: 'Maximum von ',
    reached: ' Spielern erreicht.',
    minGreaterMaxHint: 'Min. Spieler ist grösser als Max. Spieler.',
    super8GroupNeed: 'Super 8: Jede Gruppe braucht genau 8 Spieler. ',
    ofExactlyEight: ' von genau 8 Spielern',
    currently: 'Aktuell ',
    lateAdded: ' nachträglich hinzugefügt (0 ',
    fromNextRound: '). Wird ab der nächsten Runde eingeplant.',
    playerExists: 'Spieler ist bereits in der Liste.',
    needFourRemove: 'Mindestens 4 Spieler erforderlich.',
    templateLoaded: 'Vorlage geladen: ',
    playersUnchanged: ' (Spieler unverändert)',
    templateSaved: 'Vorlage gespeichert: ',
    templateOverwritten: 'Vorlage überschrieben: ',
    templateDeleted: 'Vorlage gelöscht: ',
    templateNeedName: 'Bitte einen Namen für die Vorlage eingeben.',
    groupExists: 'Diese Gruppe gibt es schon.',
    groupAdded: '» hinzugefügt.',
    groupRemoved: '» entfernt.',
    movedTo: ' nach ',
    movedPos: ' auf Position ',
    courtFreed: ' wieder freigegeben. Sie steht ab der nächsten Runde zur Verfügung.',
    courtClosedToast: ' gesperrt (Wetter/Regen). Neue Runden belegen sie nicht mehr.',
    matchMoved: 'Spiel auf ',
    matchWaits: 'Spiel wartet auf ',
    scoreSwapped: 'Resultat getauscht.',
    tournamentStarted: 'Turnier gestartet. Runde 1 läuft.',
    tournamentFinished: 'Turnier abgeschlossen. Resultate sind gesperrt.',
    tournamentReopened: 'Turnier wieder geöffnet.',
    roundGenerated: ' erzeugt.',
    randomMixed: ' zufällig gemischt.',
    noActiveTournament: 'Kein aktives Turnier in den letzten 7 Tagen.',
    overviewSoon: 'Die Turnierübersicht folgt später.',
    readOnly: 'nur lesen',
    filterPlayer: 'Teilnehmer filtern',
    filterPlayerPlaceholder: 'Teilnehmer filtern...',
    filterClear: 'Zurücksetzen',
    filterOneMatch: '1 Spiel gefunden',
    filterManyMatches: ' Spiele gefunden',
    filterForPrefix: ' für «',
    filterEmptyPrefix: 'Keine Spiele für «',
    filterQuoteEnd: '»',
    filterNameTitle: 'Nur Spiele von ',
    tvModeOpen: 'TV-Modus öffnen',
    tvHeading: 'TV-MODUS',
    tvStandings: 'AKTUELLER STAND',
    tvLiveMatches: 'LAUFENDE SPIELE',
    tvNext: 'ALS NÄCHSTES',
    autoRefreshIn: 'Auto-Refresh in ',
    autoRefreshEtag: 's (ETag sparsam)',
    autoRefreshPaused: 'Auto-Refresh pausiert',
    autoRefreshOn: 'Auto-Refresh EIN',
    autoRefreshOff: 'Auto-Refresh AUS',
    against: 'gegen',
    spectatorNotFound: 'Turnier nicht gefunden.',
    offlineNow: 'Offline',
    rankPos: 'RANG',
  },
};

export function isSupportedLocale(value: string): value is Locale {
  return value === 'pt-BR' || value === 'de';
}

export function collectCopyStrings(bundle: CopyBundle): string[] {
  return Object.values(bundle);
}

export function tx(locale: Locale, de: string, pt: string): string {
  return locale === 'pt-BR' ? pt : de;
}
