// Every user-facing text lives here (pt-BR), ready for i18n later. The renderers have no text of their
// own: the pill gets its texts in pill:state, the main window through app:get-strings (FR-UI-10).
import type { MainWindowStrings, PillPosition, TranscriptionModel } from '../shared/ipc';
import type { ErrorCode } from './errors';
import { type HotkeyName, hotkeysFor } from './keys';

// Texts that differ per system (spec distribuicao-windows-macos FR-MAC-10): on macOS nothing says "Windows" or
// "Ctrl+V", the paste shortcut is ⌘V, the tray is the menu bar and the keys have their Mac names.

/** The texts of the pill and of the tray / menu bar on `platform`. */
export function stringsFor(platform: NodeJS.Platform) {
  const mac = platform === 'darwin';
  return {
    listening: 'Ouvindo…',
    handsFreeHint: 'toque de novo para terminar',
    endsIn: (seconds: number) => `Termina em 0:${String(seconds).padStart(2, '0')}`,
    transcribing: 'Transcrevendo…',
    cancelled: 'Cancelado',
    nothingHeard: 'Nada ouvido',
    // Pill badges, the Esc hint and the notice after a paste (revision of 14/dez/2026).
    badgeListening: 'Ouvindo',
    badgeTranscribing: 'Transcrevendo',
    badgeError: 'Erro',
    badgeNotice: 'Aviso',
    badgeSilence: 'Silêncio',
    badgeDone: 'Pronto',
    escHint: 'Esc cancela',
    pasted: 'Colado ✓',
    pastedQuote: (excerpt: string) => `“${excerpt}”`,
    trayReady: 'Touch Speaker — pronto',
    trayRecording: 'Touch Speaker — ouvindo',
    trayNoKey: 'Touch Speaker — falta a chave da Groq',
    // FR-PKG-15 and FR-MAC-02: the hook is not running, so the status never says "pronto".
    trayHookDown: 'Touch Speaker — teclado indisponível',
    trayNoAccessibility: 'Touch Speaker — falta permissão de Acessibilidade',
    trayRetry: 'Tentar de novo',
    trayOpenAccessibility: 'Abrir Ajustes de Acessibilidade…',
    trayOpenMicrophone: 'Abrir Ajustes de Microfone…',
    trayRelaunch: 'Reabrir o Touch Speaker',
    trayMicDefault: mac ? 'Microfone: padrão do sistema' : 'Microfone: padrão do Windows',
    trayMicCustom: 'Microfone: escolhido no app',
    trayOpenWindow: 'Abrir Touch Speaker',
    trayOpenConfig: 'Abrir pasta de configuração',
    trayQuit: 'Sair',
    // Atualização pelo app (spec atualizacao-automatica §7): o item do menu só existe com algo a fazer.
    trayUpdateDownload: (version: string) => `Baixar e instalar a versão ${version}`,
    trayUpdateOpenPage: (version: string) => `Abrir página de download (versão ${version})`,
    trayUpdateDownloading: (percent: number) => `Baixando atualização… ${percent}%`,
    trayUpdateInstall: 'Reiniciar e atualizar',
    trayUpdateWaiting: 'Atualiza assim que o ditado terminar',
    // Versão nova ainda não vista (D19): o item do menu ganha "Novo" e a dica do ícone, a linha de baixo.
    trayUpdateNew: (label: string) => `Novo — ${label}`,
    trayUpdateTooltip: 'nova versão disponível',
    // A notificação do sistema, uma vez por versão (D19).
    updateNoticeTitle: 'Nova versão do Touch Speaker',
    updateNoticeBody: (version: string) =>
      mac ? `A versão ${version} chegou. Clique para ver e baixar.` : `A versão ${version} chegou. Clique para ver e atualizar.`,
    // Main window — "Como ditar" lines with the values in use (spec janela-principal §7, §10).
    homeHold: (key: string, ms: number) => `Segure ${key} por ${ms} ms ou mais, fale e solte: o texto aparece no cursor.`,
    homeTap: (key: string) => `Toque rápido em ${key}: grava com as mãos livres até o próximo toque.`,
    homeEsc: 'Esc cancela a gravação.',
  } as const;
}

/** The texts on the system the app runs on. */
export const strings = stringsFor(process.platform);

