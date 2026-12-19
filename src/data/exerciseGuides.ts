export type ExerciseGuide = {
  /** Músculo ou região-alvo principal (ex.: "Dorsal (largura)", "Peitoral superior") */
  target: string
  /** Músculos secundários (opcional) */
  secondary?: string
  /** Modo de execução direto em português brasileiro (1–2 frases) */
  how: string
  /** Dica prática ou erro comum a evitar (opcional) */
  tip?: string
}

const GUIDES: Record<string, ExerciseGuide> = {
  // ---------- Peito ----------
  'g-supino-reto-com-halteres': {
    target: 'Peitoral médio (geral)',
    secondary: 'Tríceps, deltoide anterior',
    how: 'Banco reto, pés firmes no chão e escápulas encaixadas. Desça os halteres ao lado do peito com cotovelos a ~45° do tronco e empurre de volta sem bater os pesos.',
    tip: 'Halteres permitem mais amplitude e poupam o punho em relação à barra reta.',
  },
  'g-supino-inclinado-com-halteres': {
    target: 'Peitoral superior (clavicular)',
    secondary: 'Deltoide anterior, tríceps',
    how: 'Banco a ~30°, escápulas travadas e peito aberto. Desça os halteres controlado ao lado da parte alta do peito (cotovelos ~45°) e empurre em linha firme.',
    tip: 'Punho alinhado com o antebraço (sem dobrar para trás); acima de 45° o ombro rouba demais.',
  },
  'g-supino-maquina': {
    target: 'Peitoral médio',
    secondary: 'Tríceps, deltoide anterior',
    how: 'Ajuste o banco para que as manoplas fiquem na linha do meio do peito. Mantenha as costas apoiadas, empurre até quase estender os cotovelos e volte em 2–3 s.',
    tip: 'Excelente estabilidade para treinar perto da falha sem depender de ajudante.',
  },
  'g-supino-inclinado-maquina': {
    target: 'Peitoral superior (clavicular)',
    secondary: 'Deltoide anterior, tríceps',
    how: 'Ajuste o assento para as alças ficarem na altura da clavícula. Empurre com escápulas encaixadas no encosto e controle bem a descida.',
    tip: 'Ótima troca rápida se os bancos e halteres estiverem ocupados.',
  },
  'g-supino-no-smith': {
    target: 'Peitoral médio',
    secondary: 'Tríceps, deltoide anterior',
    how: 'Posicione o banco reto com a barra descendo na linha dos mamilos. Controle a descida até perto do peito e empurre sem travar totalmente os cotovelos.',
    tip: 'Se sentir incômodo no punho por ser barra reta, prefira halteres ou máquina.',
  },
  'g-crucifixo-maquina-peck-deck': {
    target: 'Peitoral (adução horizontal)',
    how: 'Ajuste o banco para os ombros ficarem na linha das alças. Com os cotovelos levemente flexionados e fixos, feche os braços à frente apertando o peito e volte alongando controlado.',
    tip: 'Não deixe os ombros subirem nem descerem demais atrás a ponto de doer a frente do ombro.',
  },
  'g-crossover-polia-alta': {
    target: 'Peitoral inferior e médio',
    how: 'Polias acima da cabeça, dê um passo à frente para manter tensão. Com leve inclinação do tronco e cotovelos semiflexionados, traga as mãos para baixo e à frente.',
    tip: 'É isolador: use carga controlada (faixa 12–15 reps) e pause 1 s na contração.',
  },
  'g-crossover-polia-media': {
    target: 'Peitoral médio',
    how: 'Polias na altura do peito, um pé à frente para estabilidade. Feche os braços em arco à frente do esterno e volte abrindo em 2–3 s sem perder a tensão.',
    tip: 'Evite balançar o corpo para empurrar a carga.',
  },
  'g-paralelas-assistidas-graviton': {
    target: 'Peitoral inferior e tríceps',
    secondary: 'Deltoide anterior',
    how: 'Apoie os joelhos/pés na plataforma, incline levemente o tronco à frente e desça controlado até o braço ficar paralelo ao chão, depois empurre.',
    tip: 'A carga anotada é contrapeso de ajuda (menor = mais difícil). Amplitude vale mais que tirar ajuda.',
  },

  // ---------- Costas ----------
  'g-puxada-frontal': {
    target: 'Dorsal (largura)',
    secondary: 'Bíceps, trapézio inferior',
    how: 'Pegada um pouco mais larga que os ombros. Puxe a barra até a parte alta do peito levando os cotovelos para baixo e ligeiramente à frente.',
    tip: 'Cue: leve o cotovelo para o bolso de trás; evite jogar o tronco muito para trás.',
  },
  'g-puxada-frontal-pegada-neutra': {
    target: 'Dorsal (fibras inferiores e largura)',
    secondary: 'Bíceps, braquial',
    how: 'Use o triângulo ou barra paralela com as palmas voltadas uma para a outra. Puxe até o topo do peito mantendo o tronco quase reto e alongue bem no topo.',
    tip: 'Pegada neutra costuma ser mais confortável para ombros e punhos.',
  },
  'g-puxada-unilateral': {
    target: 'Dorsal (largura, foco unilateral)',
    secondary: 'Bíceps, core',
    how: 'Ajoelhado ou sentado com pegada neutra, puxe o cabo trazendo o cotovelo junto à lateral do tronco até a altura da cintura.',
    tip: 'Ajuda a corrigir assimetrias entre os lados e exige pouca fila na academia.',
  },
  'g-barra-fixa': {
    target: 'Dorsal (largura)',
    secondary: 'Bíceps, antebraço, core',
    how: 'Pendure-se na barra com pegada um pouco aberta. Puxe o peito em direção à barra levando os cotovelos para baixo e desça até alongar bem.',
    tip: 'Evite balançar as pernas (kipping); qualidade de repetição vale mais que quantidade.',
  },
  'g-barra-fixa-assistida': {
    target: 'Dorsal (largura)',
    secondary: 'Bíceps, core',
    how: 'Use o graviton para compensar parte do peso corporal. Suba até o queixo passar a linha das mãos e desça em 2 s alongando totalmente.',
    tip: 'A carga anotada é contrapeso de ajuda (menor = mais difícil).',
  },
  'g-remada-articulada': {
    target: 'Costas médias e dorsal (espessura)',
    secondary: 'Bíceps, deltoide posterior',
    how: 'Peito firme no apoio, puxe as alças trazendo os cotovelos para trás e apertando as escápulas no final.',
    tip: 'Controle a volta por 2 s sem deixar o ombro despencar para frente.',
  },
  'g-remada-cavalinho': {
    target: 'Costas médias, romboides e trapézio',
    secondary: 'Dorsal, bíceps, lombar',
    how: 'Coluna neutra e peito apoiado (ou tronco inclinado firme). Puxe o peso em direção ao abdômen apertando as escápulas e controle a descida.',
    tip: 'Se for livre sem apoio, mantenha o abdômen travado e não dê tranco com a lombar.',
  },
  'g-remada-curvada-com-barra': {
    target: 'Costas médias e dorsal (espessura)',
    secondary: 'Lombar, bíceps, posterior de coxa',
    how: 'Incline o tronco a ~45° com coluna neutra e joelhos destravados. Puxe a barra em direção ao umbigo e desça controlado.',
    tip: 'Se a lombar cansar antes das costas, troque por remada articulada ou cavalinho apoiada.',
  },
  'g-remada-unilateral-com-halter': {
    target: 'Dorsal (espessura e fibras baixas)',
    secondary: 'Bíceps, deltoide posterior, core',
    how: 'Apoie mão e joelho no banco (ou mão num apoio firme), coluna reta. Puxe o halter em arco em direção ao quadril, mantendo o cotovelo próximo ao corpo.',
    tip: 'Cue: puxe com o cotovelo para o quadril, não com a mão para o ombro.',
  },
  'g-remada-baixa-polia': {
    target: 'Dorsal e costas médias',
    secondary: 'Bíceps, deltoide posterior',
    how: 'Sentado com joelhos levemente dobrados e coluna neutra. Puxe o triângulo até o abdômen baixo abrindo o peito e pause 1 s atrás.',
    tip: 'Evite balançar o tronco para trás no início da puxada.',
  },
  'g-remada-maquina': {
    target: 'Costas médias e dorsal',
    secondary: 'Bíceps, deltoide posterior',
    how: 'Peito colado no encosto, puxe as alças trazendo os cotovelos para trás e controlando a extensão à frente.',
    tip: 'Ótima opção quando o corpo já está cansado dos exercícios livres.',
  },
  'g-remada-apoiada-no-banco': {
    target: 'Costas médias e trapézio médio',
    secondary: 'Deltoide posterior, bíceps',
    how: 'Deite de peito em um banco inclinado (~30–45°) com halteres. Puxe os cotovelos para cima e para trás sem tirar o peito do apoio.',
    tip: 'Zera o uso da lombar e impede roubo com o tronco.',
  },

  // ---------- Ombros ----------
  'g-desenvolvimento-com-halteres': {
    target: 'Deltoide anterior (frente do ombro)',
    secondary: 'Deltoide lateral, tríceps',
    how: 'Banco vertical (ou ~75–85°), pés firmes e lombar apoiada. Empurre os halteres acima da cabeça e desça controlado até a altura das orelhas/queixo.',
    tip: 'Pegada semineutra (palmas levemente viradas uma para a outra) poupa ombro e punho.',
  },
  'g-desenvolvimento-maquina': {
    target: 'Deltoide anterior',
    secondary: 'Deltoide lateral, tríceps',
    how: 'Ajuste o banco para as alças partirem da linha dos ombros/queixo. Empurre mantendo as costas apoiadas e desça em 2–3 s.',
    tip: 'Ótima alternativa estável para progredir carga com segurança.',
  },
  'g-desenvolvimento-no-smith': {
    target: 'Deltoide anterior',
    secondary: 'Deltoide lateral, tríceps',
    how: 'Banco quase vertical com a barra descendo à frente do rosto até a linha do queixo. Empurre firme sem hiperestender a lombar.',
    tip: 'Se o punho reclamar na barra reta, volte para os halteres.',
  },
  'g-elevacao-lateral-com-halteres': {
    target: 'Deltoide lateral (largura do ombro)',
    how: 'Em pé ou sentado, incline levemente o tronco à frente e eleve os halteres no plano da escápula (~30° à frente) até a altura dos ombros.',
    tip: 'Controle a descida por 2 s; carga alta demais só joga o esforço para o trapézio.',
  },
  'g-elevacao-lateral-na-polia': {
    target: 'Deltoide lateral (tensão constante)',
    how: 'Polia baixa (passando à frente ou por trás do corpo), braço levemente dobrado. Eleve até a altura do ombro e segure o retorno devagar.',
    tip: 'Mantém tensão alta mesmo na parte inicial do movimento (diferente do halter).',
  },
  'g-elevacao-lateral-maquina': {
    target: 'Deltoide lateral',
    how: 'Alinhe o eixo da máquina com os ombros e empurre as almofadas com os cotovelos até a linha lateral do tronco, sem encolher o trapézio.',
    tip: 'Excelente para manter execução limpa e buscar pump no final do treino.',
  },
  'g-crucifixo-invertido-peck-deck': {
    target: 'Deltoide posterior',
    secondary: 'Trapézio médio, romboides',
    how: 'De frente para o encosto, peito apoiado e braços quase estendidos na altura dos ombros. Abra para trás sem dobrar muito o cotovelo.',
    tip: 'Pense em "afastar as mãos para os lados", não em puxar para trás com o trapézio.',
  },
  'g-crucifixo-invertido-com-halteres': {
    target: 'Deltoide posterior',
    secondary: 'Trapézio médio, romboides',
    how: 'Tronco inclinado (ou peito apoiado no banco inclinado), braços soltos abaixo do peito. Abra os halteres lateralmente até a linha das costas.',
    tip: 'Mantenha o pescoço alinhado e evite dar embalo com a lombar.',
  },
  'g-face-pull': {
    target: 'Deltoide posterior e manguito rotador',
    secondary: 'Trapézio médio e inferior',
    how: 'Polia na altura do rosto com corda. Puxe em direção à testa/olhos abrindo a corda e girando os punhos para trás no final.',
    tip: 'Use carga controlada para não compensar inclinando o corpo para trás.',
  },

  // ---------- Bíceps ----------
  'g-rosca-direta-barra-w': {
    target: 'Bíceps braquial',
    secondary: 'Braquial, antebraço',
    how: 'Cotovelos estáveis ao lado do corpo, suba a barra W sem balançar o tronco e desça em 2–3 s até estender quase por completo.',
    tip: 'A angulação da barra W reduz a sobrecarga no punho comparada à barra reta.',
  },
  'g-rosca-direta-com-halteres': {
    target: 'Bíceps braquial',
    secondary: 'Braquial, antebraço',
    how: 'Em pé ou sentado, palmas para frente. Suba os halteres mantendo o cotovelo parado junto à costela e controle bem a descida.',
    tip: 'Permite rotação natural do punho durante a subida.',
  },
  'g-rosca-alternada': {
    target: 'Bíceps braquial (supinação)',
    secondary: 'Braquial, antebraço',
    how: 'Suba um halter por vez girando a palma para cima conforme o braço dobra. Desça controlado antes de trocar o lado.',
    tip: 'Evite inclinar o tronco para o lado para ajudar a subir o peso.',
  },
  'g-rosca-martelo': {
    target: 'Braquial e braquiorradial (antebraço)',
    secondary: 'Bíceps braquial',
    how: 'Pegada neutra (palmas viradas uma para a outra) durante todo o movimento. Suba até o antebraço encostar perto do ombro e desça devagar.',
    tip: 'Dá espessura ao braço e fortalece diretamente o antebraço.',
  },
  'g-rosca-martelo-na-polia-corda': {
    target: 'Braquial e braquiorradial (antebraço)',
    secondary: 'Bíceps braquial',
    how: 'Polia baixa com corda, pegada neutra e cotovelos fixos. Suba firme mantendo tensão contínua na descida.',
    tip: 'Boa opção para bi-sets rápidos direto na polia.',
  },
  'g-rosca-scott': {
    target: 'Bíceps braquial (ênfase no início da flexão)',
    how: 'Braços bem apoiados no banco Scott (sem espaço sob as axilas). Desça controlado quase até estender e suba apertando o bíceps.',
    tip: 'Evite despencar o peso no fundo para proteger o tendão distal do bíceps.',
  },
  'g-rosca-na-polia': {
    target: 'Bíceps braquial (tensão constante)',
    secondary: 'Braquial',
    how: 'Polia baixa com barra W/curta ou corda. Mantenha cotovelos parados ao lado do tronco, contraia no topo e desça em 2 s.',
    tip: 'Tensão constante do início ao fim; ótimo para repetições mais altas (12–15).',
  },
  'g-rosca-bayesiana-na-polia': {
    target: 'Bíceps braquial (cabeça longa alongada)',
    how: 'De costas para a polia baixa, um passo à frente para o braço ficar ligeiramente atrás do tronco. Flexione o cotovelo mantendo-o fixo atrás.',
    tip: 'O alongamento inicial forte gera excelente estímulo mesmo com cargas mais leves.',
  },
  'g-rosca-inclinada': {
    target: 'Bíceps braquial (cabeça longa alongada)',
    how: 'Banco a ~45–60°, braços pendendo verticalmente atrás da linha do tronco. Suba os halteres sem levar o cotovelo para frente.',
    tip: 'Controle o fundo da repetição — é onde o exercício mais entrega resultado.',
  },

  // ---------- Tríceps ----------
  'g-triceps-na-polia-corda': {
    target: 'Tríceps (cabeça lateral e medial)',
    how: 'Polia alta com corda, cotovelos colados ao corpo e tronco firme. Estenda empurrando para baixo e abrindo levemente as pontas da corda no final.',
    tip: 'Não deixe os cotovelos subirem ou abrirem na hora de empurrar.',
  },
  'g-triceps-na-polia-barra': {
    target: 'Tríceps (geral, mais carga)',
    how: 'Polia alta com barra reta ou V. Cotovelos travados ao lado das costelas, estenda totalmente os braços e retorne até ~90°.',
    tip: 'Permite usar um pouco mais de carga estável que a corda.',
  },
  'g-triceps-unilateral-na-polia': {
    target: 'Tríceps (foco unilateral)',
    how: 'Com pegada direta ou no cabo sem acessório, estenda um braço por vez mantendo o cotovelo parado junto ao tronco.',
    tip: 'Excelente para equalizar força entre o braço direito e o esquerdo.',
  },
  'g-triceps-overhead-na-polia': {
    target: 'Tríceps (cabeça longa)',
    how: 'De costas para a polia com corda, tronco firme inclinado à frente e cotovelos apontando para frente/cima. Estenda os braços e volte alongando bem.',
    tip: 'Trabalha o tríceps em posição alongada — prioridade para ganho de volume.',
  },
  'g-triceps-frances-com-halter': {
    target: 'Tríceps (cabeça longa)',
    how: 'Sentado com apoio nas costas, segure o halter acima da cabeça com as duas mãos. Dobre os cotovelos descendo o peso atrás da nuca e estenda.',
    tip: 'Mantenha os cotovelos apontando para o teto, sem abrir demais para os lados.',
  },
  'g-triceps-frances': {
    target: 'Tríceps (cabeça longa)',
    how: 'Acima da cabeça com halter ou barra W, flexione apenas os cotovelos descendo atrás da cabeça e retorne até a extensão completa.',
    tip: 'Mantenha o abdômen firme para não arquear a lombar.',
  },

  // ---------- Antebraço ----------
  'g-rolo-de-antebraco': {
    target: 'Flexores e extensores do antebraço',
    secondary: 'Pegada / punho',
    how: 'Segure o bastão na altura dos ombros (ou com braços apoiados) e enrole a corda subindo e depois descendo devagar sem soltar o controle.',
    tip: '1 série = 1 ciclo completo (sobe + desce). Fortalece muito a estabilidade do punho.',
  },
  'g-rosca-inversa-barra-w': {
    target: 'Extensores do antebraço e braquiorradial',
    secondary: 'Bíceps',
    how: 'Pegada pronada (palmas para baixo) na barra W. Cotovelos fixos ao lado do corpo, suba e desça controlado em 2 s.',
    tip: 'A barra W alivia o desconforto nos punhos.',
  },
  'g-rosca-inversa': {
    target: 'Extensores do antebraço e braquiorradial',
    secondary: 'Bíceps',
    how: 'Pegada pronada (palmas para baixo). Mantenha os cotovelos estáveis e controle bem o retorno.',
    tip: 'Prefira a barra W para poupar os punhos.',
  },
  'g-rosca-de-punho': {
    target: 'Flexores do antebraço',
    how: 'Antebraços apoiados na coxa ou no banco, palmas para cima. Deixe o halter rolar suavemente até os dedos e flexione o punho para cima.',
    tip: 'Amplitude completa fortalece tendões e pegada.',
  },
  'g-farmer-walk': {
    target: 'Pegada, antebraço e trapézio',
    secondary: 'Core e estabilizadores',
    how: 'Segure dois halteres pesados, ombros para trás, peito alto e abdômen firme. Caminhe por 30–40 s com passos curtos e controlados.',
    tip: 'Excelente para pegada e estabilidade geral sem dobrar o punho.',
  },

  // ---------- Quadríceps ----------
  'g-agachamento-hack': {
    target: 'Quadríceps',
    secondary: 'Glúteos',
    how: 'Costas e lombar totalmente apoiadas no encosto, pés na largura dos ombros. Desça em 2–3 s com boa amplitude e empurre pelo meio do pé.',
    tip: 'Solte o ar ao empurrar (evite prender a respiração) e descanse sentado se sentir tontura.',
  },
  'g-agachamento-no-smith': {
    target: 'Quadríceps e glúteos',
    how: 'Pés ligeiramente à frente da barra, coluna neutra. Desça controlado até pelo menos 90° nos joelhos e suba soltando o ar.',
    tip: 'Trave bem a barra ao finalizar e não levante rápido se sentir tontura.',
  },
  'g-agachamento-livre': {
    target: 'Quadríceps e glúteos',
    secondary: 'Core, eretores da espinha',
    how: 'Barra apoiada no trapézio, pés na largura dos ombros. Desça mantendo joelhos alinhados com a ponta dos pés e empurre o chão para subir.',
    tip: 'Solte o ar no terço final da subida.',
  },
  'g-agachamento-goblet': {
    target: 'Quadríceps e glúteos',
    secondary: 'Core',
    how: 'Segure um halter vertical junto ao peito. Desça com o tronco ereto empurrando os joelhos para fora e suba firme.',
    tip: 'Ótimo para aprender o padrão de agachamento com segurança.',
  },
  'g-leg-press-horizontal': {
    target: 'Quadríceps e glúteos (varia com altura dos pés)',
    how: 'Pés baixos = mais quadríceps; pés altos e afastados = mais glúteo e posterior. Empurre sem travar completamente os joelhos no topo.',
    tip: 'Muito mais amigável à pressão arterial do que o leg press 45°. Solte o ar ao empurrar.',
  },
  'g-hack-invertido': {
    target: 'Glúteos e posterior (com suporte de quadríceps)',
    how: 'De frente para o encosto do hack, pés afastados na plataforma. Desça empurrando o quadril para trás e suba contraindo o glúteo.',
    tip: 'Mantenha coluna neutra durante toda a amplitude.',
  },
  'g-cadeira-extensora': {
    target: 'Quadríceps (foco em reto femoral)',
    how: 'Encosto firme, joelho alinhado ao eixo da máquina e rolo acima do tornozelo. Estenda as pernas, segure 1 s em cima e desça em 2–3 s.',
    tip: 'Ótimo exercício sentado para isolar quadríceps sem sobrecarga sistêmica.',
  },
  'g-afundo': {
    target: 'Quadríceps e glúteos (unilateral)',
    how: 'Um pé à frente e outro atrás. Desça o joelho de trás em direção ao chão mantendo o tronco estável e empurre com a perna da frente.',
    tip: 'Dê passos firmes e descanse sentado se sentir tontura.',
  },
  'g-bulgaro': {
    target: 'Glúteos e quadríceps (unilateral)',
    how: 'Peito do pé de trás apoiado num banco. Desça controlado flexionando a perna da frente e empurre pelo calcanhar/meio do pé.',
    tip: 'Tronco levemente inclinado à frente enfatiza glúteo; mais reto enfatiza quadríceps.',
  },

  // ---------- Posterior ----------
  'g-cadeira-flexora': {
    target: 'Posterior de coxa (isquiotibiais)',
    how: 'Ajuste o rolo acima do calcanhar e trave bem a almofada sobre as coxas. Flexione o joelho até o fim e retorne devagar.',
    tip: 'Trabalha o posterior em posição alongada e reduz queda de pressão ao levantar.',
  },
  'g-mesa-flexora': {
    target: 'Posterior de coxa (isquiotibiais)',
    how: 'Deite de barriga para baixo com o joelho na linha do eixo da máquina. Flexione até perto do glúteo mantendo o quadril colado no banco.',
    tip: 'Evite levantar o quadril do banco; ao acabar, sente-se alguns segundos antes de levantar.',
  },
  'g-stiff-com-halteres': {
    target: 'Posterior de coxa e glúteos',
    secondary: 'Eretores da espinha',
    how: 'Joelhos levemente flexionados e fixos, coluna neutra. Empurre o quadril para trás descendo os halteres rente às pernas até alongar o posterior e suba contraindo o glúteo.',
    tip: 'Não precisa ir até o chão; pare quando o quadril parar de ir para trás. Descanse sentado se sentir tontura.',
  },
  'g-stiff': {
    target: 'Posterior de coxa e glúteos',
    secondary: 'Eretores da espinha',
    how: 'Com halteres ou barra, mantenha coluna neutra e desça empurrando o quadril para trás até sentir alongar bem o posterior.',
    tip: 'Pare a descida antes da lombar arredondar.',
  },
  'g-stiff-no-smith': {
    target: 'Posterior de coxa e glúteos',
    secondary: 'Eretores da espinha',
    how: 'Coluna neutra e joelhos levemente dobrados. Desça a barra rente às coxas empurrando o quadril para trás e suba firme.',
    tip: 'Descanse sentado alguns segundos se sentir tontura.',
  },
  'g-levantamento-terra-romeno': {
    target: 'Posterior de coxa e glúteos',
    secondary: 'Lombar, pegada',
    how: 'Semelhante ao stiff, com joelhos dobrando um pouco mais para empurrar o quadril bem para trás. Mantenha o peso colado ao corpo.',
    tip: 'Solte o ar na subida; evite hiperestender as costas no topo.',
  },

  // ---------- Glúteos ----------
  'g-elevacao-pelvica-maquina': {
    target: 'Glúteo máximo',
    secondary: 'Posterior de coxa',
    how: 'Escápulas apoiadas no encosto e cinto bem preso no quadril. Empurre pelos calcanhares até alinhar quadril e joelhos e segure 1 s apertando o glúteo.',
    tip: 'Queixo levemente para baixo (olhando à frente) ajuda a não forçar a lombar.',
  },
  'g-elevacao-pelvica-no-smith': {
    target: 'Glúteo máximo',
    secondary: 'Posterior de coxa',
    how: 'Costas apoiadas num banco estável e colchonete na barra. Suba até alinhar o tronco com as coxas, segurando 1 s no topo.',
    tip: 'Ajuste os pés para que as canelas fiquem verticais no topo.',
  },
  'g-elevacao-pelvica': {
    target: 'Glúteo máximo',
    secondary: 'Posterior de coxa',
    how: 'Escápulas firmes no banco, peso sobre o quadril. Suba empurrando pelos calcanhares e segure 1 s em cima.',
    tip: 'Evite arquear a lombar além da linha reta do tronco.',
  },

  // ---------- Adutores / Abdutores ----------
  'g-cadeira-abdutora': {
    target: 'Glúteo médio e mínimo (lateral do quadril)',
    how: 'Sente com postura firme (ou incline levemente o tronco à frente para mais glúteo). Abra as pernas controlado e volte sem soltar o peso.',
    tip: 'Pause 1 s aberto para aumentar a ativação.',
  },
  'g-cadeira-adutora': {
    target: 'Adutores (parte interna da coxa)',
    how: 'Ajuste a abertura inicial confortável, feche as pernas controlando o movimento e volte devagar.',
    tip: 'Evite despencar as pernas de volta na fase excêntrica.',
  },
  'g-abducao-na-polia': {
    target: 'Glúteo médio (lateral do quadril)',
    how: 'Tornozeleira presa na polia baixa, segure num apoio. Afaste a perna lateralmente mantendo o tronco reto e sem girar o pé para fora.',
    tip: 'Boa opção se a cadeira abdutora estiver ocupada.',
  },
  'g-aducao-na-polia': {
    target: 'Adutores (parte interna da coxa)',
    how: 'Tornozeleira na polia baixa, segure num apoio lateral. Traga a perna de fora cruzando à frente da perna de apoio, com tronco firme.',
    tip: 'Evite balançar o corpo; controle bem o retorno.',
  },
  'g-hiperextensao-banco-lombar': {
    target: 'Glúteos e posterior de coxa',
    secondary: 'Eretores da espinha',
    how: 'Apoio abaixo da dobra do quadril. Desça com controle e suba apertando o glúteo sem hiperestender a lombar no topo.',
    tip: 'Para focar mais no glúteo, mantenha a parte alta das costas levemente arredondada.',
  },

  // ---------- Panturrilha ----------
  'g-panturrilha-sentado': {
    target: 'Sóleo (panturrilha profunda)',
    how: 'Almofada firme acima dos joelhos. Desça o calcanhar até o máximo alongamento, pause 1 s embaixo e empurre até o topo.',
    tip: 'Com joelho dobrado, o foco é no sóleo; pausa embaixo tira o impulso elástico.',
  },
  'g-panturrilha-no-leg-press': {
    target: 'Gastrocnêmio (volume da panturrilha)',
    how: 'Pontas dos pés na borda da plataforma com joelhos quase estendidos (mas sem travar). Alongue bem atrás e empurre até o final.',
    tip: 'Ótima opção para subir carga com conforto.',
  },
  'g-panturrilha-em-pe': {
    target: 'Gastrocnêmio (volume da panturrilha)',
    how: 'Corpo alinhado e joelhos estendidos. Pause 1 s no ponto mais baixo alongado e suba controlando.',
    tip: 'Amplitude completa supera carga exagerada com repetições curtas.',
  },

  // ---------- Abdômen / Core ----------
  'g-abdominal-maquina': {
    target: 'Reto abdominal',
    how: 'Enrole o tronco trazendo as costelas em direção ao quadril (não puxe só com os braços) e volte devagar mantendo tensão.',
    tip: 'Solte o ar ao contrair para ativar melhor o abdômen.',
  },
  'g-abdominal-na-polia': {
    target: 'Reto abdominal (com progressão de carga)',
    how: 'Ajoelhado de frente ou costas para a polia alta com corda ao lado das orelhas. Flexione a coluna enrolando o peito para baixo, mantendo o quadril parado.',
    tip: 'Evite apenas sentar nos calcanhares — o movimento é de enrolar a coluna.',
  },
  'g-abdominal-no-banco-declinado': {
    target: 'Reto abdominal',
    how: 'Pés presos, desça controlado e suba enrolando o tronco (sem dar tranco com a lombar).',
    tip: 'Segure uma anilha no peito quando quiser progredir a carga.',
  },
  'g-abdominal-supra': {
    target: 'Reto abdominal (porção superior)',
    how: 'Deitado com joelhos dobrados, tire as escápulas do chão aproximando as costelas do quadril e solte o ar.',
    tip: 'Mãos leves atrás da cabeça, sem puxar o pescoço.',
  },
  'g-obliquo-no-banco-lombar': {
    target: 'Oblíquos (lateral do abdômen)',
    how: 'De lado no banco romano/lombar, desça controlado e suba lateralmente contraindo a lateral do tronco.',
    tip: 'Faça os dois lados de forma igual, sem girar o tronco.',
  },
  'g-prancha': {
    target: 'Core (estabilidade anterior)',
    how: 'Antebraços no chão sob os ombros, glúteo e abdômen firmes mantendo o corpo em linha reta (sem deixar o quadril cair).',
    tip: 'Respire de forma constante em vez de prender o ar.',
  },
  'g-elevacao-de-pernas': {
    target: 'Reto abdominal (porção inferior)',
    how: 'Pendurado ou apoiado nas paralelas, eleve os joelhos ou pernas enrolando a pelve para cima no final do movimento.',
    tip: 'Se não enrolar a pelve, quem trabalha mais é o flexor do quadril.',
  },
  'g-roda-abdominal': {
    target: 'Core e reto abdominal (antiextensão)',
    how: 'De joelhos, role para frente mantendo abdômen e glúteos travados (sem arquear a lombar) e volte contraindo o abdômen.',
    tip: 'Comece com amplitude curta e aumente conforme ganhar controle.',
  },
}

