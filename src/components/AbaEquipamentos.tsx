import React, { useState } from 'react';
import {
  Alert,
  LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  converterArmaParaItem,
  converterArmaduraParaItem,
  converterItemGeralParaItem,
  EquipamentoData,
  isEquipamentoArma,
  isEquipamentoArmaduraOuEscudo,
  TipoEquipamento,
} from '../data';
import {
  ArmaItem,
  ArmaduraEquipamento,
  buscarDestrezaMaximaCompendio,
  calcularAtaqueArma,
  calcularCaTotal,
  FichaPersonagem,
  formatarModificador,
  gerarId,
  HabilidadeMagicaArma,
  ItemGeral,
  obterBbaTotal,
  obterBonusArmaduraEquipada,
  obterBonusEscudoEquipado,
  obterHabilidadesMagicasArma,
  obterInfoLimiteDestreza,
  obterModAtributo,
  parsearDestrezaMaxima,
} from '../models/ficha';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import {
  montarFormulaD20ComBonus,
  normalizarFormulaDanoArma,
  SolicitacaoRolagemRapida,
} from '../utils/animacaoDadosUtils';
import { CampoComSugestoes } from './CampoComSugestoes';
import { CampoInteiro, CampoTexto } from './CommonInput';
import { CompendioModal } from './CompendioModal';
import { ModalPoderesArma, PoderArmaSelecionado } from './ModalPoderesArma';

interface Props {
  ficha: FichaPersonagem;
  onChange: (nova: FichaPersonagem) => void;
  onRolarRapido?: (solicitacao: SolicitacaoRolagemRapida) => void;
}