/** pt-BR names of the hotkeys of HOTKEY_CODES on `platform` (spec janela-principal §7; FR-MAC-10). */
export function hotkeyNamesFor(platform: NodeJS.Platform): Readonly<Record<HotkeyName, string>> {
  const mac = platform === 'darwin';
  return {
    RightCtrl: mac ? 'Control direito' : 'Ctrl direito',
    RightAlt: mac ? 'Option direita' : 'Alt direito',
    RightShift: 'Shift direito',
    CapsLock: 'Caps Lock',
    F13: 'F13',
    F14: 'F14',
    F15: 'F15',
    F16: 'F16',
    F17: 'F17',
    F18: 'F18',
    F19: 'F19',
    F20: 'F20',
    F21: 'F21',
    F22: 'F22',
    F23: 'F23',
    F24: 'F24',
    // Only offered on macOS (keys.ts); on a PC the same code is the right Windows key.
    RightMeta: mac ? 'Command direito' : 'Tecla Windows direita',
  };
}

/** The hotkey names on the system the app runs on. */
export const hotkeyNames: Readonly<Record<HotkeyName, string>> = hotkeyNamesFor(process.platform);

/** "Ctrl direito, Alt direito, Shift direito, Caps Lock, F13–F24": the keys `platform` accepts (microfone-e-atalho FR-UI-89). */
export function hotkeyListText(platform: NodeJS.Platform): string {
  const names = hotkeyNamesFor(platform);
  const keys = hotkeysFor(platform);
  const plain = keys.filter((k) => !/^F\d+$/.test(k)).map((k) => names[k]);
  return [...plain, 'F13–F24'].join(', ');
}

const pillPositions: Readonly<Record<PillPosition, string>> = {
  'bottom-center': 'Embaixo, no centro',
  'top-center': 'Em cima, no centro',
};

/** Model ids are shown as they are: they are the names the Groq console uses. */
const models: Readonly<Record<TranscriptionModel, string>> = {
  'whisper-large-v3-turbo': 'whisper-large-v3-turbo',
  'whisper-large-v3': 'whisper-large-v3',
};

