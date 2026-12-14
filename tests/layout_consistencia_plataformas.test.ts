import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  AbaKey,
  TODAS_AS_ABAS,
  ORDEM_ABAS_PADRAO,
} from '../src/models/abas';
import { COLORS } from '../src/theme/colors';
import { magias, talentos } from '../src/data';

describe('Consistência de Layout, Temas e Plataformas (Android / Windows)', () => {
  it('deve possuir todas as 9 abas cadastradas com título e ícone válidos', () => {
    const chavesEsperadas: AbaKey[] = [
      'dados_cadastrais',
      'atributos',
      'pericias',
      'habilidades_raca',
      'habilidades_classe',
      'manobras',
      'talentos',
      'magias',
      'equipamentos',
    ];

    assert.strictEqual(Object.keys(TODAS_AS_ABAS).length, 9);

    for (const key of chavesEsperadas) {
      const aba = TODAS_AS_ABAS[key];
      assert.ok(aba, `Aba ${key} deve estar registrada`);
      assert.strictEqual(aba.key, key);
      assert.strictEqual(typeof aba.titulo, 'string');
      assert.strictEqual(aba.titulo.length > 0, true);
      assert.strictEqual(typeof aba.icone, 'string');
      assert.strictEqual(aba.icone.length > 0, true);
    }
  });

  it('deve garantir que a ordem padrão de abas contém todas as abas sem duplicatas', () => {
    assert.strictEqual(ORDEM_ABAS_PADRAO.length, 9);

    const setAbas = new Set(ORDEM_ABAS_PADRAO);
    assert.strictEqual(setAbas.size, 9, 'Não deve haver chaves duplicadas na ordem padrão');

    for (const key of ORDEM_ABAS_PADRAO) {
      assert.ok(TODAS_AS_ABAS[key], `Chave ${key} em ORDEM_ABAS_PADRAO deve existir em TODAS_AS_ABAS`);
    }

    assert.strictEqual(ORDEM_ABAS_PADRAO[0], 'dados_cadastrais');
  });

  it('deve simular movimentação e ordenação de abas sem perda de integridade', () => {
    let ordem: AbaKey[] = [...ORDEM_ABAS_PADRAO];

    // Mover 'magias' (índice 7) para o índice 0
    const itemAMover = 'magias';
    const indexOrigem = ordem.indexOf(itemAMover);
    ordem.splice(indexOrigem, 1);
    ordem.unshift(itemAMover);

    assert.strictEqual(ordem[0], 'magias');
    assert.strictEqual(ordem.length, 9);
    assert.strictEqual(new Set(ordem).size, 9);

    // Mover para baixo
    const idx = ordem.indexOf('magias');
    const proximoIdx = idx + 1;
    const temp = ordem[proximoIdx];
    ordem[proximoIdx] = ordem[idx];
    ordem[idx] = temp;

    assert.strictEqual(ordem[1], 'magias');
  });

  it('deve validar paleta de cores consistente para ambas as plataformas', () => {
    const hexColorRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

    const coresObrigatorias: (keyof typeof COLORS)[] = [
      'primary',
      'primaryDark',
      'gold',
      'background',
      'surface',
      'surfaceVariant',
      'border',
      'text',
      'textSecondary',
      'white',
      'danger',
      'success',
    ];

    for (const corKey of coresObrigatorias) {
      const valor = COLORS[corKey];
      assert.ok(valor, `Cor ${corKey} deve estar definida no tema`);
      assert.match(
        valor,
        hexColorRegex,
        `Cor ${corKey} (${valor}) deve ser um código hexadecimal válido`
      );
    }

    // Sucesso usado para "✓ Adicionado"
    assert.strictEqual(COLORS.success, '#2E6B3E');
  });

  it('deve verificar conformidade com a nomenclatura de Tormenta RPG (sem vícios de DnD)', () => {
    // Verificar que todas as magias possuem nível numérico (0 a 9)
    for (const m of magias) {
      assert.strictEqual(typeof m.nivel, 'number', `Magia ${m.nome} deve ter nível numérico`);
      assert.ok(m.nivel >= 0 && m.nivel <= 9, `Magia ${m.nome} nível ${m.nivel} fora da faixa 0-9`);
      assert.strictEqual(
        (m as any).circulo,
        undefined,
        `Magia ${m.nome} não deve usar a propriedade 'circulo'`
      );
    }

    // Verificar que não há termos proibidos de DnD 5e nos nomes de talentos
    const termosProibidos = [
      'círculo de magia',
      'espaços de magia',
      'descanso longo',
      'descanso curto',
      'pontos de feitiçaria',
    ];

    for (const t of talentos) {
      const nomeLower = t.nome.toLowerCase();
      for (const termo of termosProibidos) {
        assert.strictEqual(
          nomeLower.includes(termo),
          false,
          `Talento '${t.nome}' contém termo proibido '${termo}'`
        );
      }
    }
  });

  it('deve garantir alinhamento e consistência de inputs comuns e botões entre plataformas', () => {
    // Valida estaticamente no código fonte do CommonInput e AbaEquipamentos os padrões de alinhamento
    const fs = require('node:fs');
    const path = require('node:path');

    const commonInputSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/CommonInput.tsx'),
      'utf8'
    );
    // CampoTexto e CampoInteiro devem possuir labelRow com minHeight e textInput padronizado com altura fixa
    assert.ok(commonInputSrc.includes('styles.labelRow'), 'CampoInteiro e CampoTexto devem usar labelRow');
    assert.ok(commonInputSrc.includes('height: 42'), 'Inputs devem ter altura padronizada de 42px');
    assert.ok(commonInputSrc.includes('minHeight: 22'), 'labelRow deve ter minHeight consistente');

    const abaEquipamentosSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/AbaEquipamentos.tsx'),
      'utf8'
    );
    assert.ok(
      abaEquipamentosSrc.includes('Outros Bônus (Ataque)'),
      'Label da arma deve ser conciso e alinhado com Dano'
    );
    assert.ok(
      abaEquipamentosSrc.includes("alignItems: 'flex-end'"),
      'Linhas de equipamentos devem alinhar os campos pela base'
    );

    const abaAtributosSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/AbaAtributos.tsx'),
      'utf8'
    );
    assert.ok(
      abaAtributosSrc.includes('desktop3ColRow'),
      'AbaAtributos deve possuir layout responsivo em 3 colunas no Windows Desktop'
    );
    assert.ok(
      abaAtributosSrc.includes('atributosGridMobile'),
      'AbaAtributos deve possuir grade compacta de atributos no celular'
    );
    const idxAtributos = abaAtributosSrc.indexOf('{cardAtributosBasicos}');
    const idxRecursos = abaAtributosSrc.indexOf('{cardRecursos}');
    const idxCa = abaAtributosSrc.indexOf('{cardCa}');
    const idxResistencias = abaAtributosSrc.indexOf('{cardResistencias}');
    assert.ok(
      idxAtributos > 0 && idxAtributos < idxRecursos && idxRecursos < idxCa && idxCa < idxResistencias,
      'AbaAtributos deve exibir Atributos, depois PV/PM/PE, depois CA como primeiro item da 3ª coluna e Resistências'
    );
    assert.ok(
      abaAtributosSrc.includes('handleAplicarTodasSugestoes'),
      'AbaAtributos deve possuir ação para aplicar todas as sugestões pendentes (PV, PM e BBA) de uma vez'
    );

    // Validação das otimizações responsivas nas demais abas (onLayout + breakpoints Desktop/Mobile)
    const abasResponsivas = [
      { arquivo: 'AbaPericias.tsx', marcador: 'duasColunasWrap' },
      { arquivo: 'AbaHabilidadesRaca.tsx', marcador: 'itemSubCard2Col' },
      { arquivo: 'AbaHabilidadesClasse.tsx', marcador: 'itemSubCard2Col' },
      { arquivo: 'AbaManobras.tsx', marcador: 'itemSubCard2Col' },
      { arquivo: 'AbaTalentos.tsx', marcador: 'itemSubCard2Col' },
      { arquivo: 'AbaMagias.tsx', marcador: 'magiasGrid2Col' },
      { arquivo: 'AbaEquipamentos.tsx', marcador: 'desktop2ColRow' },
    ];

    for (const aba of abasResponsivas) {
      const src = fs.readFileSync(
        path.resolve(__dirname, `../src/components/${aba.arquivo}`),
        'utf8'
      );
      assert.ok(
        src.includes('onLayout={handleLayout}'),
        `${aba.arquivo} deve medir a largura real do painel via onLayout (suporte a Split View e Mobile)`
      );
      assert.ok(
        src.includes(aba.marcador),
        `${aba.arquivo} deve conter o layout responsivo ${aba.marcador}`
      );
    }
  });

  it('deve validar o layout responsivo da Sessão Online (Home, PainelMesa e FichaDetalheScreen)', () => {
    const fs = require('node:fs');
    const path = require('node:path');

    // 1. Home (ListaFichasScreen) com 3 abas incluindo Mesas Online e modais de mesa
    const homeSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/screens/ListaFichasScreen.tsx'),
      'utf8'
    );
    assert.ok(homeSrc.includes("abaAtiva === 'mesas'"), 'Home deve possuir a 3ª aba Mesas Online');
    assert.ok(homeSrc.includes('Mesas Online'), 'Home deve exibir rótulo Mesas Online');
    assert.ok(homeSrc.includes('+ Criar Mesa (Mestre)'), 'Aba Mesas deve ter ação Criar Mesa (Mestre)');
    assert.ok(homeSrc.includes('Entrar com Código'), 'Aba Mesas deve ter ação Entrar com Código');
    assert.ok(homeSrc.includes('Escolher Ficha para a Mesa'), 'Aba Mesas deve possuir modal de seleção de ficha');
    assert.ok(homeSrc.includes('🟢 Ao Vivo') && homeSrc.includes('⚪ Pausada'), 'Cards devem indicar status Ao Vivo / Pausada');

    // 2. PainelMesa com as 3 mini-abas (Rolar, Log, Grupo) e bandeja interativa
    const painelSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/PainelMesa.tsx'),
      'utf8'
    );
    assert.ok(painelSrc.includes('[4, 6, 8, 10, 12, 20, 100]'), 'Bandeja deve conter d4 a d100');
    assert.ok(painelSrc.includes('🎲 Rolar'), 'PainelMesa deve possuir mini-aba Rolar');
    assert.ok(painelSrc.includes('📜 Log'), 'PainelMesa deve possuir mini-aba Log');
    assert.ok(painelSrc.includes('👥 Grupo'), 'PainelMesa deve possuir mini-aba Grupo');
    assert.ok(painelSrc.includes('montarFormulaDaBandeja'), 'Bandeja deve acumular dados via montarFormulaDaBandeja');
    assert.ok(painelSrc.includes('FALHA CRÍTICA'), 'Log deve destacar selos de crítico/falha crítica');
    assert.ok(painelSrc.includes('COLORS.'), 'PainelMesa deve seguir o tema oficial COLORS');

    // 3. FichaDetalheScreen com Split View 70/30 no Desktop e Faixa + FAB + Bottom Sheet no Mobile
    const fichaSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/screens/FichaDetalheScreen.tsx'),
      'utf8'
    );
    assert.ok(fichaSrc.includes('desktopSheetAreaComMesa'), 'Desktop deve ajustar ficha (~70%) ao abrir PainelMesa');
    assert.ok(fichaSrc.includes('desktopMesaSidebar'), 'Desktop deve renderizar sidebar fixa (~30%) do PainelMesa');
    assert.ok(fichaSrc.includes('desktopMesaExpandStrip'), 'Desktop deve permitir recolher/expandir o PainelMesa');
    assert.ok(fichaSrc.includes('mobileGrupoStripWrap'), 'Mobile deve possuir faixa superior recolhível de PV do grupo');
    assert.ok(fichaSrc.includes('fabMesaMobile'), 'Mobile deve possuir botão flutuante discreto 🎲');
    assert.ok(fichaSrc.includes('bottomSheetContainer'), 'Mobile deve abrir PainelMesa em Bottom Sheet');
    assert.ok(fichaSrc.includes('mesaHeaderBtn'), 'Cabeçalho da ficha deve possuir botão discreto da mesa');

    // 4. PainelMestreScreen e ModalInspecionarFicha com grade responsiva, Ver Ficha sob demanda e Escudo do Mestre
    const mestreSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/screens/PainelMestreScreen.tsx'),
      'utf8'
    );
    const inspecionarSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/ModalInspecionarFicha.tsx'),
      'utf8'
    );
    assert.ok(mestreSrc.includes('Copiar Código'), 'PainelMestre deve ter botão Copiar Código');
    assert.ok(
      mestreSrc.includes('🟢 Sessão Ao Vivo') && mestreSrc.includes('⚪ Sessão Pausada'),
      'PainelMestre deve exibir indicador de status Ao Vivo / Pausada'
    );
    assert.ok(
      mestreSrc.includes('Iniciar Sessão') && mestreSrc.includes('Encerrar Sessão'),
      'PainelMestre deve ter botão principal Iniciar / Encerrar Sessão'
    );
    assert.ok(
      mestreSrc.includes('playerCardCol2') && mestreSrc.includes('playerCardCol3'),
      'PainelMestre deve possuir grade responsiva de 1, 2 e 3 colunas'
    );
    assert.ok(mestreSrc.includes('Ver Ficha'), 'Cards do Mestre devem ter botão Ver Ficha');
    assert.ok(mestreSrc.includes('ModalInspecionarFicha'), 'PainelMestre deve abrir ficha sob demanda via ModalInspecionarFicha');
    assert.ok(inspecionarSrc.includes('somenteLeitura={true}'), 'ModalInspecionarFicha deve abrir FichaDetalheScreen em modo somente leitura');
    assert.ok(inspecionarSrc.includes('obterFichaPorIdSobDemanda'), 'ModalInspecionarFicha deve usar getDoc sob demanda por padrão');
    assert.ok(inspecionarSrc.includes('forcarAtualizacao: true'), 'ModalInspecionarFicha deve permitir forçar nova leitura ao clicar em Atualizar');
    assert.ok(inspecionarSrc.includes('observarFichaPorIdSobDemanda'), 'ModalInspecionarFicha deve manter onSnapshot como modo opcional sob demanda');
    assert.ok(inspecionarSrc.includes('↻ Atualizar') && fichaSrc.includes('↻ Atualizar'), 'Inspeção de ficha deve exibir botão ↻ Atualizar');
    assert.ok(inspecionarSrc.includes('<OverlayAnimacaoDados'), 'ModalInspecionarFicha deve montar OverlayAnimacaoDados acima do modal para não esconder dados do Mestre');
    assert.strictEqual(inspecionarSrc.includes('onRolarRapido={'), false, 'ModalInspecionarFicha não deve permitir rolar dados pela ficha de outro jogador');
    assert.ok(fichaSrc.includes('const onRolarRapidoEfetivo = isReadOnly ? undefined : onRolarRapido'), 'FichaDetalheScreen deve desabilitar rolagens 1-toque em modo somente leitura');
    assert.ok(inspecionarSrc.includes('rotuloVoltar="← Mesa"'), 'ModalInspecionarFicha deve exibir botão voltar contextual "← Mesa"');
    assert.ok(mestreSrc.includes('InspecionarFichaConteudo') && mestreSrc.includes('modoEmbutido={true}'), 'PainelMestre mobile deve abrir ficha inspecionada na 3ª aba dinâmica sem esconder a mesa');
    assert.ok(mestreSrc.includes('pvQuickCapsule') && mestreSrc.includes('pmQuickCapsule'), 'PainelMestre deve separar controles rápidos de PV (vermelho) e PM (azul)');
    assert.ok(mestreSrc.includes('ModalAjusteRecursos'), 'PainelMestre deve usar ModalAjusteRecursos para PV/PM/PE');
    const modalRecursosSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/ModalAjusteRecursos.tsx'),
      'utf8'
    );
    assert.ok(
      modalRecursosSrc.includes('Aplicar Dano') && modalRecursosSrc.includes('Aplicar Cura'),
      'ModalAjusteRecursos deve suportar ajuste rápido de PV'
    );
    assert.ok(
      modalRecursosSrc.includes('Gastar') && modalRecursosSrc.includes('Restaurar'),
      'ModalAjusteRecursos deve suportar ajuste rápido de PM e PE'
    );
    const abaAtributosSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/AbaAtributos.tsx'),
      'utf8'
    );
    assert.ok(painelSrc.includes('ModalDetalheCondicao'), 'PainelMesa deve exibir detalhe de regra ao tocar condição');
    assert.ok(mestreSrc.includes('ModalDetalheCondicao'), 'PainelMestre deve exibir detalhe de regra ao tocar condição');
    assert.ok(abaAtributosSrc.includes('ModalDetalheCondicao'), 'AbaAtributos deve exibir detalhe de regra ao tocar condição');
    assert.ok(painelSrc.includes('rolagensNaoLidas'), 'PainelMesa deve exibir badge de rolagens não lidas na aba Log');
    assert.ok(fichaSrc.includes('fabMesaUnreadBadge') && fichaSrc.includes('desktopMesaUnreadBadge'), 'FichaDetalheScreen deve exibir badge de atividade não lida no FAB mobile e na faixa recolhida desktop');
    assert.ok(mestreSrc.includes('rolagensNaoLidas'), 'PainelMestre deve exibir badge de atividade não lida');
    assert.ok(painelSrc.includes('Rolagem Secreta (Escudo do Mestre)'), 'PainelMesa deve destacar toggle Escudo do Mestre');
    assert.ok(painelSrc.includes('ModalVisibilidadeFicha'), 'PainelMesa deve incluir controle opt-in de visibilidade da ficha');
    assert.ok(painelSrc.includes('onTrocarFichaNaSessao'), 'PainelMesa deve permitir troca de ficha dentro da sessão');
    assert.ok(homeSrc.includes('ModalGerenciarMesa'), 'Home deve incluir modal de gestão completa da mesa');
    assert.ok(mestreSrc.includes('ModalGerenciarMesa'), 'PainelMestre deve permitir gerenciar mesa diretamente');

    // Home simplificada (sem aba Compartilhados) e App sem listener global permanente de compartilhadas
    assert.strictEqual(homeSrc.includes("abaAtiva === 'compartilhados'"), false, 'Home não deve mais exibir aba Compartilhados');
    const appSrc = fs.readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8');
    assert.ok(appSrc.includes('PainelMestreScreen'), 'App.tsx deve integrar PainelMestreScreen');
    assert.ok(appSrc.includes('MesaJogadorMobileScreen'), 'App.tsx deve integrar MesaJogadorMobileScreen para abrir na Mesa primeiro no mobile');
    const mesaJogadorSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/screens/MesaJogadorMobileScreen.tsx'),
      'utf8'
    );
    assert.ok(
      mesaJogadorSrc.includes("useState<AbaMesaJogadorMobile>('mesa')") &&
        mesaJogadorSrc.includes('🎲 Mesa') &&
        mesaJogadorSrc.includes('modoEmbutido={true}'),
      'MesaJogadorMobileScreen deve abrir primeiro na Mesa com aba Minha Ficha e Colega embutidas'
    );
    assert.strictEqual(appSrc.includes('observarFichasCompartilhadasComigo'), false, 'App.tsx não deve manter listener global permanente de fichas compartilhadas');
  });
});