export const AbaEquipamentos: React.FC<Props> = ({ ficha, onChange, onRolarRapido }) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [compendioAberto, setCompendioAberto] = useState(false);
  const [tipoCompendioEquip, setTipoCompendioEquip] = useState<TipoEquipamento>('Arma');
  const [alvoVazioParaPreencher, setAlvoVazioParaPreencher] = useState<{
    secao: 'arma' | 'armadura' | 'item';
    id: string;
  } | null>(null);
  const [modalPoderesArmaId, setModalPoderesArmaId] = useState<string | null>(null);
  const { width: windowWidth } = useWindowDimensions();
  const [larguraContainer, setLarguraContainer] = useState(windowWidth);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - larguraContainer) > 4) {
      setLarguraContainer(w);
    }
  };

  const isDesktop2Col = larguraContainer >= 1020;
  const isMobile = larguraContainer < 600;

  const armaSelecionada = ficha.armas.find((a) => a.id === modalPoderesArmaId);

  const handleAdicionarPoderArma = (poder: PoderArmaSelecionado) => {
    if (!modalPoderesArmaId) return;
    const armasAtualizadas = ficha.armas.map((a) => {
      if (a.id === modalPoderesArmaId) {
        const habsAtuais = obterHabilidadesMagicasArma(a);
        const novaHab: HabilidadeMagicaArma = {
          id: gerarId(),
          nome: poder.nome,
          descricao: poder.descricao,
          bonusEquivalente: poder.bonusEquivalente,
        };
        return {
          ...a,
          habilidadesMagicas: [...habsAtuais, novaHab],
        };
      }
      return a;
    });
    onChange({ ...ficha, armas: armasAtualizadas });
  };

  const handleRemoverPoderArma = (armaId: string, habIndex: number) => {
    const armasAtualizadas = ficha.armas.map((a) => {
      if (a.id === armaId) {
        const habsAtuais = obterHabilidadesMagicasArma(a);
        return {
          ...a,
          habilidadesMagicas: habsAtuais.filter((_, idx) => idx !== habIndex),
        };
      }
      return a;
    });
    onChange({ ...ficha, armas: armasAtualizadas });
  };

  const abrirCompendioEquipamento = (
    tipo: TipoEquipamento,
    alvoVazio?: { secao: 'arma' | 'armadura' | 'item'; id: string } | null
  ) => {
    setTipoCompendioEquip(tipo);
    setAlvoVazioParaPreencher(alvoVazio ?? null);
    setCompendioAberto(true);
  };

  const handleAdicionarEquipamentoCompendio = (equip: EquipamentoData) => {
    if (isEquipamentoArma(equip)) {
      const novaArma = converterArmaParaItem(equip);
      if (
        alvoVazioParaPreencher?.secao === 'arma' &&
        ficha.armas.some((a) => a.id === alvoVazioParaPreencher.id && !a.nome.trim())
      ) {
        const idAlvo = alvoVazioParaPreencher.id;
        const preenchida: ArmaItem = { ...novaArma, id: idAlvo };
        preenchida.bonusAtaque = formatarModificador(calcularAtaqueArma(ficha, preenchida));
        onChange({
          ...ficha,
          armas: ficha.armas.map((a) => (a.id === idAlvo ? preenchida : a)),
        });
        setAlvoVazioParaPreencher(null);
      } else {
        novaArma.bonusAtaque = formatarModificador(calcularAtaqueArma(ficha, novaArma));
        onChange({ ...ficha, armas: [...ficha.armas, novaArma] });
      }
    } else if (isEquipamentoArmaduraOuEscudo(equip)) {
      const novaArmadura = converterArmaduraParaItem(equip);
      if (
        alvoVazioParaPreencher?.secao === 'armadura' &&
        ficha.armaduras.some((a) => a.id === alvoVazioParaPreencher.id && !a.nome.trim())
      ) {
        const idAlvo = alvoVazioParaPreencher.id;
        onChange({
          ...ficha,
          armaduras: ficha.armaduras.map((a) =>
            a.id === idAlvo ? { ...novaArmadura, id: idAlvo, equipada: a.equipada } : a
          ),
        });
        setAlvoVazioParaPreencher(null);
      } else {
        onChange({ ...ficha, armaduras: [...ficha.armaduras, novaArmadura] });
      }
    } else {
      const novoItem = converterItemGeralParaItem(equip);
      if (
        alvoVazioParaPreencher?.secao === 'item' &&
        ficha.itensGerais.some((i) => i.id === alvoVazioParaPreencher.id && !i.nome.trim())
      ) {
        const idAlvo = alvoVazioParaPreencher.id;
        onChange({
          ...ficha,
          itensGerais: ficha.itensGerais.map((i) =>
            i.id === idAlvo ? { ...novoItem, id: idAlvo, quantidade: i.quantidade || '1' } : i
          ),
        });
        setAlvoVazioParaPreencher(null);
      } else {
        onChange({ ...ficha, itensGerais: [...ficha.itensGerais, novoItem] });
      }
    }
  };

  const handlePreencherArmaExistente = (armaAtual: ArmaItem, equip: EquipamentoData) => {
    const base = converterArmaParaItem(equip);
    const ehDistancia = Boolean(base.distancia && base.distancia.trim() !== '');
    const atualizada: ArmaItem = {
      ...armaAtual,
      nome: base.nome,
      dano: base.dano,
      critico: base.critico,
      distancia: base.distancia,
      tipoDano: base.tipoDano,
      usaDestreza: ehDistancia ? true : armaAtual.usaDestreza,
    };
    atualizada.bonusAtaque = formatarModificador(calcularAtaqueArma(ficha, atualizada));
    atualizarArma(atualizada);
  };

  const handlePreencherArmaduraExistente = (
    armaduraAtual: ArmaduraEquipamento,
    equip: EquipamentoData
  ) => {
    const base = converterArmaduraParaItem(equip);
    atualizarArmadura({
      ...armaduraAtual,
      nome: base.nome,
      tipo: base.tipo,
      bonusCa: base.bonusCa,
      destrezaMaxima: base.destrezaMaxima,
      ...(base.penalidadeArmadura !== undefined
        ? { penalidadeArmadura: base.penalidadeArmadura }
        : {}),
    });
  };

  const adicionarArma = () => {
    const nova: ArmaItem = {
      id: gerarId(),
      nome: '',
      bonusAtaque: '',
      dano: '',
      critico: '',
      distancia: '',
      tipoDano: '',
      usaDestreza: false,
      outrosBonus: 0,
    };
    const totalInicial = calcularAtaqueArma(ficha, nova);
    nova.bonusAtaque = formatarModificador(totalInicial);
    onChange({ ...ficha, armas: [...ficha.armas, nova] });
  };

  const atualizarArma = (armaEditada: ArmaItem) => {
    onChange({
      ...ficha,
      armas: ficha.armas.map((a) => (a.id === armaEditada.id ? armaEditada : a)),
    });
  };

  const removerArma = (id: string) => {
    onChange({
      ...ficha,
      armas: ficha.armas.filter((a) => a.id !== id),
    });
  };

  const adicionarArmadura = () => {
    const nova: ArmaduraEquipamento = {
      id: gerarId(),
      nome: '',
      tipo: 'ARMADURA',
      bonusCa: 0,
      destrezaMaxima: null,
      equipada: true,
    };
    onChange({ ...ficha, armaduras: [...ficha.armaduras, nova] });
  };

  const atualizarArmadura = (editada: ArmaduraEquipamento) => {
    onChange({
      ...ficha,
      armaduras: ficha.armaduras.map((a) => (a.id === editada.id ? editada : a)),
    });
  };

  const removerArmadura = (id: string) => {
    onChange({
      ...ficha,
      armaduras: ficha.armaduras.filter((a) => a.id !== id),
    });
  };

  const adicionarItemGeral = () => {
    const novo: ItemGeral = {
      id: gerarId(),
      nome: '',
      quantidade: '1',
    };
    onChange({ ...ficha, itensGerais: [...ficha.itensGerais, novo] });
  };

  const atualizarItemGeral = (editado: ItemGeral) => {
    onChange({
      ...ficha,
      itensGerais: ficha.itensGerais.map((i) =>
        i.id === editado.id ? editado : i
      ),
    });
  };

  const removerItemGeral = (id: string) => {
    onChange({
      ...ficha,
      itensGerais: ficha.itensGerais.filter((i) => i.id !== id),
    });
  };

  const bonusArmadura = obterBonusArmaduraEquipada(ficha);
  const bonusEscudo = obterBonusEscudoEquipado(ficha);
  const infoLimiteDes = obterInfoLimiteDestreza(ficha);
  const caTotal = calcularCaTotal(ficha);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        isDesktop2Col && styles.contentWide,
        isMobile && styles.contentMobile,
      ]}
      keyboardShouldPersistTaps="handled"
      onLayout={handleLayout}
    >
      <View style={isDesktop2Col ? styles.desktop2ColRow : undefined}>
        <View style={isDesktop2Col ? styles.colArmasDesktop : undefined}>
      {/* 1. ARMAS */}
      <View style={styles.card}>
        <View style={styles.cardHeaderWithAction}>
          <View style={styles.cardHeaderTitleCol}>
            <View style={styles.tituloRow}>
              <Text style={styles.cardHeaderTitle}>Armas</Text>
              <View style={styles.badgeQtd}>
                <Text style={styles.badgeQtdText}>
                  {ficha.armas.length} {ficha.armas.length === 1 ? 'arma' : 'armas'}
                </Text>
              </View>
            </View>
            <Text style={styles.cardHeaderSubtitle}>
              Ataques corpo-a-corpo e à distância
            </Text>
          </View>
          <View style={styles.headerButtonsRow}>
            <TouchableOpacity
              style={styles.btnCompendio}
              onPress={() => abrirCompendioEquipamento('Arma')}
              activeOpacity={0.8}
            >
              <Text style={styles.btnCompendioText}>📖 Compêndio de Armas</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.btnAdicionarHeader}
              onPress={adicionarArma}
              activeOpacity={0.8}
            >
              <Text style={styles.btnAdicionarHeaderText}>+ Manual</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.cardBody}>
          {ficha.armas.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyIcon}>⚔️</Text>
              <Text style={styles.emptyTitle}>Nenhuma arma equipada</Text>
              <Text style={styles.emptyText}>
                Toque em "📖 Compêndio de Armas" para escolher armas oficiais dos livros ou use "+ Manual" para criar uma personalizada.
              </Text>
            </View>
          ) : (
            ficha.armas.map((arma) => {
              const bba = obterBbaTotal(ficha);
              const modFor = obterModAtributo(ficha, 'FOR');
              const modDes = obterModAtributo(ficha, 'DES');
              const modAtrib = arma.usaDestreza ? modDes : modFor;
              const bonusTam = Number(ficha.caBonusTamanho) || 0;
              const outros = Number(arma.outrosBonus) || 0;
              const totalCalculado = bba + modAtrib + bonusTam + outros;

              const selecionarForca = () => {
                if (arma.usaDestreza) {
                  const novoTotal = calcularAtaqueArma(ficha, {
                    ...arma,
                    usaDestreza: false,
                  });
                  atualizarArma({
                    ...arma,
                    usaDestreza: false,
                    bonusAtaque: formatarModificador(novoTotal),
                  });
                }
              };

              const selecionarDestreza = () => {
                if (!arma.usaDestreza) {
                  const novoTotal = calcularAtaqueArma(ficha, {
                    ...arma,
                    usaDestreza: true,
                  });
                  atualizarArma({
                    ...arma,
                    usaDestreza: true,
                    bonusAtaque: formatarModificador(novoTotal),
                  });
                }
              };

              const atualizarOutrosBonus = (novoOutros: number) => {
                const novoTotal = calcularAtaqueArma(ficha, {
                  ...arma,
                  outrosBonus: novoOutros,
                });
                atualizarArma({
                  ...arma,
                  outrosBonus: novoOutros,
                  bonusAtaque: formatarModificador(novoTotal),
                });
              };

              return (
                <View key={arma.id} style={styles.subCard}>
                  {/* Linha superior: Nome (com sugestões + Compêndio) e Excluir */}
                  <View style={styles.rowSugestao}>
                    <CampoComSugestoes
                      label="Nome da Arma"
                      value={arma.nome}
                      onChangeText={(v) => atualizarArma({ ...arma, nome: v })}
                      tipo="arma"
                      placeholder="Ex: Espada Longa, Arco Longo..."
                      onSelecionarSugestao={(eq) =>
                        handlePreencherArmaExistente(arma, eq as EquipamentoData)
                      }
                      onAbrirCompendio={() =>
                        abrirCompendioEquipamento(
                          'Arma',
                          !arma.nome.trim() ? { secao: 'arma', id: arma.id } : null
                        )
                      }
                      style={styles.colFlex}
                    />
                    <TouchableOpacity
                      style={styles.btnRemove}
                      onPress={() => removerArma(arma.id)}
                    >
                      <Text style={styles.btnRemoveText}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Seletor Radio: Força vs Destreza */}
                  <View style={styles.radioGroupWrap}>
                    <Text style={styles.radioGroupLabel}>Atributo Chave do Ataque:</Text>
                    <View style={styles.radioOptionsRow}>
                      {/* Opção Força */}
                      <TouchableOpacity
                        style={[
                          styles.radioOptionBtn,
                          !arma.usaDestreza && styles.radioOptionBtnSelected,
                        ]}
                        onPress={selecionarForca}
                        activeOpacity={0.8}
                      >
                        <View style={styles.radioCircleOuter}>
                          {!arma.usaDestreza && <View style={styles.radioCircleInner} />}
                        </View>
                        <View style={styles.radioOptionContent}>
                          <Text
                            style={[
                              styles.radioOptionTitle,
                              !arma.usaDestreza && styles.radioOptionTitleSelected,
                            ]}
                          >
                            Força (FOR)
                          </Text>
                          <Text style={styles.radioOptionSub}>Corpo a corpo padrão</Text>
                        </View>
                        <View
                          style={[
                            styles.radioOptionBadge,
                            !arma.usaDestreza && styles.radioOptionBadgeSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.radioOptionBadgeText,
                              !arma.usaDestreza && styles.radioOptionBadgeTextSelected,
                            ]}
                          >
                            {formatarModificador(modFor)}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      {/* Opção Destreza */}
                      <TouchableOpacity
                        style={[
                          styles.radioOptionBtn,
                          arma.usaDestreza && styles.radioOptionBtnSelected,
                        ]}
                        onPress={selecionarDestreza}
                        activeOpacity={0.8}
                      >
                        <View style={styles.radioCircleOuter}>
                          {arma.usaDestreza && <View style={styles.radioCircleInner} />}
                        </View>
                        <View style={styles.radioOptionContent}>
                          <Text
                            style={[
                              styles.radioOptionTitle,
                              arma.usaDestreza && styles.radioOptionTitleSelected,
                            ]}
                          >
                            Destreza (DES)
                          </Text>
                          <Text style={styles.radioOptionSub}>Distância / Acuidade</Text>
                        </View>
                        <View
                          style={[
                            styles.radioOptionBadge,
                            arma.usaDestreza && styles.radioOptionBadgeSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.radioOptionBadgeText,
                              arma.usaDestreza && styles.radioOptionBadgeTextSelected,
                            ]}
                          >
                            {formatarModificador(modDes)}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* CARD EXALTADO DO ACERTO TOTAL DA ARMA */}
                  <View style={styles.acertoExaltadoCard}>
                    <View style={styles.acertoExaltadoTop}>
                      <View style={styles.acertoExaltadoIconBadge}>
                        <Text style={styles.acertoExaltadoIcon}>⚔️</Text>
                      </View>
                      <View style={styles.acertoExaltadoTituloCol}>
                        <Text style={styles.acertoExaltadoSubtitulo}>BÔNUS FINAL DE ATAQUE NO D20</Text>
                        <Text style={styles.acertoExaltadoTitulo}>ACERTO TOTAL</Text>
                      </View>
                      <View style={styles.acertoExaltadoValorBadge}>
                        <Text style={styles.acertoExaltadoValor}>
                          {formatarModificador(totalCalculado)}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.acertoExaltadoFormulaBox}>
                      <Text style={styles.acertoExaltadoFormula}>
                        BBA ({formatarModificador(bba)}) + {arma.usaDestreza ? 'DES' : 'FOR'} ({formatarModificador(modAtrib)})
                        {bonusTam !== 0 ? ` + Tamanho (${formatarModificador(bonusTam)})` : ''}
                        {outros !== 0 ? ` + Outros (${formatarModificador(outros)})` : ''}
                        {` = ${formatarModificador(totalCalculado)} no Ataque`}
                      </Text>
                    </View>

                    {/* Botões de rolagem rápida 1 toque: Acerto e Dano */}
                    {onRolarRapido && (
                      <View style={styles.armaRollRow}>
                        <TouchableOpacity
                          style={styles.btnRolarAcerto}
                          onPress={() =>
                            onRolarRapido({
                              origem: `Acerto: ${arma.nome.trim() || 'Arma'}`,
                              formula: montarFormulaD20ComBonus(totalCalculado),
                            })
                          }
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityLabel={`Rolar Acerto de ${arma.nome.trim() || 'Arma'}`}
                        >
                          <Text style={styles.btnRolarAcertoText}>
                            🎲 Acerto ({formatarModificador(totalCalculado)})
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.btnRolarDano}
                          onPress={() => {
                            const formulaDano = normalizarFormulaDanoArma(arma.dano);
                            if (!formulaDano) {
                              Alert.alert(
                                'Dano não informado',
                                'Preencha o campo Dano da arma com uma fórmula de dados válida (ex: 1d8+4) para rolar.'
                              );
                              return;
                            }
                            onRolarRapido({
                              origem: `Dano: ${arma.nome.trim() || 'Arma'}`,
                              formula: formulaDano,
                            });
                          }}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityLabel={`Rolar Dano de ${arma.nome.trim() || 'Arma'}`}
                        >
                          <Text style={styles.btnRolarDanoText}>
                            🎲 Dano{arma.dano.trim() ? ` (${arma.dano.trim()})` : ''}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  {/* Outros Bônus e Dano */}
                  <View style={styles.row}>
                    <CampoInteiro
                      label="Outros Bônus (Ataque)"
                      valor={Number(arma.outrosBonus) || 0}
                      onValorChange={atualizarOutrosBonus}
                      min={-99}
                      max={99}
                      style={styles.col}
                    />
                    <CampoTexto
                      label="Dano"
                      value={arma.dano}
                      onChangeText={(v) => atualizarArma({ ...arma, dano: v })}
                      placeholder="Ex: 1d8+4"
                      style={styles.col}
                    />
                  </View>

                  {/* Crítico, Distância e Tipo */}
                  <View style={styles.row}>
                    <CampoTexto
                      label="Crítico"
                      value={arma.critico}
                      onChangeText={(v) =>
                        atualizarArma({ ...arma, critico: v })
                      }
                      placeholder="Ex: 19-20/x2"
                      style={styles.col}
                    />
                    <CampoTexto
                      label="Distância"
                      value={arma.distancia}
                      onChangeText={(v) =>
                        atualizarArma({ ...arma, distancia: v })
                      }
                      placeholder="Ex: — ou 9m"
                      style={styles.col}
                    />
                    <CampoTexto
                      label="Tipo"
                      value={arma.tipoDano}
                      onChangeText={(v) =>
                        atualizarArma({ ...arma, tipoDano: v })
                      }
                      placeholder="Corte"
                      style={styles.col}
                    />
                  </View>

                  {/* Seção de Habilidades Especiais Mágicas da Arma */}
                  {(() => {
                    const habsMagicas = obterHabilidadesMagicasArma(arma);
                    return (
                      <View style={styles.secaoHabilidadesMagicas}>
                        <View style={styles.habMagicasHeaderRow}>
                          <View style={styles.habMagicasTitleRow}>
                            <Text style={styles.habMagicasIcon}>✨</Text>
                            <Text style={styles.habMagicasTitle}>Poderes Mágicos Especiais</Text>
                            {habsMagicas.length > 0 && (
                              <View style={styles.badgeHabsCount}>
                                <Text style={styles.badgeHabsCountText}>{habsMagicas.length}</Text>
                              </View>
                            )}
                          </View>
                          <TouchableOpacity
                            style={styles.btnAddHabMagica}
                            onPress={() => setModalPoderesArmaId(arma.id)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnAddHabMagicaText}>+ Poder Mágico</Text>
                          </TouchableOpacity>
                        </View>

                        {habsMagicas.length === 0 ? (
                          <Text style={styles.semHabsMagicasText}>
                            Nenhum poder mágico (ex: Flamejante, Afiada...). Toque em "+ Poder Mágico" para encantar esta arma.
                          </Text>
                        ) : (
                          <View style={styles.habsMagicasList}>
                            {habsMagicas.map((hab, hIdx) => (
                              <View key={hab.id || `hab-${hIdx}`} style={styles.habMagicaItemCard}>
                                <View style={styles.habMagicaTopRow}>
                                  <View style={styles.habMagicaNomeWrap}>
                                    <Text style={styles.habMagicaNome}>{hab.nome}</Text>
                                    {!!hab.bonusEquivalente && (
                                      <View style={styles.badgeBonusEquiv}>
                                        <Text style={styles.badgeBonusEquivText}>{hab.bonusEquivalente}</Text>
                                      </View>
                                    )}
                                  </View>
                                  <TouchableOpacity
                                    style={styles.btnRemoveHab}
                                    onPress={() => handleRemoverPoderArma(arma.id, hIdx)}
                                    activeOpacity={0.7}
                                  >
                                    <Text style={styles.btnRemoveHabText}>✕</Text>
                                  </TouchableOpacity>
                                </View>
                                {!!hab.descricao && (
                                  <Text style={styles.habMagicaDesc}>{hab.descricao}</Text>
                                )}
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    );
                  })()}
                </View>
              );
            })
          )}
        </View>
      </View>
        </View>

        <View style={isDesktop2Col ? styles.colDefesaMochilaDesktop : undefined}>
      {/* 2. ARMADURAS E ESCUDOS EQUIPADOS (CÁLCULO DA CA) */}
      <View style={styles.card}>
        <View style={styles.cardHeaderWithAction}>
          <View style={styles.cardHeaderTitleCol}>
            <View style={styles.tituloRow}>
              <Text style={styles.cardHeaderTitle}>Armaduras e Escudos</Text>
              <View style={styles.badgeQtd}>
                <Text style={styles.badgeQtdText}>
                  {ficha.armaduras.length}{' '}
                  {ficha.armaduras.length === 1 ? 'proteção' : 'proteções'}
                </Text>
              </View>
            </View>
            <Text style={styles.cardHeaderSubtitle}>
              Seus bônus entram automaticamente no cálculo da CA
            </Text>
          </View>
          <View style={styles.headerButtonsRow}>
            <TouchableOpacity
              style={styles.btnCompendio}
              onPress={() => abrirCompendioEquipamento('Armadura')}
              activeOpacity={0.8}
            >
              <Text style={styles.btnCompendioText}>📖 Armaduras</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.btnCompendio}
              onPress={() => abrirCompendioEquipamento('Escudo')}
              activeOpacity={0.8}
            >
              <Text style={styles.btnCompendioText}>🛡️ Escudos</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.btnAdicionarHeader}
              onPress={adicionarArmadura}
              activeOpacity={0.8}
            >
              <Text style={styles.btnAdicionarHeaderText}>+ Manual</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.caSummaryBar}>
            <Text style={styles.caSummaryText}>
              Armadura: +{bonusArmadura} | Escudo: +{bonusEscudo}
            </Text>
            <Text style={styles.caSummaryTotal}>CA Atual: {caTotal}</Text>
          </View>

          {ficha.armaduras.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyIcon}>🛡️</Text>
              <Text style={styles.emptyTitle}>Nenhuma armadura ou escudo</Text>
              <Text style={styles.emptyText}>
                Toque em "📖 Armaduras" ou "🛡️ Escudos" para equipar proteções do compêndio, ou use "+ Manual" para cadastrar uma própria.
              </Text>
            </View>
          ) : (
            ficha.armaduras.map((armadura) => (
              <View key={armadura.id} style={styles.subCard}>
                <View style={styles.armaduraTopRow}>
                  <View style={styles.tipoSelectorRow}>
                    <TouchableOpacity
                      style={[
                        styles.tipoChip,
                        armadura.tipo === 'ARMADURA' && styles.tipoChipSelected,
                      ]}
                      onPress={() =>
                        atualizarArmadura({ ...armadura, tipo: 'ARMADURA' })
                      }
                    >
                      <Text
                        style={[
                          styles.tipoChipText,
                          armadura.tipo === 'ARMADURA' &&
                          styles.tipoChipTextSelected,
                        ]}
                      >
                        Armadura
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.tipoChip,
                        armadura.tipo === 'ESCUDO' && styles.tipoChipSelected,
                      ]}
                      onPress={() =>
                        atualizarArmadura({ ...armadura, tipo: 'ESCUDO' })
                      }
                    >
                      <Text
                        style={[
                          styles.tipoChipText,
                          armadura.tipo === 'ESCUDO' &&
                          styles.tipoChipTextSelected,
                        ]}
                      >
                        Escudo
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.equipadaRightRow}>
                    <TouchableOpacity
                      style={styles.equipadaToggle}
                      onPress={() =>
                        atualizarArmadura({
                          ...armadura,
                          equipada: !armadura.equipada,
                        })
                      }
                    >
                      <View
                        style={[
                          styles.checkbox,
                          armadura.equipada && styles.checkboxChecked,
                        ]}
                      >
                        {armadura.equipada && (
                          <Text style={styles.checkMark}>✓</Text>
                        )}
                      </View>
                      <Text style={styles.equipadaLabel}>Equipada</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.btnRemoveSmall}
                      onPress={() => removerArmadura(armadura.id)}
                    >
                      <Text style={styles.btnRemoveText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.rowSugestao}>
                  <CampoComSugestoes
                    label={
                      armadura.tipo === 'ARMADURA'
                        ? 'Nome da Armadura'
                        : 'Nome do Escudo'
                    }
                    value={armadura.nome}
                    onChangeText={(v) =>
                      atualizarArmadura({ ...armadura, nome: v })
                    }
                    tipo={armadura.tipo === 'ARMADURA' ? 'armadura' : 'escudo'}
                    placeholder={
                      armadura.tipo === 'ARMADURA'
                        ? 'Ex: Cota de Malha, Armadura Completa...'
                        : 'Ex: Escudo Pesado, Escudo Leve...'
                    }
                    onSelecionarSugestao={(eq) =>
                      handlePreencherArmaduraExistente(
                        armadura,
                        eq as EquipamentoData
                      )
                    }
                    onAbrirCompendio={() =>
                      abrirCompendioEquipamento(
                        armadura.tipo === 'ARMADURA' ? 'Armadura' : 'Escudo',
                        !armadura.nome.trim()
                          ? { secao: 'armadura', id: armadura.id }
                          : null
                      )
                    }
                    style={styles.colWide}
                  />
                  <CampoInteiro
                    label="Bônus na CA"
                    valor={armadura.bonusCa}
                    onValorChange={(v) =>
                      atualizarArmadura({ ...armadura, bonusCa: v })
                    }
                    min={0}
                    max={50}
                    style={styles.colSmall}
                  />
                </View>

                {(() => {
                  const desMaxItem =
                    armadura.destrezaMaxima !== undefined
                      ? parsearDestrezaMaxima(armadura.destrezaMaxima)
                      : buscarDestrezaMaximaCompendio(armadura.nome);
                  const estaLimitandoDes =
                    armadura.equipada &&
                    desMaxItem !== null &&
                    infoLimiteDes.limitado &&
                    desMaxItem === infoLimiteDes.destrezaMaxima;

                  return (
                    <View style={styles.desMaxRow}>
                      <View style={styles.desMaxLabelCol}>
                        <Text style={styles.desMaxLabel}>Bônus Máx. de Destreza</Text>
                        {estaLimitandoDes ? (
                          <Text style={styles.desMaxAvisoAtivo}>
                            🛡️ Limitando mod. DES da ficha em {formatarModificador(desMaxItem)} (sem arm.: {formatarModificador(infoLimiteDes.modBruto)})
                          </Text>
                        ) : (
                          <Text style={styles.desMaxSub}>
                            {desMaxItem === null
                              ? 'Sem limite no modificador de Destreza'
                              : `Limita o mod. DES a ${formatarModificador(desMaxItem)} quando equipada`}
                          </Text>
                        )}
                      </View>

                      {desMaxItem === null ? (
                        <View style={styles.desMaxControls}>
                          <View style={styles.desMaxBadgeIlimitado}>
                            <Text style={styles.desMaxBadgeIlimitadoText}>Ilimitado</Text>
                          </View>
                          <TouchableOpacity
                            style={styles.desMaxToggleBtn}
                            onPress={() =>
                              atualizarArmadura({
                                ...armadura,
                                destrezaMaxima: armadura.tipo === 'ARMADURA' ? 2 : 2,
                              })
                            }
                            activeOpacity={0.8}
                          >
                            <Text style={styles.desMaxToggleBtnText}>Limitar</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={styles.desMaxControls}>
                          <View style={styles.desMaxStepperRow}>
                            <TouchableOpacity
                              style={styles.desMaxStepBtn}
                              onPress={() =>
                                atualizarArmadura({
                                  ...armadura,
                                  destrezaMaxima: Math.max(-5, desMaxItem - 1),
                                })
                              }
                              activeOpacity={0.75}
                            >
                              <Text style={styles.desMaxStepBtnText}>−</Text>
                            </TouchableOpacity>
                            <View
                              style={[
                                styles.desMaxValorBox,
                                estaLimitandoDes && styles.desMaxValorBoxAtivo,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.desMaxValorText,
                                  estaLimitandoDes && styles.desMaxValorTextAtivo,
                                ]}
                              >
                                {formatarModificador(desMaxItem)}
                              </Text>
                            </View>
                            <TouchableOpacity
                              style={styles.desMaxStepBtn}
                              onPress={() =>
                                atualizarArmadura({
                                  ...armadura,
                                  destrezaMaxima: Math.min(20, desMaxItem + 1),
                                })
                              }
                              activeOpacity={0.75}
                            >
                              <Text style={styles.desMaxStepBtnText}>+</Text>
                            </TouchableOpacity>
                          </View>

                          <TouchableOpacity
                            style={styles.desMaxToggleBtn}
                            onPress={() =>
                              atualizarArmadura({ ...armadura, destrezaMaxima: null })
                            }
                            activeOpacity={0.8}
                          >
                            <Text style={styles.desMaxToggleBtnText}>Ilimitado</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
                })()}
              </View>
            ))
          )}
        </View>
      </View>

      {/* 3. OUTROS EQUIPAMENTOS E TIBARES */}
      <View style={styles.card}>
        <View style={styles.cardHeaderWithAction}>
          <View style={styles.cardHeaderTitleCol}>
            <View style={styles.tituloRow}>
              <Text style={styles.cardHeaderTitle}>Mochila e Tibares</Text>
              <View style={styles.badgeQtd}>
                <Text style={styles.badgeQtdText}>
                  {ficha.itensGerais.length}{' '}
                  {ficha.itensGerais.length === 1 ? 'item' : 'itens'}
                </Text>
              </View>
            </View>
            <Text style={styles.cardHeaderSubtitle}>
              Itens gerais, consumíveis e dinheiro
            </Text>
          </View>
          <View style={styles.headerButtonsRow}>
            <TouchableOpacity
              style={styles.btnCompendio}
              onPress={() => abrirCompendioEquipamento('Item Geral')}
              activeOpacity={0.8}
            >
              <Text style={styles.btnCompendioText}>📖 Compêndio de Itens</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.btnAdicionarHeader}
              onPress={adicionarItemGeral}
              activeOpacity={0.8}
            >
              <Text style={styles.btnAdicionarHeaderText}>+ Manual</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.cardBody}>
          <CampoTexto
            label="Tibares / Riqueza (TO, TP, TC)"
            value={ficha.tibares}
            onChangeText={(v) => onChange({ ...ficha, tibares: v })}
            placeholder="Ex: 150 TO, 20 TP, 5 TC"
          />

          {ficha.itensGerais.map((item) => (
            <View key={item.id} style={styles.rowSugestao}>
              <CampoComSugestoes
                label="Item"
                value={item.nome}
                onChangeText={(v) => atualizarItemGeral({ ...item, nome: v })}
                tipo="item_geral"
                placeholder="Ex: Corda, Mochila, Bálsamo..."
                onSelecionarSugestao={(eq) =>
                  atualizarItemGeral({
                    ...item,
                    nome: (eq as EquipamentoData).nome,
                  })
                }
                onAbrirCompendio={() =>
                  abrirCompendioEquipamento(
                    'Item Geral',
                    !item.nome.trim() ? { secao: 'item', id: item.id } : null
                  )
                }
                style={styles.colWide}
              />
              <CampoTexto
                label="Qtd"
                value={item.quantidade}
                onChangeText={(v) =>
                  atualizarItemGeral({ ...item, quantidade: v })
                }
                style={styles.colSmall}
              />
              <TouchableOpacity
                style={styles.btnRemove}
                onPress={() => removerItemGeral(item.id)}
              >
                <Text style={styles.btnRemoveText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </View>
        </View>
      </View>

      {/* Modal do Compêndio */}
      <CompendioModal
        visivel={compendioAberto}
        onFechar={() => {
          setCompendioAberto(false);
          setAlvoVazioParaPreencher(null);
        }}
        abaInicial="equipamentos"
        tipoEquipamentoInicial={tipoCompendioEquip}
        fichaAtual={ficha}
        onAtualizarFichaAtual={onChange}
        onAdicionarEquipamentoAFicha={handleAdicionarEquipamentoCompendio}
      />

      {/* Modal de Habilidades Especiais Mágicas da Arma */}
      <ModalPoderesArma
        visivel={!!modalPoderesArmaId}
        armaNome={armaSelecionada?.nome || 'Arma'}
        onSelecionarPoder={handleAdicionarPoderArma}
        onFechar={() => setModalPoderesArmaId(null)}
      />
    </ScrollView>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 12,
    paddingBottom: 36,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  contentWide: {
    maxWidth: 1400,
    paddingHorizontal: 14,
  },
  contentMobile: {
    padding: 8,
    paddingBottom: 28,
  },
  desktop2ColRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  colArmasDesktop: {
    flex: 1.25,
    minWidth: 460,
  },
  colDefesaMochilaDesktop: {
    flex: 0.95,
    minWidth: 360,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  cardHeaderWithAction: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.surfaceVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexWrap: 'wrap',
    gap: 8,
  },
  cardHeaderTitleCol: {
    flex: 1,
    minWidth: 170,
  },
  tituloRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardHeaderTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  badgeQtd: {
    backgroundColor: 'rgba(200,157,60,0.18)',
    borderColor: COLORS.gold,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  badgeQtdText: {
    color: COLORS.goldText,
    fontSize: 11,
    fontWeight: 'bold',
  },
  cardHeaderSubtitle: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  headerButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  btnCompendio: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  btnCompendioText: {
    color: '#3B2900',
    fontWeight: 'bold',
    fontSize: 12,
  },
  btnAdicionarHeader: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  btnAdicionarHeaderText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },
  cardBody: {
    padding: 12,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
  },
  emptyIcon: {
    fontSize: 30,
    marginBottom: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 420,
  },
  subCard: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
  },
  rowSugestao: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 6,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 6,
  },
  col: {
    flex: 1,
  },
  colFlex: {
    flex: 1,
  },
  colWide: {
    flex: 1.7,
  },
  colSmall: {
    flex: 0.8,
  },
  btnRemove: {
    marginTop: 26,
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: 'rgba(179,38,30,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRemoveSmall: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: 'rgba(179,38,30,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  btnRemoveText: {
    color: COLORS.danger,
    fontWeight: 'bold',
    fontSize: 14,
  },
  caSummaryBar: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  caSummaryText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  caSummaryTotal: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  armaduraTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  tipoSelectorRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tipoChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  tipoChipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  tipoChipText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  tipoChipTextSelected: {
    color: COLORS.white,
  },
  equipadaRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  equipadaToggle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
  },
  checkMark: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: 'bold',
  },
  equipadaLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  desMaxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  desMaxLabelCol: {
    flex: 1,
    minWidth: 150,
  },
  desMaxLabel: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  desMaxSub: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  desMaxAvisoAtivo: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.warningTextStrong,
    marginTop: 1,
  },
  desMaxControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  desMaxBadgeIlimitado: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  desMaxBadgeIlimitadoText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  desMaxToggleBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
  },
  desMaxToggleBtnText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  desMaxStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  desMaxStepBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desMaxStepBtnText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  desMaxValorBox: {
    minWidth: 38,
    paddingHorizontal: 8,
    height: 28,
    borderRadius: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desMaxValorBoxAtivo: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  desMaxValorText: {
    fontSize: 12.5,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  desMaxValorTextAtivo: {
    color: COLORS.warningTextStrong,
  },
  // Radio Buttons Força vs Destreza
  radioGroupWrap: {
    marginTop: 8,
    marginBottom: 4,
  },
  radioGroupLabel: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  radioOptionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  radioOptionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    gap: 6,
  },
  radioOptionBtnSelected: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.gold,
  },
  radioCircleOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.textSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  radioCircleInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
  },
  radioOptionContent: {
    flex: 1,
  },
  radioOptionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  radioOptionTitleSelected: {
    color: COLORS.accentDarkText,
  },
  radioOptionSub: {
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  radioOptionBadge: {
    backgroundColor: COLORS.surfaceVariant,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  radioOptionBadgeSelected: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  radioOptionBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  radioOptionBadgeTextSelected: {
    color: '#3B2900',
  },

  // Acerto Exaltado Card
  acertoExaltadoCard: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    marginBottom: 6,
    borderWidth: 2,
    borderColor: COLORS.gold,
    elevation: 2,
    shadowColor: COLORS.gold,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  acertoExaltadoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  acertoExaltadoIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: 'rgba(200, 157, 60, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  acertoExaltadoIcon: {
    fontSize: 20,
  },
  acertoExaltadoTituloCol: {
    flex: 1,
  },
  acertoExaltadoSubtitulo: {
    fontSize: 9.5,
    fontWeight: 'bold',
    color: COLORS.goldText,
    letterSpacing: 0.5,
  },
  acertoExaltadoTitulo: {
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.accentDarkText,
    letterSpacing: 0.5,
  },
  acertoExaltadoValorBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    minWidth: 64,
    alignItems: 'center',
  },
  acertoExaltadoValor: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.white,
  },
  acertoExaltadoFormulaBox: {
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(200, 157, 60, 0.3)',
  },
  acertoExaltadoFormula: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.goldText,
    textAlign: 'center',
  },
  secaoHabilidadesMagicas: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  habMagicasHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  habMagicasTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  habMagicasIcon: {
    fontSize: 14,
  },
  habMagicasTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  badgeHabsCount: {
    backgroundColor: COLORS.gold,
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeHabsCountText: {
    fontSize: 9.5,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  btnAddHabMagica: {
    backgroundColor: 'rgba(200,157,60,0.18)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    cursor: 'pointer' as any,
  },
  btnAddHabMagicaText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.goldText,
  },
  semHabsMagicasText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    lineHeight: 15,
  },
  habsMagicasList: {
    gap: 6,
    marginTop: 2,
  },
  habMagicaItemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
  },
  habMagicaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  habMagicaNomeWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  habMagicaNome: {
    fontSize: 12.5,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  badgeBonusEquiv: {
    backgroundColor: 'rgba(200,157,60,0.18)',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  badgeBonusEquivText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: COLORS.goldText,
  },
  btnRemoveHab: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(179,38,30,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer' as any,
  },
  btnRemoveHabText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.danger,
  },
  habMagicaDesc: {
    fontSize: 11,
    color: COLORS.text,
    marginTop: 3,
    lineHeight: 15,
  },
  armaRollRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  btnRolarAcerto: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRolarAcertoText: {
    color: COLORS.white,
    fontSize: 12.5,
    fontWeight: 'bold',
  },
  btnRolarDano: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRolarDanoText: {
    color: COLORS.accentText,
    fontSize: 12.5,
    fontWeight: 'bold',
  },
});