/** The texts of the main window. `platform` picks the label of the login item (FR-UI-36). */
export function mainWindowStrings(platform: NodeJS.Platform = process.platform): MainWindowStrings {
  const texts = stringsFor(platform);
  return {
    appName: 'Touch Speaker',
    navHome: 'Início',
    navHistory: 'Histórico',
    navDictionary: 'Dicionário',
    navSettings: 'Configurações',
    // Barra lateral recolhível (12/dez/2026): o botão do topo diz o que o clique faz.
    sidebarCollapse: 'Recolher barra lateral',
    sidebarExpand: 'Abrir barra lateral',
    homeHotkey: 'Tecla de ditado',
    homeKey: 'Chave da Groq',
    stateListening: 'Ouvindo…',
    stateNoKey: 'Falta a chave da Groq',
    stateHookDown: 'A tecla de ditado não está funcionando — reinicie o app',
    keyStored: 'Salva no app',
    keyEnv: 'Vinda do .env de desenvolvimento',
    keyNone: 'Falta a chave da Groq',
    keyUnreadable: 'A chave salva não pôde ser lida — salve de novo',
    keyStateLabel: 'Estado',
    keyField: 'Chave da Groq',
    keyConfigure: 'Configurar chave',
    keySave: 'Salvar chave',
    keyRemove: 'Remover chave',
    keyConfirmRemove: 'Confirmar remoção',
    keyCancel: 'Cancelar',
    keySaved: 'Chave salva',
    keyRemoved: 'Chave removida',
    keyHelp: 'A chave fica cifrada neste computador e só é usada para falar com a Groq.',
    settingsSaved: 'Preferências salvas',
    settingsRestartPending: 'As mudanças valem depois de reiniciar o app',
    settingsRestartNow: 'Reiniciar agora',
    fieldLabels: {
      holdThresholdMs: 'Tempo para segurar (ms)',
      maxRecordingMs: 'Duração máxima da gravação (s)',
      language: 'Idioma (código de duas letras)',
      model: 'Modelo de transcrição',
      pillPosition: 'Posição da pílula',
      sounds: 'Sons',
      voiceCommands: 'Comandos de pontuação',
      liveCaption: 'Legenda ao vivo',
    },
    voiceCommandsHint: 'Diga "vírgula", "ponto final", "nova linha"… e o sinal entra no lugar da palavra. Só em português.',
    liveCaptionHint:
      'Mostra na pílula o que você está falando, nos primeiros 30 segundos. Envia trechos extras do áudio à Groq, com a sua chave.',
    holdThresholdRange: '200 a 1500',
    maxRecordingRange: '10 a 300',
    hotkeyNames: { ...hotkeyNamesFor(platform) },
    pillPositions: { ...pillPositions },
    models: { ...models },
    micDefault: texts.trayMicDefault,
    micCustom: texts.trayMicCustom,
    // Início · card Microfone e teste (spec microfone-e-atalho §7, FR-UI-71…86).
    mic: {
      title: 'Microfone',
      test: 'Testar microfone',
      stop: 'Parar',
      testAgain: 'Testar de novo',
      secondsLeft: '{s} s',
      heard: 'Ouvimos você — o microfone está captando',
      silent: 'Não ouvimos nada. Confira se o microfone está ligado e sem mudo',
      interrupted: 'Teste interrompido pelo ditado',
      denied: errorMessagesFor(platform).mic_denied,
      unavailable: errorMessagesFor(platform).mic_unavailable,
      busy: 'Espere o ditado terminar para testar',
      ready: 'Pronto',
      noPermission: 'Sem permissão',
      noPermissionNote: 'O sistema não deixa o Touch Speaker usar o microfone.',
      noDevice: 'Nenhum microfone',
      noDeviceNote: 'Conecte um microfone e tente de novo.',
      chosenMissing: 'Microfone escolhido não encontrado — usando o padrão',
      systemDefault: 'Padrão do sistema',
      choose: 'Microfone em uso',
      openPrivacy: 'Abrir configurações de privacidade',
      saveFailed: 'Não foi possível salvar o microfone',
      settingsNote: 'O microfone se escolhe e se testa no Início.',
    },
    // Início · Trocar atalho (spec microfone-e-atalho §7, FR-UI-87…95; D6–D8).
    hotkeyChange: {
      change: 'Trocar atalho',
      press: 'Aperte a tecla nova (Esc cancela)',
      secondsLeft: '{s} s',
      notAllowed: `Essa tecla não pode ser a tecla de ditado. Use uma destas: ${hotkeyListText(platform)}`,
      captured: 'Nova tecla: {tecla}',
      use: 'Usar esta tecla',
      cancel: 'Cancelar',
      close: 'Fechar',
      same: 'Essa já é a tecla de ditado',
      warnCapsLock: 'Caps Lock também liga e desliga as maiúsculas.',
      warnAltGr:
        platform === 'darwin'
          ? 'A Option direita também digita acentos e símbolos.'
          : 'No teclado ABNT2, o Alt direito é o AltGr: ele também digita /, ? e °.',
      changed: 'Tecla trocada para {tecla} — já vale',
      saveFailed: 'Não deu para salvar a tecla. A tecla continua {tecla}.',
      busy: 'Espere o ditado terminar para trocar a tecla',
      hookDown: 'A tecla de ditado não está funcionando',
    },
    // Rodapé da barra lateral (FR-UI-98, D14): "{v}" é a versão.
    sidebarVersion: 'Versão {v}',
    sidebarVersionDev: 'desenvolvimento',
    loginItem: platform === 'darwin' ? 'Abrir ao iniciar sessão' : 'Iniciar com o Windows',
    loginItemDevOnly: 'Disponível no app instalado',
    loginItemFailed: 'Não foi possível mudar o início automático',
    errors: {
      invalidFormat: 'Chave em formato inválido — confira se colou a chave inteira',
      encryptionUnavailable: 'Este computador não permite guardar a chave com segurança',
      keyWriteFailed: 'Não foi possível salvar a chave',
      invalidField: 'Valor fora do permitido',
      settingsWriteFailed: 'Não foi possível salvar as configurações',
    },
    // Dicionário (spec dicionario-pessoal §7; D8: a ajuda diz que os termos vão para a Groq).
    dictionary: {
      help: 'Ensine o app a escrever nomes e termos do seu jeito: quando o reconhecimento devolver a forma ouvida, como palavra inteira, entra a forma escrita. Os termos também vão para a Groq, junto com o áudio, para ajudar o reconhecimento.',
      heard: 'Quando ouvir',
      written: 'Escrever',
      add: 'Adicionar',
      actions: 'Ações',
      countOne: '1 termo',
      count: '{n} termos',
      empty: 'Nenhum termo ainda. Ex.: quando ouvir "vê esse code", escrever "VS Code".',
      // Estado vazio com o mascote (brief do Victor de 14/dez/2026): o título acima de `empty`.
      emptyTitle: 'Seu jeito de falar, suas palavras.',
      loading: 'Carregando o dicionário…',
      unavailable: 'Dicionário indisponível — o ditado continua funcionando',
      limit: 'Limite de 200 termos — apague um para adicionar outro',
      invalidHeard: 'Use de 1 a 60 caracteres: só letras, números, espaços e hífens',
      invalidWritten: 'Use de 1 a 60 caracteres, sem quebra de linha',
      duplicate: 'Já existe um termo para essa forma',
      failed: 'Não foi possível concluir — tente de novo',
      added: 'Termo adicionado',
      deleted: 'Termo apagado',
      remove: 'Apagar',
      cancel: 'Cancelar',
      deleteLabel: 'Apagar "{heard}"',
    },
    // Histórico (spec historico §7).
    history: {
      search: 'Buscar no histórico',
      copy: 'Copiar',
      copied: 'Copiado',
      remove: 'Apagar',
      clear: 'Apagar tudo',
      confirmClear: 'Apagar todo o histórico? Isso não pode ser desfeito.',
      cancel: 'Cancelar',
      loadMore: 'Carregar mais',
      empty: 'Nenhum ditado guardado ainda',
      // Histórico vazio, com o mascote (brief do Victor de 14/dez/2026); `empty` fica para "Ditados recentes".
      emptyTitle: 'Ainda não há transcrições.',
      emptyText: 'Segure {tecla} e comece a falar.',
      noResults: 'Nenhum ditado com esse termo',
      disabled: 'O histórico está desligado — nada é guardado. Ligue em Configurações',
      unavailable: 'Histórico indisponível — o ditado continua funcionando',
      openSettings: 'Abrir Configurações',
      deleted: 'Ditado apagado',
      cleared: 'Histórico apagado',
      failed: 'Não foi possível concluir — tente de novo',
      loading: 'Carregando o histórico…',
      loadFailed: 'Não foi possível carregar o histórico',
      retry: 'Tentar de novo',
    },
    // Configurações · "Guardar histórico" (FR-UI-38; spec historico §7).
    retention: {
      label: 'Guardar histórico',
      never: 'Nunca guardar',
      forDays: 'Por',
      daysUnit: 'dias',
      daysField: 'Número de dias',
      forever: 'Para sempre',
      range: '1 a 3650 dias',
      hint: 'Vale na hora, sem reiniciar. Os ditados ficam só neste computador, sem o áudio.',
      saved: 'Salvo',
      // Encurtar o prazo pede confirmação antes de gravar e apagar (aparencia-personalizavel FR-UI-68).
      confirmShorten: 'Os ditados mais antigos que o novo prazo serão apagados agora. Isso não pode ser desfeito.',
      confirmOk: 'Apagar e salvar',
      cancel: 'Cancelar',
      writeFailed: 'Não foi possível salvar — o config.json não pôde ser lido ou gravado',
      invalid: 'Escolha de 1 a 3650 dias',
    },
    // Início · cards do histórico (spec historico FR-HIST-22…26).
    home: {
      recentTitle: 'Ditados recentes',
      seeAll: 'Ver todos',
      usageTitle: 'Seu uso',
      today: 'Hoje',
      allTime: 'Todo o histórico',
      words: 'Palavras',
      dictations: 'Ditados',
      spoken: 'Tempo falando',
      wordsPerMinute: 'Palavras/min',
      off: 'O histórico está desligado — os ditados recentes e os números aparecem quando ele estiver ligado em Configurações',
      // Início redesenhado (14/dez/2026, docs/DESIGN.md §6.5): saudação pela hora, card "Pronto para ditar" e "Configuração".
      greetingMorning: 'Bom dia',
      greetingAfternoon: 'Boa tarde',
      greetingEvening: 'Boa noite',
      // Curta: o "como ditar" fica só no card "Pronto para ditar" (polimento de 14/dez/2026); o texto é o do brief
      // do Victor de 14/dez/2026, a voz da marca — "qualquer app" já está nas linhas de "Como ditar".
      subtitle: 'Suas palavras, seu ritmo.',
      heroReady: 'Pronto para ditar',
      setupTitle: 'Configuração',
      // Títulos e notas curtos, para os quatro cards terem a mesma altura (polimento de 14/dez/2026).
      voiceCommandsTitle: 'Pontuação por voz',
      voiceCommandsNote: 'Vírgula, ponto e nova linha',
      liveCaptionTitle: 'Legenda ao vivo',
      liveCaptionNote: 'Texto aparece enquanto você fala',
      restartNote: 'Vale depois de reiniciar',
    },
    // Estado ao vivo da janela (14/dez/2026): o selo no canto do cabeçalho, os selos dos cards e o card da barra lateral.
    status: {
      ready: 'Pronto',
      listening: 'Ouvindo',
      pasted: 'Colado',
      noKey: 'Falta a chave',
      hookDown: 'Tecla com problema',
      keyReady: 'Pronta',
      keyMissing: 'Falta',
      historyOn: 'Ligado',
      historyOff: 'Desligado',
      unavailable: 'Indisponível',
      featureOn: 'Ligada',
      featureOff: 'Desligada',
      optional: 'Opcional',
      provider: 'Groq · nuvem',
    },
    // Tema claro / escuro (janela-principal FR-UI-39…42; decisão do Victor de 18/out/2026).
    theme: {
      toDark: 'Mudar para tema escuro',
      toLight: 'Mudar para tema claro',
      current: 'Tema',
      system: 'Seguindo o sistema',
      light: 'Claro',
      dark: 'Escuro',
      followSystem: 'Seguir o sistema',
      writeFailed: 'Não foi possível salvar o tema',
    },
    // Configurações em sub-páginas (spec aparencia-personalizavel FR-UI-57…63, D7, D12).
    settingsPages: {
      general: 'Geral',
      dictation: 'Ditado',
      history: 'Histórico',
      appearance: 'Aparência',
      groupSystem: 'Sistema',
      groupWindow: 'Janela',
      groupPill: 'Pílula',
    },
    // Aparência da janela e cores da pílula (spec aparencia-personalizavel FR-UI-62, FR-UI-67, D1, D3–D5, D12, D13).
    appearance: {
      accent: 'Cor de destaque',
      radius: 'Cantos',
      fontScale: 'Tamanho do texto',
      density: 'Densidade',
      pillBackground: 'Fundo da pílula',
      pillMeter: 'Cor do áudio',
      meterWhite: 'Sobre este fundo, o áudio fica branco.',
      writeFailed: 'Não foi possível salvar a aparência',
      // Verde-limão e Âmbar: acréscimo de 14/dez/2026, pedido do Victor.
      accents: { teal: 'Teal', azul: 'Azul', violeta: 'Violeta', laranja: 'Laranja', rosa: 'Rosa', lima: 'Verde-limão', ambar: 'Âmbar' },
      radii: { retos: 'Retos', padrao: 'Padrão', arredondados: 'Arredondados' },
      fontScales: { 100: '100%', 112: '112%', 125: '125%' },
      densities: { compacta: 'Compacta', confortavel: 'Confortável' },
      pillBackgrounds: { grafite: 'Grafite', vermelho: 'Vermelho', laranja: 'Laranja', azul: 'Azul' },
      pillMeters: { teal: 'Teal', branco: 'Branco', vermelho: 'Vermelho', laranja: 'Laranja', azul: 'Azul' },
    },
    // Atualização pelo app (spec atualizacao-automatica §7, D6, D7, D15). {versao} e {percent} viram valores na janela.
    update: {
      cardTitle: 'Atualização',
      available: 'Versão {versao} disponível',
      youAreOn: 'Você está na {versao}.',
      download: 'Baixar e instalar',
      skip: 'Pular esta versão',
      openPage: 'Abrir página de download',
      downloading: 'Baixando a versão {versao}…',
      progressLabel: 'Progresso do download',
      ready: 'Versão {versao} pronta para instalar',
      restart: 'Reiniciar e atualizar',
      waiting: 'Atualiza assim que o ditado terminar',
      installing: 'Fechando para atualizar…',
      rowLabel: 'Atualização',
      version: 'Versão {versao}',
      versionDev: 'Versão {versao} (desenvolvimento)',
      upToDate: 'Você está na versão mais recente',
      checking: 'Procurando…',
      checkNow: 'Procurar agora',
      skipped: 'Versão {versao} pulada',
      retry: 'Tentar de novo',
      checkFailed: 'Não foi possível procurar atualização',
      downloadFailed: 'Não foi possível baixar a atualização',
      installFailed: 'Não foi possível instalar a atualização',
      autoCheck: 'Procurar atualizações automaticamente',
      autoCheckHint: 'Consulta a página de versões do Touch Speaker no GitHub. Nada seu é enviado.',
      writeFailed: 'Não foi possível salvar a preferência',
      newBadge: 'Nova versão',
    },
    // Guia de primeiros passos (spec primeira-execucao §7; textos escritos do zero — ADR-07).
    onboarding: {
      stepOf: 'Passo {n} de {total}',
      back: 'Voltar',
      next: 'Continuar',
      start: 'Começar',
      finish: 'Concluir',
      skipStep: 'Pular este passo',
      skipGuide: 'Pular o guia',
      stepNames: {
        groq_key: 'Chave da Groq',
        permissions: 'Permissões',
        microphone: 'Microfone',
        hotkey: 'Tecla de ditado',
        test_dictation: 'Primeiro ditado',
      },
      welcomeTitle: 'Boas-vindas ao Touch Speaker',
      welcomeText: 'Segure uma tecla, fale e solte: o texto aparece onde estiver o cursor, em qualquer app.',
      welcomeNext: 'Em poucos passos, deixamos tudo pronto. Dá para pular qualquer um e voltar depois.',
      keyTitle: 'Sua chave da Groq',
      keyText: 'O Touch Speaker manda o áudio para a Groq transcrever, usando a sua própria chave.',
      keyNoKey: 'Não tem uma?',
      keyCreate: 'Criar uma chave na Groq',
      keyCreateHint: 'Abre console.groq.com → API Keys no navegador. Crie a chave, copie e cole aqui.',
      keyDone: 'Chave salva',
      keyEnvNote: 'A chave do .env de desenvolvimento está em uso. Você pode salvar uma chave no app mesmo assim.',
      permTitle: 'Permissões do macOS',
      permText: 'O macOS pede duas permissões. Sem elas, a tecla não é ouvida ou o texto não é colado.',
      permAccessibility: 'Acessibilidade',
      permAccessibilityWhy: 'Ouvir a tecla de ditado e colar o texto',
      permMicrophone: 'Microfone',
      permMicrophoneWhy: 'Gravar enquanto você fala',
      permGranted: 'Concedida',
      permMissing: 'Falta',
      permNotAsked: 'Ainda não pedida',
      permUnknown: 'Desconhecida',
      permOpenAccessibility: 'Abrir Ajustes de Acessibilidade',
      permOpenMicrophone: 'Abrir Ajustes de Microfone',
      permAllowMicrophone: 'Permitir microfone',
      permRetry: 'Tentar de novo',
      permRelaunch: 'Reabrir o Touch Speaker',
      permRelaunchNote: 'Se você já concedeu a Acessibilidade, o macOS só a reconhece depois de reabrir o app.',
      permDone: 'Permissões concedidas',
      micTitle: 'Seu microfone',
      micText: 'Teste o microfone e fale qualquer coisa: o medidor se mexe quando há som. Nada é gravado nem enviado.',
      micDone: 'Microfone captando',
      backToPermissions: 'Voltar às permissões',
      hotkeyTitle: 'Sua tecla de ditado',
      hotkeyGesture: 'Segure para falar · um toque liga o mãos livres · Esc cancela',
      hotkeyTry: 'Toque a tecla agora e depois aperte Esc.',
      hotkeyWorked: 'A tecla funcionou — agora aperte Esc',
      hotkeyDone: 'Tudo certo com a tecla',
      hotkeyDown:
        platform === 'darwin'
          ? 'O teclado não está disponível — falta a permissão de Acessibilidade'
          : 'O teclado não está disponível — use "Tentar de novo" no ícone da bandeja',
      hotkeyNoKey: 'Sem a chave da Groq, a tecla só mostra um aviso na pílula e não grava.',
      backToKey: 'Voltar ao passo da chave',
      testTitle: 'Seu primeiro ditado',
      testText: 'Com o cursor no campo abaixo, segure {tecla}, diga uma frase e solte. Comece a falar quando a pílula aparecer.',
      testField: 'Campo do ditado de teste',
      testDone: 'Funcionou!',
      testNoKey: 'Falta a chave da Groq — sem ela o ditado não funciona.',
      testNoAccessibility: 'Sem a permissão de Acessibilidade, o texto não é colado sozinho.',
      testHint: `Não apareceu? A pílula disse o motivo. Se ela falou da chave, volte ao passo da chave; se disse "Texto copiado", cole com ${platform === 'darwin' ? '⌘V' : 'Ctrl+V'} no campo.`,
      readyTitle: 'Tudo pronto',
      readyDone: 'feito',
      readySkipped: 'pulado',
      readyGesture: 'Em qualquer app: segure {tecla}, fale e solte.',
      saveFailed: 'Não deu para salvar que o guia terminou — ele pode aparecer de novo no Início',
      cardTitle: 'Continuar a configuração',
      cardText: 'Faltam alguns passos do guia de primeiros passos.',
      cardAction: 'Continuar',
      settingsLabel: 'Guia de primeiros passos',
      settingsOpen: 'Abrir o guia',
    },
  };
}

