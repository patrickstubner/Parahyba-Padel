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
  targetRequired: string;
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
  scanDialog: string;
  scanTitle: string;
  scanLateSuffix: string;
  scanHint: string;
  scanChoose: string;
  scanChosenImage: string;
  scanPreviewAlt: string;
  scanPreviewCaption: string;
  scanReading: string;
  scanFoundPrefix: string;
  scanFoundSuffix: string;
  scanRecognizedName: string;
  scanDup: string;
  scanNoise: string;
  scanApply: string;
  scanOther: string;
  scanNone: string;
  scanAddedOne: string;
  scanAddedMany: string;
  scanLateNote: string;
  scanSkipped: string;
  scanSelectAll: string;
  scanDeselectAll: string;
  scanPaste: string;
  scanPasteHint: string;
  scanPasteApply: string;
  scanPastedList: string;
  scanFileType: string;
  scanFileSize: string;
  scanOcrFailed: string;
  scanEmpty: string;
  scanGroup: string;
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
  tvShareLink: string;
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
  setupFixHint: string;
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
  lateScoreTitle: string;
  lateScoreBody: string;
  lateScoreCancel: string;
  lateScoreConfirm: string;
  editPastScore: string;
  savePastScore: string;
  cancelPastEdit: string;
  pastScoreSaved: string;
  pastScoreInvalid: string;
  recalcPromptTitle: string;
  recalcPromptBody: string;
  recalcNextRound: string;
  keepCurrentRound: string;
  roundRecalculated: string;
  roundKept: string;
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
  liveSyncLive: string;
  liveSyncReconnecting: string;
  liveSyncPolling: string;
  against: string;
  spectatorNotFound: string;
  offlineNow: string;
  onlineSynced: string;
  onlinePendingPrefix: string;
  offlinePendingPrefix: string;
  pendingSuffix: string;
  syncNow: string;
  rankPos: string;
  headerAppWide: string;
  headerAllVersions: string;
  versionsTitle: string;
  versionsPageTitle: string;
  versionsCurrentPrefix: string;
  versionsBack: string;
  versionsKindFeature: string;
  versionsKindTech: string;
  versionsOpen: string;
  versionsOpenAriaSuffix: string;
  sysPageTitle: string;
  sysPageLead: string;
  sysBack: string;
  sysLocalBadge: string;
  sysStand: string;
  sysLimit: string;
  sysReset: string;
  sysHintPrefix: string;
  sysNotMeasured: string;
  sysLevelGreen: string;
  sysLevelOrange: string;
  sysLevelRed: string;
  sysTrafficLegend: string;
  sysFooterNote: string;
  sysLocalTitle: string;
  sysLocalLabel: string;
  sysLocalLimit: string;
  sysLocalReset: string;
  sysLocalNote: string;
  sysLocalHint: string;
  sysD1StorageTitle: string;
  sysD1SizeLabel: string;
  sysD1SizeLimit: string;
  sysD1StorageReset: string;
  sysD1StorageNote: string;
  sysD1StorageHint: string;
  sysActionD1Storage: string;
  sysD1QueriesTitle: string;
  sysReadsSuffix: string;
  sysWritesSuffix: string;
  sysD1ReadsLimit: string;
  sysD1WritesLimit: string;
  sysD1QueriesNote: string;
  sysD1QueriesHint: string;
  sysActionD1Reads: string;
  sysActionD1Writes: string;
  sysWorkersTitle: string;
  sysWorkersLimit: string;
  sysWorkersNote: string;
  sysWorkersHint: string;
  sysActionWorkers: string;
  sysCloudinaryTitle: string;
  sysCloudinaryLimit: string;
  sysCloudinaryReset: string;
  sysCloudinaryNote: string;
  sysCloudinaryHint: string;

  invitePanelTitle: string;
  inviteHowTo: string;
  inviteNamePlaceholder: string;
  inviteNameAria: string;
  inviteNotePlaceholder: string;
  inviteNoteAria: string;
  inviteCreate: string;
  inviteOrganizersHeading: string;
  inviteOrganizersExtra: string;
  inviteQrShare: string;
  inviteRevoke: string;
  inviteNewLink: string;
  inviteStatusOpen: string;
  inviteStatusActive: string;
  inviteStatusRevoked: string;
  inviteStatusExpired: string;
  inviteMainRole: string;
  inviteCoRole: string;
  inviteCardTitle: string;
  inviteClose: string;
  inviteQrHint: string;
  inviteQrAria: string;
  inviteTtlBadge: string;
  invitePersonalLink: string;
  inviteWhatsApp: string;
  inviteMail: string;
  inviteCopy: string;
  inviteShareHint: string;
  inviteShareBody: string;
  inviteMailSubject: string;
  inviteNewLinkHint: string;
  inviteNeedName: string;
  inviteDuplicate: string;
  inviteCreated: string;
  inviteRevoked: string;
  inviteReplaced: string;
  inviteCopied: string;
  inviteCopyFail: string;
  inviteApiUnavailable: string;
  inviteNeedTournament: string;
  inviteConfirmTitle: string;
  inviteTournamentLabel: string;
  invitePersonLabel: string;
  inviteRoleLabel: string;
  invitePreviewHint: string;
  inviteActivate: string;
  inviteWatchOnly: string;
  inviteActivated: string;
  inviteActivatedBody: string;
  inviteGoTournament: string;
  inviteDeadUsed: string;
  inviteDeadRevoked: string;
  inviteAskNew: string;
  organizerAccess: string;
  organizerAccessDetail: string;
  organizerAccessBody: string;
  loggedInAs: string;
  logout: string;
  loggedOut: string;
  sysActionPhotos: string;
  overviewTitle: string;
  overviewAllTitle: string;
  overviewTestHint: string;
  overviewEmpty: string;
  overviewCreate: string;
  overviewCreateTest: string;
  overviewOpen: string;
  overviewOpenEdit: string;
  overviewViewResults: string;
  overviewDelete: string;
  overviewDeleteConfirm: string;
  overviewDeleteYes: string;
  overviewDeleteNo: string;
  overviewDeleted: string;
  overviewDeleteFailed: string;
  overviewOpened: string;
  overviewOpenedTest: string;
  overviewPlayers: string;
  overviewGroups: string;
  overviewFilterAll: string;
  overviewFilterClub: string;
  overviewFilterTest: string;
  overviewTestMode: string;
  overviewTestModeOn: string;
  overviewTestModeOff: string;
  statusDraft: string;
  statusLive: string;
  statusCompleted: string;
  statusArchived: string;
  testBadge: string;
  privateTestOption: string;
  privateTestBadge: string;
  testBannerTitle: string;
  testBannerDetail: string;
  testBannerBack: string;
  adminNav: string;
  adminNavDetail: string;
  adminTitle: string;
  adminLead: string;
  loginEmailLabel: string;
  loginPasswordLabel: string;
  loginShowPassword: string;
  loginHidePassword: string;
  headerSignedIn: string;
  adminLogin: string;
  adminLogout: string;
  adminLoginFailed: string;
  adminLoginLimited: string;
  adminUnavailable: string;
  adminLoggedIn: string;
  menuSignedIn: string;
  tournamentsNavAdminDetail: string;
  usersNav: string;
  usersNavDetail: string;
  usersTitle: string;
  usersLead: string;
  usersAddHeading: string;
  usersEmailLabel: string;
  usersNameLabel: string;
  usersRoleLabel: string;
  usersRoleOrganizer: string;
  usersRoleAdmin: string;
  usersCreate: string;
  usersListHeading: string;
  usersEmpty: string;
  usersStatusActive: string;
  usersStatusDisabled: string;
  usersStatusPending: string;
  usersResetLink: string;
  usersDisable: string;
  usersEnable: string;
  usersYou: string;
  usersSetupLinkTitle: string;
  usersResetLinkTitle: string;
  usersLinkExpiry: string;
  usersLinkClose: string;
  usersEmailExists: string;
  usersInvalidInput: string;
  usersCannotDisableSelf: string;
  usersAccountDisabled: string;
  usersActionFailed: string;
  usersLoadFailed: string;
  usersShareBody: string;
  usersMailSubject: string;
  usersBack: string;
  resetTitle: string;
  resetSetupTitle: string;
  resetLead: string;
  resetAccountLabel: string;
  resetNewPassword: string;
  resetConfirmPassword: string;
  resetSubmit: string;
  resetTooShort: string;
  resetMismatch: string;
  resetInvalid: string;
  resetLimited: string;
  resetFailed: string;
  resetSuccess: string;
  resetToLogin: string;
  photoGalleryTitle: string;
  photoGalleryOrganizerHint: string;
  photoGalleryPublicHint: string;
  photoAdd: string;
  photoLgpdTitle: string;
  photoLgpdNotice: string;
  photoNotConfigured: string;
  photoCompressHint: string;
  photoCompressed: string;
  photoMetaDateGps: string;
  photoMetaDate: string;
  photoMetaNone: string;
  photoProgress: string;
  photoUploaded: string;
  photoDeleted: string;
  photoEmpty: string;
  photoTaken: string;
  photoGpsHidden: string;
  photoGpsToggle: string;
  photoDelete: string;
  photoDeleteYes: string;
  photoCancel: string;
  photoDeleteConfirmOne: string;
  photoOpen: string;
  photoAlt: string;
  photoLightbox: string;
  photoClose: string;
  photoLoadFailed: string;
  photoLoading: string;
  photoErrType: string;
  photoErrTooLarge: string;
  photoErrDimensions: string;
  photoErrCompressed: string;
  photoErrRead: string;
  photoErrUnauthorized: string;
  photoErrRate: string;
  photoErrUpload: string;
  photoErrDelete: string;
  photoManageNav: string;
  photoManageNavDetail: string;
  photoManageTitle: string;
  photoManageIntro: string;
  photoManageEmpty: string;
  photoBackToStatus: string;
  photoSelectAll: string;
  photoSelectOne: string;
  photoItemLabel: string;
  photoCountLabel: string;
  photoDeleteSelected: string;
  photoSelected: string;
  photoDeleteConfirmMany: string;
  photoFreed: string;
  photoManageLink: string;
}