// Aliases para exercícios customizados já existentes na conta do Caio no Supabase
const ALIASES: Record<string, string> = {
  'c-remada-articulada': 'g-remada-articulada',
  'c-paralela-graviton': 'g-paralelas-assistidas-graviton',
  'c-rosca-direta-barra-w': 'g-rosca-direta-barra-w',
  'c-rosca-martelo-polia-corda': 'g-rosca-martelo-na-polia-corda',
  'c-rolo-de-antebraco': 'g-rolo-de-antebraco',
  'c-leg-press-horizontal-pes-baixos': 'g-leg-press-horizontal',
  'c-hack-invertido': 'g-hack-invertido',
  'c-elevacao-pelvica-smith': 'g-elevacao-pelvica-no-smith',
  'c-abdominal-banco-declinado': 'g-abdominal-no-banco-declinado',
  'c-obliquo-banco-lombar': 'g-obliquo-no-banco-lombar',
  'c-stiff-no-smith': 'g-stiff-no-smith',
  'c-aducao-na-polia': 'g-aducao-na-polia',
  'c-hiperextensao-banco-lombar': 'g-hiperextensao-banco-lombar',
}

export function getExerciseGuide(exerciseId: string, fallbackMuscle?: string): ExerciseGuide | null {
  const key = ALIASES[exerciseId] ?? exerciseId
  if (GUIDES[key]) return GUIDES[key]
  if (fallbackMuscle) return { target: fallbackMuscle, how: '' }
  return null
}