// ---- History labels built in main (spec historico §7, §10): they carry values, so they arrive ready ----

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const historyStrings = {
  today: 'Hoje',
  yesterday: 'Ontem',
  statusCopied: 'Não colado — o texto ficou no clipboard',
  statusFailed: 'A colagem falhou',
  retentionOff: 'O histórico está desligado — nada é guardado',
  retentionForever: 'Guardando todos os ditados',
  retentionDays: (n: number) => plural(n, 'Guardando os ditados do último dia', `Guardando os ditados dos últimos ${n} dias`),
  unsaved: (n: number) =>
    plural(
      n,
      '1 ditado não foi guardado no histórico desde que o app abriu',
      `${n} ditados não foram guardados no histórico desde que o app abriu`,
    ),
  /** After "Salvar" of the retention: "Salvo", plus how many entries the new retention removed. */
  saved: (purged: number) =>
    purged === 0
      ? 'Salvo'
      : `Salvo · ${plural(purged, '1 ditado mais antigo foi apagado', `${purged} ditados mais antigos foram apagados`)}`,
  copyEntry: (day: string, time: string) => `Copiar ditado — ${day}, ${time}`,
  deleteEntry: (day: string, time: string) => `Apagar ditado — ${day}, ${time}`,
  seconds: (s: number) => `${s} s`,
  minutes: (m: number) => `${m} min`,
  hoursMinutes: (h: number, m: number) => `${h} h ${String(m).padStart(2, '0')} min`,
  noValue: '—',
} as const;