export { APP_VERSION } from './version.ts';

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
    targetRequired: 'Campo obrigatório: informe um valor alvo entre 1 e 99.',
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
    scanDialog: 'Importar jogadores por foto ou print',
    scanTitle: 'Escanear lista de jogadores',
    scanLateSuffix: ' (inscrição tardia)',
    scanHint:
      'Tire uma foto da lista de inscritos ou escolha um print do Gripo ou do WhatsApp. O reconhecimento acontece direto no navegador, a imagem não é enviada.',
    scanChoose: 'Escolher print ou foto',
    scanChosenImage: 'Imagem escolhida',
    scanPreviewAlt: 'Imagem enviada',
    scanPreviewCaption: 'Sua imagem enviada (prévia).',
    scanReading: 'Reconhecendo nomes...',
    scanFoundPrefix: 'Linhas encontradas: ',
    scanFoundSuffix: '. Confira, corrija e marque quem deve ser adicionado.',
    scanRecognizedName: 'Nome reconhecido',
    scanDup: 'Já está na lista',
    scanNoise: 'Não é nome de jogador',
    scanApply: 'Adicionar selecionados',
    scanOther: 'Escolher outra imagem',
    scanNone: 'Nenhum jogador novo selecionado.',
    scanAddedOne: ' jogador adicionado pelo escaneamento',
    scanAddedMany: ' jogadores adicionados pelo escaneamento',
    scanLateNote: '. Os novos jogadores entram a partir da próxima rodada.',
    scanSkipped: ' não adicionado(s): máximo de jogadores atingido.',
    scanSelectAll: 'Selecionar todos',
    scanDeselectAll: 'Desmarcar todos',
    scanPaste: 'Colar nomes',
    scanPasteHint: 'Cole um nome por linha se a leitura falhar ou se preferir colar a lista.',
    scanPasteApply: 'Conferir lista',
    scanPastedList: 'Lista colada',
    scanFileType: 'Escolha um arquivo de imagem (JPEG, PNG, WebP ou GIF).',
    scanFileSize: 'A imagem é grande demais. O limite é 10 MB.',
    scanOcrFailed: 'Não foi possível ler a imagem. Cole os nomes ou tente outra foto.',
    scanEmpty: 'Nenhum nome encontrado. Corrija a lista ou cole os nomes.',
    scanGroup: ' grupo',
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
    tvShareLink: 'Link da TV',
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
    setupFixHint: 'Ainda falta uma informação: ',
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
    lateScoreTitle: 'Alterar resultado após o dia do torneio?',
    lateScoreBody: 'O dia do torneio já passou. Tem certeza que deseja alterar este resultado?',
    lateScoreCancel: 'Cancelar',
    lateScoreConfirm: 'Sim, alterar',
    editPastScore: 'Editar placar',
    savePastScore: 'Salvar',
    cancelPastEdit: 'Cancelar',
    pastScoreSaved: 'Placar corrigido. A classificação foi atualizada.',
    pastScoreInvalid: 'Informe um placar válido antes de salvar.',
    recalcPromptTitle: 'Recalcular a próxima rodada?',
    recalcPromptBody: 'O placar corrigido mudou a classificação. A rodada atual ainda está 0 : 0 e não começou.',
    recalcNextRound: 'Recalcular próxima rodada',
    keepCurrentRound: 'Manter rodada atual',
    roundRecalculated: 'Próxima rodada recalculada com a classificação atualizada.',
    roundKept: 'Rodada atual mantida.',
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
    liveSyncLive: 'Ao vivo',
    liveSyncReconnecting: 'Reconectando',
    liveSyncPolling: 'Atualização periódica',
    against: 'contra',
    spectatorNotFound: 'Torneio não encontrado.',
    offlineNow: 'Offline',
    onlineSynced: 'Online · sincronizado',
    onlinePendingPrefix: 'Online · ',
    offlinePendingPrefix: 'Offline · ',
    pendingSuffix: ' pendente(s)',
    syncNow: 'Sincronizar agora',
    rankPos: 'POS.',
    headerAppWide: 'Vale para o app inteiro',
    headerAllVersions: 'Todas as versões do app',
    versionsTitle: 'Histórico de versões',
    versionsPageTitle: 'HISTÓRICO DE VERSÕES',
    versionsCurrentPrefix: 'Atual: Versão ',
    versionsBack: 'Voltar',
    versionsKindFeature: 'Novidade / alteração',
    versionsKindTech: 'Atualização técnica',
    versionsOpen: 'Abrir histórico de versões',
    versionsOpenAriaSuffix: ', abrir histórico de versões',
    sysPageTitle: 'ESTADO DO SISTEMA / LIMITES',
    sysPageLead: 'Vale para o app inteiro, todos os torneios, não apenas um torneio. Somente para organizadores conectados.',
    sysBack: 'Voltar ao torneio',
    sysLocalBadge: 'Dados locais',
    sysStand: 'Atual: ',
    sysLimit: 'Limite: ',
    sysReset: 'Reset: ',
    sysHintPrefix: 'Recomendação: ',
    sysNotMeasured: 'Ainda não medido',
    sysLevelGreen: 'Verde',
    sysLevelOrange: 'Laranja',
    sysLevelRed: 'Vermelho',
    sysTrafficLegend: 'Semáforo: verde abaixo de 60 %, laranja de 60 a 85 %, vermelho acima de 85 %',
    sysFooterNote: 'Atualizado: cache de 15 a 60 min (economiza requisições) · tokens de API somente no servidor (Worker)',
    sysLocalTitle: 'Armazenamento local do navegador',
    sysLocalLabel: 'Sessão e modelos neste aparelho',
    sysLocalLimit: 'cerca de 5 MB por origem',
    sysLocalReset: 'Sem reset diário (permanece até limpar os dados do site)',
    sysLocalNote: 'Medido neste navegador. Os limites do Cloudflare e do Cloudinary abaixo são valores de referência do plano gratuito.',
    sysLocalHint: 'Encerrar torneios antigos ou limpar modelos não usados neste aparelho.',
    sysD1StorageTitle: 'Cloudflare D1 Armazenamento (banco de dados)',
    sysD1SizeLabel: 'Tamanho do banco',
    sysD1SizeLimit: '500 MB por banco',
    sysD1StorageReset: 'Sem reset (permanente até excluir ou arquivar)',
    sysD1StorageNote: 'Limite da conta: 5 GB somando todos os bancos.',
    sysD1StorageHint: 'Arquivar dados de torneios antigos ou limpar dados detalhados.',
    sysActionD1Storage: 'Ver limites do D1 →',
    sysD1QueriesTitle: 'Cloudflare D1 Consultas por dia',
    sysReadsSuffix: ' leituras',
    sysWritesSuffix: ' gravações',
    sysD1ReadsLimit: '5 mi leituras / dia',
    sysD1WritesLimit: '100.000 gravações / dia',
    sysD1QueriesNote: 'Desde fev. 2025 é um limite rígido: depois disso as consultas falham até o reset.',
    sysD1QueriesHint: 'Aumentar o intervalo de atualização dos espectadores e ajustar o salvamento automático.',
    sysActionD1Reads: 'Limites do D1 (leituras) →',
    sysActionD1Writes: 'Limites do D1 (gravações) →',
    sysWorkersTitle: 'Cloudflare Workers Requisições / dia',
    sysWorkersLimit: '100.000 requisições / dia',
    sysWorkersNote: 'Páginas estáticas no Cloudflare Pages são ilimitadas.',
    sysWorkersHint: 'Aumentar a duração do cache e os intervalos de atualização automática.',
    sysActionWorkers: 'Limites dos Workers →',
    sysCloudinaryTitle: 'Cloudinary Free (fotos, 25 créditos / 30 dias)',
    sysCloudinaryLimit: '25 créditos / 30 dias',
    sysCloudinaryReset: 'Janela móvel de 30 dias (o dia mais antigo sai todo dia, sem reset fixo mensal)',
    sysCloudinaryNote: 'Limite flexível: as fotos não param de funcionar de imediato. A compressão automática em WebP no navegador antes do envio mantém o consumo de créditos baixo (~150 a 250 KB por foto).',
    sysCloudinaryHint: 'Excluir fotos antigas de torneios encerrados ou comprimir mais.',
    sysActionPhotos: 'Limites do Cloudinary →',
    invitePanelTitle: 'CONVIDAR ORGANIZADOR (LINK ÚNICO E CÓDIGO QR)',
    inviteHowTo: 'Como fazer: 1. Digite o nome e toque em «Criar link único». 2. No cartão, escolha «Enviar por WhatsApp», «Abrir no e-mail» ou «Copiar link», ou mostre o código QR no local. 3. A pessoa abre o link e toca em «Ativar acesso». Depois disso o link fica inválido.',
    inviteNamePlaceholder: 'Nome (obrigatório), ex.: Bia Santos',
    inviteNameAria: 'Nome do co-organizador (obrigatório)',
    inviteNotePlaceholder: 'E-mail / observação (opcional)',
    inviteNoteAria: 'E-mail ou observação (opcional)',
    inviteCreate: 'Criar link único',
    inviteOrganizersHeading: 'ORGANIZADORES',
    inviteOrganizersExtra: 'adicionais',
    inviteQrShare: 'QR / Compartilhar',
    inviteRevoke: 'Revogar',
    inviteNewLink: 'Novo link',
    inviteStatusOpen: 'Aberto',
    inviteStatusActive: 'Ativo',
    inviteStatusRevoked: 'Revogado',
    inviteStatusExpired: 'Expirado',
    inviteMainRole: 'Organizador principal',
    inviteCoRole: 'Co-organizador',
    inviteCardTitle: 'Link único e código QR para ',
    inviteClose: 'Fechar',
    inviteQrHint: 'Mostre para escanear no local. O celular abre o link único.',
    inviteQrAria: 'Código QR único para ',
    inviteTtlBadge: 'QR: válido por 15 min · Link: válido por 24 h',
    invitePersonalLink: 'Link único pessoal',
    inviteWhatsApp: 'Enviar por WhatsApp',
    inviteMail: 'Abrir no e-mail',
    inviteCopy: 'Copiar link',
    inviteShareHint: 'WhatsApp e e-mail abrem seu próprio app com a mensagem e o link prontos. O token fica depois de «#», por isso robôs de pré-visualização não consomem o link.',
    inviteShareBody: 'Olá, {name}! Aqui está seu link único pessoal como organizador de «{title}»:\n{link}\n\nO link funciona só uma vez. Abra e toque em «Ativar acesso». Depois disso ele fica inválido. Link: válido por 24 h.',
    inviteMailSubject: 'Seu acesso de organizador: ',
    inviteNewLinkHint: '«Novo link» ajuda quando a pessoa troca de celular ou apaga os dados do navegador: ela recebe um novo link único. «Revogar» bloqueia o acesso e os links abertos na hora.',
    inviteNeedName: 'Digite o nome da pessoa (obrigatório).',
    inviteDuplicate: 'Esta pessoa já foi convidada. Use «Novo link» na linha dela.',
    inviteCreated: ' criado. Agora compartilhe por WhatsApp, e-mail ou código QR.',
    inviteRevoked: 'Acesso revogado: ',
    inviteReplaced: ' criado. O link antigo ficou inválido.',
    inviteCopied: 'Link copiado.',
    inviteCopyFail: 'Não foi possível copiar. Selecione o link acima e copie.',
    inviteApiUnavailable: 'Os convites ao vivo ainda não estão disponíveis neste endereço. A área de organizadores continua utilizável neste aparelho; o uso entre dois celulares precisa das funções e do banco D1.',
    inviteNeedTournament: 'Prepare um torneio antes de convidar organizadores.',
    inviteConfirmTitle: 'Entrar como organizador?',
    inviteTournamentLabel: 'Torneio: ',
    invitePersonLabel: 'Pessoa: ',
    inviteRoleLabel: 'Função: ',
    invitePreviewHint: 'Robôs de pré-visualização (por exemplo, WhatsApp/e-mail) ainda não consomem este link. Só o seu toque em «Ativar acesso» usa o link, uma única vez.',
    inviteActivate: 'Ativar acesso',
    inviteWatchOnly: 'Só assistir',
    inviteActivated: 'Acesso ativado',
    inviteActivatedBody: 'Agora você está conectado como co-organizador de «{title}». Este link único agora é inválido, e o token foi removido da barra de endereço.',
    inviteGoTournament: 'Ir para o torneio',
    inviteDeadUsed: 'Este link único já foi usado ou expirou.',
    inviteDeadRevoked: 'Este link único foi revogado.',
    inviteAskNew: 'Peça um novo link único ao organizador principal.',
    organizerAccess: 'Acesso de organizador',
    organizerAccessDetail: 'Link único ou código QR',
    organizerAccessBody: 'Para entrar como organizador, abra o link único pessoal (por exemplo, do WhatsApp/e-mail) ou escaneie o código QR único do organizador principal.',
    loggedInAs: 'Conectado como co-organizador: ',
    logout: 'Sair',
    loggedOut: 'Desconectado. A página voltou à visão do espectador.',
    overviewTitle: 'TORNEIOS',
    overviewAllTitle: 'TODOS OS TORNEIOS',
    overviewTestHint: 'TESTE = visível somente para você',
    overviewEmpty: 'Nenhum torneio neste aparelho ainda.',
    overviewCreate: 'Criar novo torneio',
    overviewCreateTest: '+ Criar torneio de teste',
    overviewOpen: 'Abrir',
    overviewOpenEdit: 'Abrir / Editar',
    overviewViewResults: 'Ver resultados',
    overviewDelete: 'Excluir',
    overviewDeleteConfirm: 'Excluir o torneio «{title}»? Esta ação não pode ser desfeita.',
    overviewDeleteYes: 'Excluir definitivamente',
    overviewDeleteNo: 'Cancelar',
    overviewDeleted: 'Torneio excluído.',
    overviewDeleteFailed: 'Não foi possível excluir o torneio no servidor.',
    overviewOpened: 'Torneio aberto.',
    overviewOpenedTest: 'Torneio de teste aberto.',
    overviewPlayers: 'jogadores',
    overviewGroups: 'grupos',
    overviewFilterAll: 'Todos',
    overviewFilterClub: 'Clube',
    overviewFilterTest: 'Teste',
    overviewTestMode: 'Modo de teste',
    overviewTestModeOn: 'Modo de teste LIGADO',
    overviewTestModeOff: 'Modo de teste DESLIGADO',
    statusDraft: 'Rascunho',
    statusLive: 'Ao vivo',
    statusCompleted: 'Concluído',
    statusArchived: 'Arquivado',
    testBadge: 'TESTE',
    privateTestOption: 'Torneio de teste (visível só para mim)',
    privateTestBadge: 'Teste',
    testBannerTitle: 'TORNEIO DE TESTE',
    testBannerDetail: ' · visível somente para você',
    testBannerBack: 'Voltar à visão geral',
    adminNav: 'Entrar',
    adminNavDetail: 'Entrar com e-mail e senha',
    adminTitle: 'Entrar',
    adminLead: 'Entre com seu e-mail e sua senha.',
    loginEmailLabel: 'E-mail',
    loginPasswordLabel: 'Senha',
    loginShowPassword: 'Mostrar senha',
    loginHidePassword: 'Ocultar senha',
    headerSignedIn: 'Conectado como',
    adminLogin: 'Entrar',
    adminLogout: 'Sair',
    adminLoginFailed: 'Não foi possível entrar. Confira o e-mail e a senha e tente de novo.',
    adminLoginLimited: 'Muitas tentativas. Aguarde e tente de novo.',
    adminUnavailable: 'O login precisa das Functions e do banco D1.',
    adminLoggedIn: 'Conectado',
    menuSignedIn: 'CONECTADO',
    tournamentsNavAdminDetail: 'Todos os torneios do clube e de teste',
    usersNav: 'Usuários',
    usersNavDetail: 'Criar contas e redefinir senhas',
    usersTitle: 'Usuários',
    usersLead: 'Crie contas com e-mail e senha e gere links únicos para definir ou redefinir a senha.',
    usersAddHeading: 'Novo usuário',
    usersEmailLabel: 'E-mail',
    usersNameLabel: 'Nome',
    usersRoleLabel: 'Função',
    usersRoleOrganizer: 'Organizador',
    usersRoleAdmin: 'Admin',
    usersCreate: 'Criar usuário',
    usersListHeading: 'Contas',
    usersEmpty: 'Ainda não há contas.',
    usersStatusActive: 'Ativo',
    usersStatusDisabled: 'Desativado',
    usersStatusPending: 'Link pendente',
    usersResetLink: 'Criar link de redefinição',
    usersDisable: 'Desativar',
    usersEnable: 'Reativar',
    usersYou: 'Você',
    usersSetupLinkTitle: 'Link de acesso para ',
    usersResetLinkTitle: 'Link de redefinição para ',
    usersLinkExpiry: 'Válido por 60 minutos e utilizável uma única vez. Envie o link diretamente à pessoa.',
    usersLinkClose: 'Fechar link',
    usersEmailExists: 'Já existe uma conta com este e-mail.',
    usersInvalidInput: 'Confira o e-mail, o nome e a função.',
    usersCannotDisableSelf: 'Você não pode desativar a sua própria conta.',
    usersAccountDisabled: 'Esta conta está desativada. Reative-a primeiro.',
    usersActionFailed: 'A ação não foi concluída. Tente de novo.',
    usersLoadFailed: 'Não foi possível carregar as contas.',
    usersShareBody: 'Olá {name}, aqui está o seu link pessoal do Parahyba Padel para definir a sua senha (válido por 60 minutos, uso único): {link}',
    usersMailSubject: 'Seu acesso ao Parahyba Padel: ',
    usersBack: 'Voltar',
    resetTitle: 'Definir nova senha',
    resetSetupTitle: 'Definir sua senha',
    resetLead: 'Escolha uma senha com pelo menos 12 caracteres.',
    resetAccountLabel: 'Conta',
    resetNewPassword: 'Nova senha',
    resetConfirmPassword: 'Confirmar senha',
    resetSubmit: 'Salvar senha',
    resetTooShort: 'A senha precisa ter pelo menos 12 caracteres.',
    resetMismatch: 'As senhas não coincidem.',
    resetInvalid: 'Este link é inválido, expirou ou já foi usado. Peça um novo link.',
    resetLimited: 'Muitas tentativas. Aguarde e tente de novo.',
    resetFailed: 'Não foi possível salvar a senha. Tente de novo.',
    resetSuccess: 'Sua senha foi salva. Agora você pode entrar.',
    resetToLogin: 'Ir para o login',
    photoGalleryTitle: 'GALERIA DE FOTOS DO TORNEIO',
    photoGalleryOrganizerHint: 'Upload somente no modo organizador · o navegador comprime automaticamente para WebP, máx. 1600 px (aprox. 150 a 250 KB)',
    photoGalleryPublicHint: 'Fotos do torneio comprimidas em WebP',
    photoAdd: 'Adicionar foto',
    photoLgpdTitle: 'Aviso de privacidade (LGPD):',
    photoLgpdNotice: 'As fotos do torneio enviadas podem ficar visíveis para jogadores e espectadores pelo link público do torneio. Os metadados de localização GPS são removidos ou ocultados, a menos que sejam ativados explicitamente.',
    photoNotConfigured: 'O envio de fotos ainda não está configurado. O administrador precisa cadastrar os dados gratuitos do Cloudinary no Cloudflare Pages.',
    photoCompressHint: 'Antes do envio, comprimida automaticamente no navegador: máx. 1600 px, WebP (qualidade 0,78), alvo aprox. 150 a 250 KB.',
    photoCompressed: 'Comprimida automaticamente: {before} → {after} (WebP, máx. 1600 px)',
    photoMetaDateGps: 'data e GPS salvos no D1',
    photoMetaDate: 'data salva no D1, sem GPS na foto',
    photoMetaNone: 'sem dados EXIF (data/GPS)',
    photoProgress: 'Enviando foto {n} de {total}…',
    photoUploaded: '{n} foto(s) enviada(s).',
    photoDeleted: 'Foto excluída.',
    photoEmpty: 'Ainda não há fotos.',
    photoTaken: 'Capturada em',
    photoGpsHidden: 'oculto para o público',
    photoGpsToggle: 'Mostrar GPS ao público',
    photoDelete: 'Excluir',
    photoDeleteYes: 'Sim, excluir definitivamente',
    photoCancel: 'Cancelar',
    photoDeleteConfirmOne: 'Excluir esta foto definitivamente?',
    photoOpen: 'Abrir foto {n}',
    photoAlt: 'Foto do torneio {n}',
    photoLightbox: 'Foto ampliada',
    photoClose: 'Fechar',
    photoLoadFailed: 'Não foi possível carregar as fotos.',
    photoLoading: 'Carregando fotos…',
    photoErrType: 'Formato não suportado. Use JPEG, PNG ou WebP.',
    photoErrTooLarge: 'A foto é grande demais (máx. 20 MB).',
    photoErrDimensions: 'A foto tem dimensões grandes demais.',
    photoErrCompressed: 'A foto continua grande demais após a compressão (máx. 5 MB).',
    photoErrRead: 'Não foi possível ler a foto.',
    photoErrUnauthorized: 'Sem permissão para gerenciar fotos deste torneio.',
    photoErrRate: 'Muitas solicitações. Tente novamente em instantes.',
    photoErrUpload: 'Não foi possível enviar a foto.',
    photoErrDelete: 'Não foi possível excluir a foto.',
    photoManageNav: 'Gerenciar fotos',
    photoManageNavDetail: 'Selecionar e excluir fotos de torneios, liberar GPS',
    photoManageTitle: 'GERENCIAR FOTOS',
    photoManageIntro: 'Fotos dos seus torneios. Excluir remove o registro e o arquivo no Cloudinary e libera armazenamento.',
    photoManageEmpty: 'Não há fotos para gerenciar.',
    photoBackToStatus: 'Voltar',
    photoSelectAll: 'Selecionar todas as fotos',
    photoSelectOne: 'Selecionar foto: {name}',
    photoItemLabel: 'Foto {n}',
    photoCountLabel: 'fotos',
    photoDeleteSelected: 'Excluir selecionadas',
    photoSelected: 'selecionadas',
    photoDeleteConfirmMany: 'Deseja realmente excluir {n} fotos ({size}) definitivamente?',
    photoFreed: '{n} fotos ({size}) liberadas',
    photoManageLink: 'Gerenciar fotos →',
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
    targetRequired: 'Pflichtfeld: Bitte einen Zielwert zwischen 1 und 99 eingeben.',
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
    scanDialog: 'Spieler per Foto oder Screenshot importieren',
    scanTitle: 'Spielerliste scannen',
    scanLateSuffix: ' (Nachmeldung)',
    scanHint:
      'Foto der Anmeldeliste aufnehmen oder Screenshot aus Gripo bzw. WhatsApp wählen. Die Erkennung läuft direkt im Browser, das Bild wird nicht hochgeladen.',
    scanChoose: 'Screenshot oder Foto wählen',
    scanChosenImage: 'Gewähltes Bild',
    scanPreviewAlt: 'Hochgeladenes Bild',
    scanPreviewCaption: 'Dein hochgeladenes Bild (Vorschau).',
    scanReading: 'Namen werden erkannt...',
    scanFoundPrefix: 'Gefundene Zeilen: ',
    scanFoundSuffix: '. Bitte prüfen, korrigieren und anhaken, wer übernommen wird.',
    scanRecognizedName: 'Erkannter Name',
    scanDup: 'Bereits in der Liste',
    scanNoise: 'Kein Spielername',
    scanApply: 'Ausgewählte übernehmen',
    scanOther: 'Anderes Bild wählen',
    scanNone: 'Keine neuen Spieler ausgewählt.',
    scanAddedOne: ' Spieler aus dem Scan übernommen',
    scanAddedMany: ' Spieler aus dem Scan übernommen',
    scanLateNote: '. Neue Spieler werden ab der nächsten Runde eingeplant.',
    scanSkipped: ' nicht übernommen: Maximum an Spielern erreicht.',
    scanSelectAll: 'Alle auswählen',
    scanDeselectAll: 'Alle abwählen',
    scanPaste: 'Namen einfügen',
    scanPasteHint: 'Füge einen Namen pro Zeile ein, falls die Erkennung fehlschlägt oder du die Liste lieber einfügst.',
    scanPasteApply: 'Liste prüfen',
    scanPastedList: 'Eingefügte Liste',
    scanFileType: 'Bitte eine Bilddatei wählen (JPEG, PNG, WebP oder GIF).',
    scanFileSize: 'Das Bild ist zu gross. Maximal 10 MB.',
    scanOcrFailed: 'Das Bild konnte nicht gelesen werden. Namen einfügen oder ein anderes Foto versuchen.',
    scanEmpty: 'Keine Namen gefunden. Liste korrigieren oder Namen einfügen.',
    scanGroup: ' Gruppe',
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
    tvShareLink: 'TV-Link',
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
    setupFixHint: 'Es fehlt noch eine Eingabe: ',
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
    lateScoreTitle: 'Resultat nach dem Turniertag ändern?',
    lateScoreBody: 'Der Turniertag ist bereits vorbei. Möchtest du dieses Resultat wirklich ändern?',
    lateScoreCancel: 'Abbrechen',
    lateScoreConfirm: 'Ja, ändern',
    editPastScore: 'Resultat bearbeiten',
    savePastScore: 'Speichern',
    cancelPastEdit: 'Abbrechen',
    pastScoreSaved: 'Resultat korrigiert. Die Rangliste wurde aktualisiert.',
    pastScoreInvalid: 'Bitte vor dem Speichern ein gültiges Resultat eingeben.',
    recalcPromptTitle: 'Nächste Runde neu berechnen?',
    recalcPromptBody: 'Das korrigierte Resultat hat die Rangliste verändert. Die aktuelle Runde steht noch auf 0 : 0 und hat noch nicht begonnen.',
    recalcNextRound: 'Nächste Runde neu berechnen',
    keepCurrentRound: 'Aktuelle Runde beibehalten',
    roundRecalculated: 'Nächste Runde mit der aktualisierten Rangliste neu berechnet.',
    roundKept: 'Aktuelle Runde beibehalten.',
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
    liveSyncLive: 'Live',
    liveSyncReconnecting: 'Verbindung wird wiederhergestellt',
    liveSyncPolling: 'Periodische Aktualisierung',
    against: 'gegen',
    spectatorNotFound: 'Turnier nicht gefunden.',
    offlineNow: 'Offline',
    onlineSynced: 'Online · synchronisiert',
    onlinePendingPrefix: 'Online · ',
    offlinePendingPrefix: 'Offline · ',
    pendingSuffix: ' offen',
    syncNow: 'Jetzt synchronisieren',
    rankPos: 'RANG',
    headerAppWide: 'Gilt für die ganze App',
    headerAllVersions: 'Alle Versionen der App',
    versionsTitle: 'Versionshistorie',
    versionsPageTitle: 'VERSIONSHISTORIE',
    versionsCurrentPrefix: 'Aktuell: Version ',
    versionsBack: 'Zurück',
    versionsKindFeature: 'Neue Funktion / Änderung',
    versionsKindTech: 'Technisches Update',
    versionsOpen: 'Versionshistorie öffnen',
    versionsOpenAriaSuffix: ', Versionshistorie öffnen',
    sysPageTitle: 'SYSTEMSTATUS / LIMITS',
    sysPageLead: 'Gilt für die ganze App über alle Turniere, nicht nur für ein einzelnes Turnier. Nur für angemeldete Organisatoren.',
    sysBack: 'Zurück zum Turnier',
    sysLocalBadge: 'Lokale Daten',
    sysStand: 'Stand: ',
    sysLimit: 'Limit: ',
    sysReset: 'Reset: ',
    sysHintPrefix: 'Empfehlung: ',
    sysNotMeasured: 'Noch nicht gemessen',
    sysLevelGreen: 'Grün',
    sysLevelOrange: 'Orange',
    sysLevelRed: 'Rot',
    sysTrafficLegend: 'Ampel: Grün unter 60 %, Orange 60 bis 85 %, Rot über 85 %',
    sysFooterNote: 'Stand: Cache 15 bis 60 Min. (spart Requests) · API-Tokens nur serverseitig im Worker',
    sysLocalTitle: 'Lokaler Browser-Speicher',
    sysLocalLabel: 'Sitzung und Vorlagen auf diesem Gerät',
    sysLocalLimit: 'ca. 5 MB pro Origin',
    sysLocalReset: 'Kein täglicher Reset (bleibt bis Website-Daten gelöscht werden)',
    sysLocalNote: 'Gemessen in diesem Browser. Die Cloudflare- und Cloudinary-Limits unten sind Referenzwerte des Gratis-Plans.',
    sysLocalHint: 'Alte Turniere beenden oder ungenutzte Vorlagen auf diesem Gerät löschen.',
    sysD1StorageTitle: 'Cloudflare D1 Speicher (Datenbank)',
    sysD1SizeLabel: 'Datenbankgrösse',
    sysD1SizeLimit: '500 MB pro DB',
    sysD1StorageReset: 'Kein Reset (dauerhaft, erst durch Löschen/Archivieren frei)',
    sysD1StorageNote: 'Account-Limit: 5 GB über alle Datenbanken.',
    sysD1StorageHint: 'Ältere Turnierdaten archivieren oder Detaildaten bereinigen.',
    sysActionD1Storage: 'D1-Limits prüfen →',
    sysD1QueriesTitle: 'Cloudflare D1 Abfragen pro Tag',
    sysReadsSuffix: ' Reads',
    sysWritesSuffix: ' Writes',
    sysD1ReadsLimit: '5 Mio. Reads / Tag',
    sysD1WritesLimit: '100.000 Writes / Tag',
    sysD1QueriesNote: 'Seit Feb. 2025 hartes Limit: danach schlagen Abfragen bis zum Reset fehl.',
    sysD1QueriesHint: 'Aktualisierungsintervall der Zuschauer verlängern und Autosave-Takt anpassen.',
    sysActionD1Reads: 'D1-Limits (Reads) →',
    sysActionD1Writes: 'D1-Limits (Writes) →',
    sysWorkersTitle: 'Cloudflare Workers Requests / Tag',
    sysWorkersLimit: '100.000 Requests / Tag',
    sysWorkersNote: 'Statische Seiten auf Cloudflare Pages sind unbegrenzt.',
    sysWorkersHint: 'Cache-Dauer erhöhen und Auto-Refresh-Intervalle verlängern.',
    sysActionWorkers: 'Worker-Limits prüfen →',
    sysCloudinaryTitle: 'Cloudinary Free (Fotos, 25 Credits / 30 Tage)',
    sysCloudinaryLimit: '25 Credits / 30 Tage',
    sysCloudinaryReset: 'Rollendes 30-Tage-Fenster (ältester Tag fällt täglich raus, kein fixer Monats-Reset)',
    sysCloudinaryNote: 'Soft-Limit: Fotos fallen nicht sofort aus. Die automatische WebP-Komprimierung im Browser vor dem Upload hält den Credit-Verbrauch tief (~150 bis 250 KB pro Foto).',
    sysCloudinaryHint: 'Alte Fotos abgeschlossener Turniere löschen oder stärker komprimieren.',

    invitePanelTitle: 'ORGANISATOR EINLADEN (EINMAL-LINK & QR-CODE)',
    inviteHowTo: 'So geht es: 1. Name eintragen und «Einmal-Link erstellen» tippen. 2. Auf der Karte «Per WhatsApp teilen», «Per E-Mail öffnen» oder «Link kopieren» wählen, oder den QR-Code vor Ort zeigen. 3. Die Person öffnet den Link und tippt auf «Zugang aktivieren». Danach ist der Link ungültig.',
    inviteNamePlaceholder: 'Name (Pflicht), z. B. Bia Santos',
    inviteNameAria: 'Name des Co-Organisators (Pflicht)',
    inviteNotePlaceholder: 'E-Mail / Notiz (optional)',
    inviteNoteAria: 'E-Mail oder Notiz (optional)',
    inviteCreate: 'Einmal-Link erstellen',
    inviteOrganizersHeading: 'ORGANISATOREN',
    inviteOrganizersExtra: 'weitere',
    inviteQrShare: 'QR / Teilen',
    inviteRevoke: 'Widerrufen',
    inviteNewLink: 'Neuer Link',
    inviteStatusOpen: 'Offen',
    inviteStatusActive: 'Aktiv',
    inviteStatusRevoked: 'Widerrufen',
    inviteStatusExpired: 'Abgelaufen',
    inviteMainRole: 'Haupt-Organisator',
    inviteCoRole: 'Co-Organisator',
    inviteCardTitle: 'Einmal-Link & QR-Code für ',
    inviteClose: 'Schliessen',
    inviteQrHint: 'Zum Scannen vor Ort zeigen. Das Handy öffnet damit den Einmal-Link.',
    inviteQrAria: 'Einmal-QR-Code für ',
    inviteTtlBadge: 'QR: 15 Min. gültig · Link: 24 Std. gültig',
    invitePersonalLink: 'Persönlicher Einmal-Link',
    inviteWhatsApp: 'Per WhatsApp teilen',
    inviteMail: 'Per E-Mail öffnen',
    inviteCopy: 'Link kopieren',
    inviteShareHint: 'WhatsApp und E-Mail öffnen deine eigene App mit fertiger Nachricht und Link. Das Token steht hinter «#», deshalb verbrauchen Vorschau-Bots den Link nicht.',
    inviteShareBody: 'Hallo {name}! Hier ist dein persönlicher Einmal-Link als Organisator für «{title}»:\\n{link}\\n\\nDer Link funktioniert nur einmal. Öffne ihn und tippe auf «Zugang aktivieren». Danach ist er ungültig. Link: 24 Std. gültig.',
    inviteMailSubject: 'Dein Organisator-Zugang: ',
    inviteNewLinkHint: '«Neuer Link» hilft bei Handywechsel oder gelöschtem Browser-Speicher: Die Person bekommt einen frischen Einmal-Link. «Widerrufen» sperrt Zugang und offene Links sofort.',
    inviteNeedName: 'Bitte den Namen der Person eingeben (Pflicht).',
    inviteDuplicate: 'Diese Person ist bereits eingeladen. Nutze «Neuer Link» in ihrer Zeile.',
    inviteCreated: ' erstellt. Jetzt per WhatsApp, E-Mail oder QR-Code teilen.',
    inviteRevoked: 'Zugang widerrufen: ',
    inviteReplaced: ' erstellt. Der alte Link ist ungültig.',
    inviteCopied: 'Link kopiert.',
    inviteCopyFail: 'Kopieren nicht möglich. Bitte den Link oben markieren und kopieren.',
    inviteApiUnavailable: 'Live-Einladungen sind unter dieser Adresse noch nicht verfügbar. Der Organisatoren-Bereich bleibt auf diesem Gerät nutzbar; die Nutzung zwischen zwei Handys braucht Functions und die D1-Datenbank.',
    inviteNeedTournament: 'Bitte zuerst ein Turnier vorbereiten, bevor Organisatoren eingeladen werden.',
    inviteConfirmTitle: 'Als Organisator anmelden?',
    inviteTournamentLabel: 'Turnier: ',
    invitePersonLabel: 'Person: ',
    inviteRoleLabel: 'Rolle: ',
    invitePreviewHint: 'Vorschau-Bots (z. B. WhatsApp/E-Mail) verbrauchen diesen Link noch nicht. Erst dein Tipp auf «Zugang aktivieren» löst ihn einmalig ein.',
    inviteActivate: 'Zugang aktivieren',
    inviteWatchOnly: 'Nur zuschauen',
    inviteActivated: 'Zugang aktiviert',
    inviteActivatedBody: 'Du bist jetzt als Co-Organisator für «{title}» angemeldet. Dieser Einmal-Link ist ab sofort ungültig, und das Token wurde aus der Adresszeile entfernt.',
    inviteGoTournament: 'Zum Turnier',
    inviteDeadUsed: 'Dieser Einmal-Link wurde bereits verwendet oder ist abgelaufen.',
    inviteDeadRevoked: 'Dieser Einmal-Link wurde widerrufen.',
    inviteAskNew: 'Bitte neuen Einmal-Link beim Haupt-Organisator anfragen.',
    organizerAccess: 'Organisator-Zugang',
    organizerAccessDetail: 'Einmal-Link oder QR-Code',
    organizerAccessBody: 'Um als Organisator zu starten, öffne den persönlichen Einmal-Link (z. B. aus WhatsApp/E-Mail) oder scanne den Einmal-QR-Code des Haupt-Organisators.',
    loggedInAs: 'Als Co-Organisator angemeldet: ',
    logout: 'Abmelden',
    loggedOut: 'Abgemeldet. Die Seite ist wieder die Zuschauer-Ansicht.',
    sysActionPhotos: 'Cloudinary-Limits prüfen →',
    overviewTitle: 'TURNIERE',
    overviewAllTitle: 'ALLE TURNIERE',
    overviewTestHint: 'TEST = nur für dich sichtbar',
    overviewEmpty: 'Noch kein Turnier auf diesem Gerät.',
    overviewCreate: 'Neues Turnier erfassen',
    overviewCreateTest: '+ Test-Turnier anlegen',
    overviewOpen: 'Öffnen',
    overviewOpenEdit: 'Öffnen / Bearbeiten',
    overviewViewResults: 'Resultate ansehen',
    overviewDelete: 'Löschen',
    overviewDeleteConfirm: 'Turnier «{title}» löschen? Das kann nicht rückgängig gemacht werden.',
    overviewDeleteYes: 'Endgültig löschen',
    overviewDeleteNo: 'Abbrechen',
    overviewDeleted: 'Turnier gelöscht.',
    overviewDeleteFailed: 'Das Turnier konnte auf dem Server nicht gelöscht werden.',
    overviewOpened: 'Turnier geöffnet.',
    overviewOpenedTest: 'Test-Turnier geöffnet.',
    overviewPlayers: 'Spieler',
    overviewGroups: 'Gruppen',
    overviewFilterAll: 'Alle',
    overviewFilterClub: 'Club',
    overviewFilterTest: 'Test',
    overviewTestMode: 'Testmodus',
    overviewTestModeOn: 'Testmodus EIN',
    overviewTestModeOff: 'Testmodus AUS',
    statusDraft: 'Entwurf',
    statusLive: 'Live',
    statusCompleted: 'Abgeschlossen',
    statusArchived: 'Archiviert',
    testBadge: 'TEST',
    privateTestOption: 'Test-Turnier (nur für mich sichtbar)',
    privateTestBadge: 'Test',
    testBannerTitle: 'TEST-TURNIER',
    testBannerDetail: ' · nur für dich sichtbar',
    testBannerBack: 'Zur Übersicht',
    adminNav: 'Anmelden',
    adminNavDetail: 'Mit E-Mail und Passwort anmelden',
    adminTitle: 'Anmelden',
    adminLead: 'Melde dich mit deiner E-Mail-Adresse und deinem Passwort an.',
    loginEmailLabel: 'E-Mail',
    loginPasswordLabel: 'Passwort',
    loginShowPassword: 'Passwort anzeigen',
    loginHidePassword: 'Passwort verbergen',
    headerSignedIn: 'Angemeldet als',
    adminLogin: 'Anmelden',
    adminLogout: 'Abmelden',
    adminLoginFailed: 'Anmeldung nicht möglich. Bitte E-Mail und Passwort prüfen und erneut versuchen.',
    adminLoginLimited: 'Zu viele Versuche. Bitte warten und erneut versuchen.',
    adminUnavailable: 'Die Anmeldung braucht Functions und die D1-Datenbank.',
    adminLoggedIn: 'Angemeldet',
    menuSignedIn: 'ANGEMELDET',
    tournamentsNavAdminDetail: 'Alle Club-Turniere und Test-Turniere',
    usersNav: 'Benutzer',
    usersNavDetail: 'Konten anlegen und Passwörter zurücksetzen',
    usersTitle: 'Benutzer',
    usersLead: 'Lege Konten mit E-Mail und Passwort an und erstelle Einmal-Links zum Setzen oder Zurücksetzen des Passworts.',
    usersAddHeading: 'Neuer Benutzer',
    usersEmailLabel: 'E-Mail',
    usersNameLabel: 'Name',
    usersRoleLabel: 'Rolle',
    usersRoleOrganizer: 'Organisator',
    usersRoleAdmin: 'Admin',
    usersCreate: 'Benutzer anlegen',
    usersListHeading: 'Konten',
    usersEmpty: 'Noch keine Konten vorhanden.',
    usersStatusActive: 'Aktiv',
    usersStatusDisabled: 'Gesperrt',
    usersStatusPending: 'Link offen',
    usersResetLink: 'Reset-Link erstellen',
    usersDisable: 'Sperren',
    usersEnable: 'Aktivieren',
    usersYou: 'Du',
    usersSetupLinkTitle: 'Zugangs-Link für ',
    usersResetLinkTitle: 'Reset-Link für ',
    usersLinkExpiry: '60 Minuten gültig und nur einmal verwendbar. Schicke den Link direkt an die Person.',
    usersLinkClose: 'Link schliessen',
    usersEmailExists: 'Es gibt bereits ein Konto mit dieser E-Mail-Adresse.',
    usersInvalidInput: 'Bitte E-Mail, Name und Rolle prüfen.',
    usersCannotDisableSelf: 'Du kannst dein eigenes Konto nicht sperren.',
    usersAccountDisabled: 'Dieses Konto ist gesperrt. Bitte zuerst aktivieren.',
    usersActionFailed: 'Die Aktion wurde nicht abgeschlossen. Bitte erneut versuchen.',
    usersLoadFailed: 'Die Konten konnten nicht geladen werden.',
    usersShareBody: 'Hallo {name}, hier ist dein persönlicher Link für Parahyba Padel, um dein Passwort festzulegen (60 Minuten gültig, einmal verwendbar): {link}',
    usersMailSubject: 'Dein Zugang zu Parahyba Padel: ',
    usersBack: 'Zurück',
    resetTitle: 'Neues Passwort festlegen',
    resetSetupTitle: 'Passwort festlegen',
    resetLead: 'Wähle ein Passwort mit mindestens 12 Zeichen.',
    resetAccountLabel: 'Konto',
    resetNewPassword: 'Neues Passwort',
    resetConfirmPassword: 'Passwort bestätigen',
    resetSubmit: 'Passwort speichern',
    resetTooShort: 'Das Passwort muss mindestens 12 Zeichen lang sein.',
    resetMismatch: 'Die Passwörter stimmen nicht überein.',
    resetInvalid: 'Dieser Link ist ungültig, abgelaufen oder wurde bereits verwendet. Bitte einen neuen Link anfordern.',
    resetLimited: 'Zu viele Versuche. Bitte warten und erneut versuchen.',
    resetFailed: 'Das Passwort konnte nicht gespeichert werden. Bitte erneut versuchen.',
    resetSuccess: 'Dein Passwort wurde gespeichert. Du kannst dich jetzt anmelden.',
    resetToLogin: 'Zur Anmeldung',
    photoGalleryTitle: 'TURNIER-FOTOGALERIE',
    photoGalleryOrganizerHint: 'Upload nur im Organisator-Modus · Browser komprimiert automatisch auf WebP, max. 1600 px (ca. 150 bis 250 KB)',
    photoGalleryPublicHint: 'Turnierfotos, komprimiert als WebP',
    photoAdd: 'Foto hinzufügen',
    photoLgpdTitle: 'Datenschutzhinweis (LGPD):',
    photoLgpdNotice: 'Hochgeladene Turnierfotos können für Spieler und Zuschauer über den öffentlichen Turnierlink sichtbar sein. GPS-Standortdaten werden entfernt oder ausgeblendet, sofern sie nicht ausdrücklich freigegeben werden.',
    photoNotConfigured: 'Der Foto-Upload ist noch nicht eingerichtet. Die Administration muss die kostenlosen Cloudinary-Zugangsdaten in Cloudflare Pages hinterlegen.',
    photoCompressHint: 'Vor dem Upload automatisch im Browser komprimiert: max. 1600 px, WebP (Qualität 0,78), Ziel ca. 150 bis 250 KB.',
    photoCompressed: 'Automatisch komprimiert: {before} → {after} (WebP, max. 1600 px)',
    photoMetaDateGps: 'Datum & GPS für D1 gesichert',
    photoMetaDate: 'Datum für D1 gesichert, kein GPS im Foto',
    photoMetaNone: 'keine EXIF-Daten (Datum/GPS)',
    photoProgress: 'Foto {n} von {total} wird hochgeladen…',
    photoUploaded: '{n} Foto(s) hochgeladen.',
    photoDeleted: 'Foto gelöscht.',
    photoEmpty: 'Noch keine Fotos vorhanden.',
    photoTaken: 'Aufgenommen',
    photoGpsHidden: 'für Zuschauer verborgen',
    photoGpsToggle: 'GPS für Zuschauer sichtbar',
    photoDelete: 'Löschen',
    photoDeleteYes: 'Ja, endgültig löschen',
    photoCancel: 'Abbrechen',
    photoDeleteConfirmOne: 'Dieses Foto endgültig löschen?',
    photoOpen: 'Foto {n} öffnen',
    photoAlt: 'Turnierfoto {n}',
    photoLightbox: 'Vergrössertes Foto',
    photoClose: 'Schliessen',
    photoLoadFailed: 'Fotos konnten nicht geladen werden.',
    photoLoading: 'Fotos werden geladen…',
    photoErrType: 'Format nicht unterstützt. Bitte JPEG, PNG oder WebP verwenden.',
    photoErrTooLarge: 'Das Foto ist zu gross (max. 20 MB).',
    photoErrDimensions: 'Das Foto hat zu grosse Abmessungen.',
    photoErrCompressed: 'Das Foto ist auch nach der Komprimierung zu gross (max. 5 MB).',
    photoErrRead: 'Foto konnte nicht gelesen werden.',
    photoErrUnauthorized: 'Keine Berechtigung, Fotos dieses Turniers zu verwalten.',
    photoErrRate: 'Zu viele Anfragen. Bitte gleich nochmals versuchen.',
    photoErrUpload: 'Foto konnte nicht hochgeladen werden.',
    photoErrDelete: 'Foto konnte nicht gelöscht werden.',
    photoManageNav: 'Fotos verwalten',
    photoManageNavDetail: 'Turnierfotos auswählen und löschen, GPS freigeben',
    photoManageTitle: 'FOTOS VERWALTEN',
    photoManageIntro: 'Fotos deiner Turniere. Löschen entfernt den Eintrag und die Datei bei Cloudinary und gibt Speicher frei.',
    photoManageEmpty: 'Keine Fotos zum Verwalten vorhanden.',
    photoBackToStatus: 'Zurück',
    photoSelectAll: 'Alle Fotos auswählen',
    photoSelectOne: 'Foto auswählen: {name}',
    photoItemLabel: 'Foto {n}',
    photoCountLabel: 'Fotos',
    photoDeleteSelected: 'Ausgewählte löschen',
    photoSelected: 'ausgewählt',
    photoDeleteConfirmMany: 'Wirklich {n} Fotos ({size}) endgültig löschen?',
    photoFreed: '{n} Fotos ({size}) freigegeben',
    photoManageLink: 'Fotos verwalten →',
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