/** The pill's message for each error code on `platform` (docs/API.md, "Códigos de erro"). */
export function errorMessagesFor(platform: NodeJS.Platform): Readonly<Record<ErrorCode, string>> {
  const mac = platform === 'darwin';
  return {
    no_api_key: mac
      ? 'Falta a chave da Groq — abra o Touch Speaker pela barra de menus'
      : 'Falta a chave da Groq — abra o Touch Speaker pela bandeja',
    invalid_api_key: 'Chave da Groq inválida',
    rate_limited: 'Limite gratuito da Groq atingido — tente em instantes',
    network_error: 'Sem conexão — tente de novo',
    provider_error: 'A Groq falhou — tente de novo',
    audio_too_large: 'Gravação longa demais',
    // FR-MAC-05: on macOS the way out is a System Settings panel. Short enough for two pill lines (~490 px, DESIGN §6.1).
    mic_denied: mac
      ? 'Sem permissão do microfone — Ajustes › Privacidade e Segurança › Microfone'
      : 'Sem permissão para usar o microfone',
    mic_unavailable: 'Microfone indisponível ou em uso',
    recorder_failed: 'Falha ao gravar',
    no_speech: '',
    // FR-MAC-07 / BR-009: the text stayed in the clipboard; the shortcut is the system's.
    paste_blocked: mac ? 'Texto copiado — cole com ⌘V' : 'Texto copiado — cole com Ctrl+V',
    session_timeout: '',
  };
}

const errorMessages = errorMessagesFor(process.platform);

export function errorMessage(code: ErrorCode): string {
  return errorMessages[code];
}
