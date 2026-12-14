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
  ATRIBUTOS_LISTA,
  calcularCaTotal,
  calcularModificador,
  calcularResistencia,
  calcularTotalPericia,
  contarBuffsAtivos,
  FichaPersonagem,
  formatarModificador,
  obterBonusArmaduraEquipada,
  obterBonusEscudoEquipado,
  obterBuffsTemporarios,
  obterCondicoesFicha,
  obterBbaTotal,
  obterInfoLimiteDestreza,
  obterMeioNivel,
  obterModAtributo,
  obterPvMaxEfetivo,
  obterPmMaxEfetivo,
  PericiaItem,
  temBuffsAtivos,
} from '../models/ficha';
import { calcularSugestoesClasses } from '../data';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import {
  montarFormulaD20ComBonus,
  SolicitacaoRolagemRapida,
} from '../utils/animacaoDadosUtils';
import { BarraDeProgressoRecurso } from './BarraDeProgressoRecurso';
import { CampoInteiro, SecaoHeader, StepperValor } from './CommonInput';
import { ModalBuffsTemporarios } from './ModalBuffsTemporarios';
import { ModalCondicoes } from './ModalCondicoes';
import { ModalDetalheCondicao } from './ModalDetalheCondicao';

interface Props {
  ficha: FichaPersonagem;
  onChange: (nova: FichaPersonagem) => void;
  onRolarRapido?: (solicitacao: SolicitacaoRolagemRapida) => void;
}

export const AbaAtributos: React.FC<Props> = ({ ficha, onChange, onRolarRapido }) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [modalBuffsAberto, setModalBuffsAberto] = useState(false);
  const [modalCondicoesAberto, setModalCondicoesAberto] = useState(false);
  const [condicaoDetalheNome, setCondicaoDetalheNome] = useState<string | null>(null);
  const condicoesAtivas = obterCondicoesFicha(ficha);
  const { width: windowWidth } = useWindowDimensions();
  const [larguraContainer, setLarguraContainer] = useState(windowWidth);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - larguraContainer) > 4) {
      setLarguraContainer(w);
    }
  };

  // Breakpoints adaptados à largura real do painel (suporta Windows Tela Cheia, Split View e Celular)
  const isDesktop3Col = larguraContainer >= 1040;
  const isMedio2Col = larguraContainer >= 660 && larguraContainer < 1040;
  const isMobile = larguraContainer < 660;
  const isMultiCol = isDesktop3Col || isMedio2Col;

  const buffs = obterBuffsTemporarios(ficha);
  const temBuffs = temBuffsAtivos(ficha);
  const qtdBuffs = contarBuffsAtivos(ficha);

  const sugestao = React.useMemo(() => calcularSugestoesClasses(ficha), [ficha]);

  const pvBonusNum = Number(ficha.pvBonus) || 0;
  const pmBonusNum = Number(ficha.pmBonus) || 0;
  const pvTotalSugerido = sugestao ? Math.max(1, sugestao.pvTotal + pvBonusNum) : null;
  const pmTotalSugerido = sugestao ? Math.max(0, sugestao.pmTotal + pmBonusNum) : null;
  const bbaSugerido = sugestao ? sugestao.bba : null;

  const pvPendente = pvTotalSugerido !== null && ficha.pvTotal !== pvTotalSugerido;
  const pmPendente = pmTotalSugerido !== null && ficha.pmTotal !== pmTotalSugerido;
  const bbaPendente = bbaSugerido !== null && ficha.bba !== bbaSugerido;

  const itensSugestoesPendentes: string[] = [];
  if (pvPendente && pvTotalSugerido !== null) itensSugestoesPendentes.push(`PV (${pvTotalSugerido})`);
  if (pmPendente && pmTotalSugerido !== null) itensSugestoesPendentes.push(`PM (${pmTotalSugerido})`);
  if (bbaPendente && bbaSugerido !== null) itensSugestoesPendentes.push(`BBA (+${bbaSugerido})`);

  const temSugestoesPendentes = itensSugestoesPendentes.length > 0;

  const handleAplicarTodasSugestoes = () => {
    if (!sugestao) return;
    const atualizada: FichaPersonagem = { ...ficha };

    if (pvPendente && pvTotalSugerido !== null) {
      atualizada.pvTotal = pvTotalSugerido;
      atualizada.pvAtual =
        ficha.pvAtual === ficha.pvTotal
          ? pvTotalSugerido
          : Math.min(ficha.pvAtual, pvTotalSugerido);
    }

    if (pmPendente && pmTotalSugerido !== null) {
      atualizada.pmTotal = pmTotalSugerido;
      atualizada.pmAtual =
        ficha.pmAtual === ficha.pmTotal
          ? pmTotalSugerido
          : Math.min(ficha.pmAtual, pmTotalSugerido);
    }

    if (bbaPendente && bbaSugerido !== null) {
      atualizada.bba = bbaSugerido;
    }

    onChange(atualizada);
  };

  const pvMaxEfetivo = obterPvMaxEfetivo(ficha);
  const pmMaxEfetivo = obterPmMaxEfetivo(ficha);

  const meioNivel = obterMeioNivel(ficha.nivel);
  const infoLimiteDes = obterInfoLimiteDestreza(ficha);
  const modDes = infoLimiteDes.modEfetivo;
  const modCon = obterModAtributo(ficha, 'CON');
  const modSab = obterModAtributo(ficha, 'SAB');
  const bonusArmadura = obterBonusArmaduraEquipada(ficha);
  const bonusEscudo = obterBonusEscudoEquipado(ficha);
  const caTotal = calcularCaTotal(ficha);

  const fortOutros = Number(ficha.fortitudeOutros) || 0;
  const refOutros = Number(ficha.reflexosOutros) || 0;
  const vonOutros = Number(ficha.vontadeOutros) || 0;

  const fortTotal = calcularResistencia(ficha, 'fortitude');
  const refTotal = calcularResistencia(ficha, 'reflexos');
  const vonTotal = calcularResistencia(ficha, 'vontade');

  const iniciativaPericia: PericiaItem =
    (Array.isArray(ficha.pericias)
      ? ficha.pericias.find((p) => p?.nome?.trim().toLowerCase() === 'iniciativa')
      : undefined) || {
      id: 'iniciativa-fallback',
      nome: 'Iniciativa',
      atributoChave: 'DES',
      treinada: false,
      outrosBonus: 0,
    };
  const iniciativaTotal = calcularTotalPericia(ficha, iniciativaPericia);

  const handleDescansoPleno = () => {
    onChange({
      ...ficha,
      pvAtual: ficha.pvTotal,
      pmAtual: ficha.pmTotal,
      peAtual: ficha.peTotal ?? 0,
      pontosAcao: 1,
      buffsTemporarios: {
        forca: 0,
        destreza: 0,
        constituicao: 0,
        inteligencia: 0,
        sabedoria: 0,
        carisma: 0,
        fortitude: 0,
        reflexos: 0,
        vontade: 0,
        ca: 0,
        pvTemporario: 0,
        pvMax: 0,
        pmMax: 0,
      },
    });
    Alert.alert(
      'Resetar Atributos',
      'Todos os seus recursos atuais (PV, PM, PE e Pontos de Ação) foram restaurados aos valores padrão e todos os buffs temporários foram zerados!'
    );
  };

  const resistencias = [
    {
      chave: 'fortitudeOutros' as const,
      chaveBuff: 'fortitude' as const,
      nome: 'Fortitude',
      atrib: 'CON',
      mod: modCon,
      outros: fortOutros,
      buff: buffs.fortitude,
      total: fortTotal,
    },
    {
      chave: 'reflexosOutros' as const,
      chaveBuff: 'reflexos' as const,
      nome: 'Reflexos',
      atrib: 'DES',
      mod: modDes,
      outros: refOutros,
      buff: buffs.reflexos,
      total: refTotal,
    },
    {
      chave: 'vontadeOutros' as const,
      chaveBuff: 'vontade' as const,
      nome: 'Vontade',
      atrib: 'SAB',
      mod: modSab,
      outros: vonOutros,
      buff: buffs.vontade,
      total: vonTotal,
    },
  ];

  // =========================================================================
  // 1. BLOCO DE ATRIBUTOS BÁSICOS
  // =========================================================================
  const cardAtributosBasicos = (
    <View style={[styles.card, isMultiCol && styles.cardFlexFill]}>
      <SecaoHeader
        titulo="Atributos Básicos"
        subtitulo="Valores e modificadores"
      />
      <View
        style={[
          styles.cardBody,
          isMobile && styles.cardBodyCompact,
          isMultiCol && styles.cardBodyStretchBetween,
        ]}
      >
        {isMobile ? (
          <View style={styles.atributosGridMobile}>
            {ATRIBUTOS_LISTA.map((atrib) => {
              const valorBase = ficha[atrib.campo];
              const buff = buffs[atrib.campo];
              const valorTotal = valorBase + buff;
              const modTotal = obterModAtributo(ficha, atrib.sigla);
              const temBuff = buff !== 0;
              const ehDesLimitada = atrib.sigla === 'DES' && infoLimiteDes.limitado;

              return (
                <View key={atrib.sigla} style={styles.atributoMiniCard}>
                  <View style={styles.atributoMiniTop}>
                    <View style={styles.atributoMiniTitleCol}>
                      <Text style={styles.atributoSiglaCompact}>{atrib.sigla}</Text>
                      <Text style={styles.atributoNomeCompact} numberOfLines={1}>
                        {atrib.nome}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.modBadgeCompact,
                        temBuff && styles.modBadgeAtivo,
                        ehDesLimitada && styles.modBadgeLimitado,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modBadgeLabelCompact,
                          temBuff && styles.modBadgeLabelTotal,
                          ehDesLimitada && styles.modBadgeLabelLimitado,
                        ]}
                      >
                        {ehDesLimitada ? 'MÁX ARM' : temBuff ? `TOT ${valorTotal}` : 'MOD'}
                      </Text>
                      <Text
                        style={[
                          styles.modBadgeValueCompact,
                          temBuff && styles.modBadgeValueBuff,
                          ehDesLimitada && styles.modBadgeValueLimitado,
                        ]}
                      >
                        {formatarModificador(modTotal)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.atributoMiniStepperWrap}>
                    <StepperValor
                      valor={valorBase}
                      onValorChange={(novo) =>
                        onChange({ ...ficha, [atrib.campo]: novo })
                      }
                      min={1}
                      max={50}
                    />
                  </View>

                  {temBuff && (
                    <Text style={styles.atributoBaseNotaCenter}>
                      Base: {valorBase} ({formatarModificador(buff)})
                    </Text>
                  )}
                  {ehDesLimitada && (
                    <Text style={styles.atributoLimiteArmaduraNotaCenter} numberOfLines={2}>
                      🛡️ Máx. {formatarModificador(infoLimiteDes.modEfetivo)} ({infoLimiteDes.fonteNome} • sem arm.: {formatarModificador(infoLimiteDes.modBruto)})
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          ATRIBUTOS_LISTA.map((atrib, idx) => {
            const valorBase = ficha[atrib.campo];
            const buff = buffs[atrib.campo];
            const valorTotal = valorBase + buff;
            const modTotal = obterModAtributo(ficha, atrib.sigla);
            const temBuff = buff !== 0;
            const ehDesLimitada = atrib.sigla === 'DES' && infoLimiteDes.limitado;

            return (
              <View
                key={atrib.sigla}
                style={[
                  styles.atributoRow,
                  idx < ATRIBUTOS_LISTA.length - 1 && styles.atributoDivider,
                ]}
              >
                <View style={styles.atributoLabelCol}>
                  <Text style={styles.atributoSigla}>{atrib.sigla}</Text>
                  <Text style={styles.atributoNome} numberOfLines={1}>
                    {atrib.nome}
                  </Text>
                  {temBuff && (
                    <Text style={styles.atributoBaseNota}>
                      Base: {valorBase} ({formatarModificador(buff)} → {valorTotal})
                    </Text>
                  )}
                  {ehDesLimitada && (
                    <Text style={styles.atributoLimiteArmaduraNota} numberOfLines={2}>
                      🛡️ Máx. {formatarModificador(infoLimiteDes.modEfetivo)} por {infoLimiteDes.fonteNome} (sem arm.: {formatarModificador(infoLimiteDes.modBruto)})
                    </Text>
                  )}
                </View>

                <StepperValor
                  valor={valorBase}
                  onValorChange={(novo) =>
                    onChange({ ...ficha, [atrib.campo]: novo })
                  }
                  min={1}
                  max={50}
                />

                <View
                  style={[
                    styles.modBadge,
                    temBuff && styles.modBadgeAtivo,
                    ehDesLimitada && styles.modBadgeLimitado,
                  ]}
                >
                  {ehDesLimitada ? (
                    <>
                      <Text style={styles.modBadgeLabelLimitado} numberOfLines={1}>
                        MÁX ARM
                      </Text>
                      <Text style={[styles.modBadgeValue, styles.modBadgeValueLimitado]}>
                        {formatarModificador(modTotal)}
                      </Text>
                    </>
                  ) : temBuff ? (
                    <>
                      <Text style={styles.modBadgeLabelTotal} numberOfLines={1}>
                        {valorTotal} ({formatarModificador(buff)})
                      </Text>
                      <Text style={[styles.modBadgeValue, styles.modBadgeValueBuff]}>
                        {formatarModificador(modTotal)}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.modBadgeLabel}>MOD</Text>
                      <Text style={styles.modBadgeValue}>
                        {formatarModificador(modTotal)}
                      </Text>
                    </>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>
    </View>
  );

  // =========================================================================
  // 2. BLOCO DE PONTOS DE AÇÃO (PA)
  // =========================================================================
  const cardPontosAcao = (
    <View style={[styles.card, isMultiCol && styles.cardLastInCol]}>
      <SecaoHeader
        titulo="Pontos de Ação (PA)"
        subtitulo="Dados extras, CA ou ação adicional"
      />
      <View style={styles.cardBodyCompact}>
        <CampoInteiro
          label="PA Disponíveis"
          valor={ficha.pontosAcao ?? 1}
          onValorChange={(v) => onChange({ ...ficha, pontosAcao: Math.max(0, v) })}
          min={0}
          max={99}
          comStepper
        />
        <Text style={styles.helperTextCompact}>
          Inicia cada sessão com 1 PA. Permite dados extras no d20, bônus na CA, ação extra ou cura rápida.
        </Text>
      </View>
    </View>
  );

  // =========================================================================
  // 3. BLOCO DE VIDA (PV), MANA (PM) E ENERGIA (PE)
  // =========================================================================
  const cardRecursos = (
    <View style={[styles.card, isMultiCol && styles.cardFlexFillLast]}>
      <SecaoHeader
        titulo="Vida, Mana & Energia"
        subtitulo="PV, PM e PE do personagem"
      />
      <View
        style={[
          styles.cardBodyCompact,
          isMultiCol && styles.cardBodyStretchBetween,
        ]}
      >
        {/* PV - Vermelho */}
        <View style={[styles.statusSubBox, styles.statusSubBoxPv]}>
          <View style={styles.statusHeaderRow}>
            <Text style={[styles.statusGroupTitle, styles.statusTitlePv]}>
              ❤️ PONTOS DE VIDA (PV)
            </Text>
            <Text style={[styles.statusValDestaque, { color: COLORS.dangerText }]}>
              {ficha.pvAtual}
              {buffs.pvTemporario > 0 ? ` (+${buffs.pvTemporario})` : ''} / {pvMaxEfetivo}
              {buffs.pvMax !== 0 ? ` (${formatarModificador(buffs.pvMax)})` : ''}
            </Text>
          </View>
          <BarraDeProgressoRecurso
            atual={ficha.pvAtual}
            max={pvMaxEfetivo}
            cor="#C62828"
            corFundo="rgba(198,40,40,0.12)"
            unidade="PV"
          />
          {buffs.pvMax !== 0 && (
            <View style={styles.pvMaxBuffBadge}>
              <Text style={styles.pvMaxBuffBadgeText}>
                ✨ {formatarModificador(buffs.pvMax)} PV Máx. temp. (Base: {ficha.pvTotal} → Máx: {pvMaxEfetivo})
              </Text>
            </View>
          )}
          {buffs.pvTemporario > 0 && (
            <View style={styles.pvTempBadge}>
              <Text style={styles.pvTempBadgeText}>
                🛡️ +{buffs.pvTemporario} PV Temporário ativo (absorve dano antes do PV real)
              </Text>
            </View>
          )}
          <View style={styles.rowCompact}>
            <CampoInteiro
              label="PV Atuais"
              valor={ficha.pvAtual}
              onValorChange={(v) => onChange({ ...ficha, pvAtual: v })}
              min={-999}
              max={9999}
              comStepper
              style={styles.colDestaque}
            />
            <CampoInteiro
              label="Bônus"
              valor={Number(ficha.pvBonus) || 0}
              onValorChange={(novoBonus) => {
                const antigoBonus = Number(ficha.pvBonus) || 0;
                const delta = novoBonus - antigoBonus;
                const novoTotal = Math.max(1, (ficha.pvTotal || 10) + delta);
                const novoAtual =
                  ficha.pvAtual === ficha.pvTotal
                    ? novoTotal
                    : Math.max(0, ficha.pvAtual + delta);
                onChange({
                  ...ficha,
                  pvBonus: novoBonus,
                  pvTotal: novoTotal,
                  pvAtual: novoAtual,
                });
              }}
              min={-999}
              max={9999}
              style={styles.colSmall}
            />
            <CampoInteiro
              label="PV Totais"
              valor={ficha.pvTotal}
              onValorChange={(v) => onChange({ ...ficha, pvTotal: v })}
              min={1}
              max={9999}
              comStepper
              style={styles.colDestaque}
            />
          </View>
          {sugestao && pvTotalSugerido !== null && (
            <View style={styles.sugestaoRow}>
              <Text style={styles.sugestaoTexto} numberOfLines={2}>
                💡 Sugerido: <Text style={styles.sugestaoValor}>{pvTotalSugerido} PV</Text>{' '}
                ({pvBonusNum !== 0
                  ? `${sugestao.explicacaoPv} + ${pvBonusNum > 0 ? `+${pvBonusNum}` : pvBonusNum} bônus`
                  : sugestao.explicacaoPv})
              </Text>
              {pvPendente && (
                <TouchableOpacity
                  style={styles.btnAplicarSugestao}
                  onPress={() =>
                    onChange({
                      ...ficha,
                      pvTotal: pvTotalSugerido,
                      pvAtual:
                        ficha.pvAtual === ficha.pvTotal
                          ? pvTotalSugerido
                          : Math.min(ficha.pvAtual, pvTotalSugerido),
                    })
                  }
                >
                  <Text style={styles.btnAplicarSugestaoTexto}>Aplicar</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* PM - Azul */}
        <View style={[styles.statusSubBox, styles.statusSubBoxPm]}>
          <View style={styles.statusHeaderRow}>
            <Text style={[styles.statusGroupTitle, styles.statusTitlePm]}>
              ✨ PONTOS DE MAGIA (PM)
            </Text>
            <Text style={[styles.statusValDestaque, { color: COLORS.infoText }]}>
              {ficha.pmAtual} / {pmMaxEfetivo}
              {buffs.pmMax !== 0 ? ` (${formatarModificador(buffs.pmMax)})` : ''}
            </Text>
          </View>
          <BarraDeProgressoRecurso
            atual={ficha.pmAtual}
            max={pmMaxEfetivo}
            cor="#1565C0"
            corFundo="rgba(21,101,192,0.12)"
            unidade="PM"
          />
          {buffs.pmMax !== 0 && (
            <View style={styles.pmMaxBuffBadge}>
              <Text style={styles.pmMaxBuffBadgeText}>
                ✨ {formatarModificador(buffs.pmMax)} PM Máx. temp. (Base: {ficha.pmTotal} → Máx: {pmMaxEfetivo})
              </Text>
            </View>
          )}
          <View style={styles.rowCompact}>
            <CampoInteiro
              label="PM Atuais"
              valor={ficha.pmAtual}
              onValorChange={(v) => onChange({ ...ficha, pmAtual: v })}
              min={0}
              max={9999}
              comStepper
              style={styles.colDestaque}
            />
            <CampoInteiro
              label="Bônus"
              valor={Number(ficha.pmBonus) || 0}
              onValorChange={(novoBonus) => {
                const antigoBonus = Number(ficha.pmBonus) || 0;
                const delta = novoBonus - antigoBonus;
                const novoTotal = Math.max(0, (ficha.pmTotal || 0) + delta);
                const novoAtual =
                  ficha.pmAtual === ficha.pmTotal
                    ? novoTotal
                    : Math.max(0, ficha.pmAtual + delta);
                onChange({
                  ...ficha,
                  pmBonus: novoBonus,
                  pmTotal: novoTotal,
                  pmAtual: novoAtual,
                });
              }}
              min={-999}
              max={9999}
              style={styles.colSmall}
            />
            <CampoInteiro
              label="PM Totais"
              valor={ficha.pmTotal}
              onValorChange={(v) => onChange({ ...ficha, pmTotal: v })}
              min={0}
              max={9999}
              comStepper
              style={styles.colDestaque}
            />
          </View>
          {sugestao && pmTotalSugerido !== null && (
            <View style={styles.sugestaoRow}>
              <Text style={styles.sugestaoTexto} numberOfLines={2}>
                💡 Sugerido: <Text style={styles.sugestaoValor}>{pmTotalSugerido} PM</Text>{' '}
                ({pmBonusNum !== 0
                  ? `${sugestao.explicacaoPm} + ${pmBonusNum > 0 ? `+${pmBonusNum}` : pmBonusNum} bônus`
                  : sugestao.explicacaoPm})
              </Text>
              {pmPendente && (
                <TouchableOpacity
                  style={styles.btnAplicarSugestao}
                  onPress={() =>
                    onChange({
                      ...ficha,
                      pmTotal: pmTotalSugerido,
                      pmAtual:
                        ficha.pmAtual === ficha.pmTotal
                          ? pmTotalSugerido
                          : Math.min(ficha.pmAtual, pmTotalSugerido),
                    })
                  }
                >
                  <Text style={styles.btnAplicarSugestaoTexto}>Aplicar</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* PE - Amarelo */}
        <View style={[styles.statusSubBox, styles.statusSubBoxPe, { marginBottom: 0 }]}>
          <View style={styles.statusHeaderRow}>
            <Text style={[styles.statusGroupTitle, styles.statusTitlePe]}>
              ⚡ PONTOS DE ENERGIA (PE)
            </Text>
            <Text style={[styles.statusValDestaque, { color: '#E69500' }]}>
              {ficha.peAtual ?? 0} / {ficha.peTotal ?? 0}
            </Text>
          </View>
          <BarraDeProgressoRecurso
            atual={ficha.peAtual ?? 0}
            max={ficha.peTotal ?? 0}
            cor="#E69500"
            corFundo="rgba(230,149,0,0.14)"
            unidade="PE"
          />
          <View style={styles.rowCompact}>
            <CampoInteiro
              label="PE Atuais"
              valor={ficha.peAtual ?? 0}
              onValorChange={(v) => onChange({ ...ficha, peAtual: v })}
              min={0}
              max={9999}
              comStepper
              style={styles.col}
            />
            <CampoInteiro
              label="PE Totais"
              valor={ficha.peTotal ?? 0}
              onValorChange={(v) => onChange({ ...ficha, peTotal: v })}
              min={0}
              max={9999}
              comStepper
              style={styles.col}
            />
          </View>
        </View>
      </View>
    </View>
  );

  // =========================================================================
  // 4. BLOCO DE CLASSE DE ARMADURA (CA) — PRIMEIRO ITEM DA 3ª COLUNA
  // =========================================================================
  const cardCa = (
    <View style={styles.card}>
      <SecaoHeader
        titulo="Classe de Armadura (CA)"
        subtitulo="Defesa total e componentes"
      />
      <View style={styles.cardBodyCompact}>
        <View style={styles.caBanner}>
          <View style={styles.caBannerLeft}>
            <Text style={styles.caBannerTitle}>🛡️ CA TOTAL</Text>
            <Text style={styles.caFormulaText}>
              10 + {meioNivel} (1/2 Nív) + {modDes} (DES) + {bonusArmadura} (Arm.) +{' '}
              {bonusEscudo} (Esc.) + {ficha.caBonusTamanho} (Tam.) + {ficha.caOutrosBonus}{' '}
              (Outros)
            </Text>
          </View>
          <View style={styles.caTotalBadge}>
            <Text style={styles.caTotalText}>{caTotal}</Text>
          </View>
        </View>

        <View style={styles.caPillsRow}>
          <View style={styles.caPill}>
            <Text style={styles.caPillLabel}>Base</Text>
            <Text style={styles.caPillValue}>10</Text>
          </View>
          <View style={styles.caPill}>
            <Text style={styles.caPillLabel}>1/2 Nív</Text>
            <Text style={styles.caPillValue}>+{meioNivel}</Text>
          </View>
          <View style={styles.caPill}>
            <Text style={styles.caPillLabel}>
              {infoLimiteDes.limitado ? 'DES (Máx)' : 'DES'}
            </Text>
            <Text style={styles.caPillValue}>{formatarModificador(modDes)}</Text>
          </View>
          <View style={styles.caPill}>
            <Text style={styles.caPillLabel}>Arm.</Text>
            <Text style={styles.caPillValue}>+{bonusArmadura}</Text>
          </View>
          <View style={styles.caPill}>
            <Text style={styles.caPillLabel}>Esc.</Text>
            <Text style={styles.caPillValue}>+{bonusEscudo}</Text>
          </View>
          {buffs.ca !== 0 && (
            <View style={[styles.caPill, styles.caPillBuff]}>
              <Text style={[styles.caPillLabel, { color: COLORS.successText }]}>Buff</Text>
              <Text style={[styles.caPillValue, { color: COLORS.successText, fontWeight: 'bold' }]}>
                {formatarModificador(buffs.ca)}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.rowCompact}>
          <CampoInteiro
            label="Tamanho (CA)"
            valor={ficha.caBonusTamanho}
            onValorChange={(v) => onChange({ ...ficha, caBonusTamanho: v })}
            min={-20}
            max={20}
            style={styles.col}
          />
          <CampoInteiro
            label="Outros (CA)"
            valor={ficha.caOutrosBonus}
            onValorChange={(v) => onChange({ ...ficha, caOutrosBonus: v })}
            min={-50}
            max={99}
            style={styles.col}
          />
        </View>
      </View>
    </View>
  );

  // =========================================================================
  // 4. BLOCO DE RESISTÊNCIAS
  // =========================================================================
  const cardResistencias = (
    <View
      style={[
        styles.card,
        isDesktop3Col && styles.cardFlexFill,
        isMedio2Col && styles.cardLastInCol,
      ]}
    >
      <SecaoHeader
        titulo="Resistências"
        subtitulo="1/2 Nível + Mod. + Outros"
      />
      <View
        style={[
          styles.cardBodyCompact,
          isDesktop3Col && styles.cardBodyStretch,
        ]}
      >
        <View style={[styles.resTable, isDesktop3Col && styles.resTableStretch]}>
          <View style={styles.resHeaderRow}>
            <Text style={[styles.resTh, styles.resColNome]}>Resistência</Text>
            <Text style={[styles.resTh, styles.resColNum]}>1/2</Text>
            <Text style={[styles.resTh, styles.resColNum]}>Mod</Text>
            <Text style={[styles.resTh, styles.resColOutros]}>Outros</Text>
            <Text style={[styles.resTh, styles.resColTotal]}>Total</Text>
            {onRolarRapido && <Text style={[styles.resTh, styles.resColRolar]}>🎲</Text>}
          </View>

          {resistencias.map((res, idx) => (
            <View
              key={res.chave}
              style={[
                styles.resRow,
                isDesktop3Col && styles.resRowStretch,
                idx < resistencias.length - 1 && styles.atributoDivider,
              ]}
            >
              <View style={styles.resColNome}>
                <Text style={styles.resNomeText} numberOfLines={1}>
                  {res.nome}
                </Text>
                <Text style={styles.resAtribText}>{res.atrib}</Text>
              </View>

              <Text style={[styles.resCellText, styles.resColNum]}>
                +{meioNivel}
              </Text>

              <Text style={[styles.resCellText, styles.resColNum]}>
                {formatarModificador(res.mod)}
              </Text>

              <View style={styles.resColOutros}>
                <CampoInteiro
                  valor={res.outros}
                  onValorChange={(novo) =>
                    onChange({ ...ficha, [res.chave]: novo })
                  }
                  min={-99}
                  max={99}
                  compact
                />
                {res.buff !== 0 && (
                  <Text style={styles.resBuffNota}>
                    {formatarModificador(res.buff)} temp
                  </Text>
                )}
              </View>

              <View
                style={[
                  styles.resTotalBadge,
                  res.buff !== 0 && styles.resTotalBadgeBuff,
                ]}
              >
                <Text
                  style={[
                    styles.resTotalText,
                    res.buff !== 0 && styles.resTotalTextBuff,
                  ]}
                >
                  {formatarModificador(res.total)}
                </Text>
              </View>

              {onRolarRapido && (
                <TouchableOpacity
                  style={styles.btnRolarRes}
                  onPress={() =>
                    onRolarRapido({
                      origem: `Resistência: ${res.nome}`,
                      formula: montarFormulaD20ComBonus(res.total),
                    })
                  }
                  activeOpacity={0.75}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Rolar ${res.nome}`}
                >
                  <Text style={styles.btnRolarResIcon}>🎲</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>

        {/* Faixa de Iniciativa com rolagem rápida 1 toque */}
        <View style={styles.iniciativaStrip}>
          <View style={styles.iniciativaLeft}>
            <Text style={styles.iniciativaTitle}>⚡ Iniciativa</Text>
            <Text style={styles.iniciativaSub}>
              {iniciativaPericia.treinada ? 'Treinada • DES' : 'Não treinada • DES'}
            </Text>
          </View>
          <View style={styles.iniciativaRight}>
            <View style={styles.iniciativaBadge}>
              <Text style={styles.iniciativaValor}>
                {formatarModificador(iniciativaTotal)}
              </Text>
            </View>
            {onRolarRapido && (
              <TouchableOpacity
                style={styles.btnRolarIniciativa}
                onPress={() =>
                  onRolarRapido({
                    origem: 'Iniciativa',
                    formula: montarFormulaD20ComBonus(iniciativaTotal),
                  })
                }
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Rolar Iniciativa"
              >
                <Text style={styles.btnRolarIniciativaText}>🎲 Rolar</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </View>
  );

  // =========================================================================
  // 5. BLOCO DE BBA (BÔNUS BASE DE ATAQUE)
  // =========================================================================
  const cardBba = (
    <View
      style={[
        styles.card,
        isDesktop3Col && styles.cardLastInCol,
        isMedio2Col && styles.cardFlexFillLast,
      ]}
    >
      <SecaoHeader
        titulo="Bônus Base de Ataque"
        subtitulo={`1/2 Nível = +${meioNivel}`}
      />
      <View style={styles.cardBodyCompact}>
        <View style={styles.rowCompact}>
          <CampoInteiro
            label="BBA Base"
            valor={ficha.bba}
            onValorChange={(v) => onChange({ ...ficha, bba: v })}
            min={-20}
            max={99}
            style={styles.col}
          />
          <CampoInteiro
            label="Outros"
            valor={Number(ficha.bbaOutros) || 0}
            onValorChange={(v) => onChange({ ...ficha, bbaOutros: v })}
            min={-99}
            max={99}
            style={styles.col}
          />
          <View style={styles.bbaTotalCol}>
            <Text style={styles.bbaTotalLabel}>TOTAL</Text>
            <View style={styles.bbaTotalBadge}>
              <Text style={styles.bbaTotalText}>
                {formatarModificador(obterBbaTotal(ficha))}
              </Text>
            </View>
          </View>
        </View>

        {sugestao && (
          <View style={styles.sugestaoRow}>
            <Text style={styles.sugestaoTexto} numberOfLines={2}>
              💡 Sugerido: <Text style={styles.sugestaoValor}>+{sugestao.bba}</Text>{' '}
              ({sugestao.explicacaoBba})
            </Text>
            {ficha.bba !== sugestao.bba && (
              <TouchableOpacity
                style={styles.btnAplicarSugestao}
                onPress={() => onChange({ ...ficha, bba: sugestao.bba })}
              >
                <Text style={styles.btnAplicarSugestaoTexto}>Aplicar</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    </View>
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        isDesktop3Col && styles.contentDesktopWide,
        isMobile && styles.contentMobile,
      ]}
      keyboardShouldPersistTaps="handled"
      onLayout={handleLayout}
    >
      {/* BARRA SUPERIOR COMPACTA: BUFFS TEMPORÁRIOS + RESETAR ATRIBUTOS */}
      <View style={[styles.topActionsRow, isMobile && styles.topActionsRowMobile]}>
        <TouchableOpacity
          style={[
            styles.bannerBuffs,
            temBuffs && styles.bannerBuffsAtivo,
            styles.topActionBuffs,
          ]}
          onPress={() => setModalBuffsAberto(true)}
          activeOpacity={0.8}
          accessibilityLabel="Gerenciar Buffs e Efeitos Temporários"
        >
          <View style={styles.bannerBuffsLeft}>
            <Text style={styles.bannerBuffsIcon}>⚡</Text>
            <View style={styles.bannerBuffsTextCol}>
              <View style={styles.bannerBuffsTitleRow}>
                <Text style={styles.bannerBuffsTitle} numberOfLines={1}>
                  {isMobile ? 'Buffs Temp.' : 'Buffs & Efeitos Temporários'}
                </Text>
                {temBuffs && (
                  <View style={styles.badgeBuffsContador}>
                    <Text style={styles.badgeBuffsContadorText}>
                      {qtdBuffs} ATIVO(S)
                    </Text>
                  </View>
                )}
              </View>
              {!isMobile && (
                <Text style={styles.bannerBuffsSubtitle} numberOfLines={1}>
                  {temBuffs
                    ? 'Toque para visualizar ou editar bônus temporários'
                    : 'Adicione bônus temporários de atributos, resistências, CA, PV ou PM'}
                </Text>
              )}
            </View>
          </View>
          <Text style={styles.bannerBuffsActionText}>
            {isMobile ? '❯' : 'Configurar ❯'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.btnResetarAtributos, isMobile && styles.btnResetarMobile]}
          onPress={handleDescansoPleno}
          activeOpacity={0.8}
          accessibilityLabel="Resetar Atributos"
        >
          <Text style={styles.btnResetarAtributosIcon}>🔄</Text>
          <View style={styles.btnResetarAtributosTextCol}>
            <Text style={styles.btnResetarAtributosText} numberOfLines={1}>
              {isMobile ? 'Resetar' : 'Resetar Atributos'}
            </Text>
            {!isMobile && (
              <Text style={styles.btnResetarAtributosSub} numberOfLines={1}>
                Restaura PV, PM, PE, PA e zera buffs
              </Text>
            )}
          </View>
        </TouchableOpacity>
      </View>

      {/* BARRA DE CONDIÇÕES DE COMBATE (SINCRONIZADAS NA MESA ONLINE) */}
      <TouchableOpacity
        style={[
          styles.bannerCondicoes,
          condicoesAtivas.length > 0 && styles.bannerCondicoesAtivo,
        ]}
        onPress={() => setModalCondicoesAberto(true)}
        activeOpacity={0.8}
        accessibilityLabel="Gerenciar Condições de Combate"
      >
        <View style={styles.bannerCondicoesLeft}>
          <Text style={styles.bannerCondicoesIcon}>⚠️</Text>
          <View style={styles.bannerCondicoesTextCol}>
            <View style={styles.bannerCondicoesTitleRow}>
              <Text style={styles.bannerCondicoesTitle} numberOfLines={1}>
                Condições de Combate
              </Text>
              {condicoesAtivas.length > 0 && (
                <View style={styles.badgeCondicoesContador}>
                  <Text style={styles.badgeCondicoesContadorText}>
                    {condicoesAtivas.length} ATIVA(S)
                  </Text>
                </View>
              )}
            </View>
            {condicoesAtivas.length > 0 ? (
              <View style={styles.condicoesChipsPreview}>
                {condicoesAtivas.map((cond) => (
                  <TouchableOpacity
                    key={cond}
                    style={styles.condicaoChipInline}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      setCondicaoDetalheNome(cond);
                    }}
                    activeOpacity={0.75}
                    accessibilityLabel={`Ver regra da condição ${cond}`}
                  >
                    <Text style={styles.condicaoChipInlineText}>{cond}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <Text style={styles.bannerCondicoesSubtitle} numberOfLines={1}>
                Marque condições (Abalado, Caído, Desprevenido...) — visível ao vivo na mesa
              </Text>
            )}
          </View>
        </View>
        <Text style={styles.bannerCondicoesActionText}>
          {isMobile ? '❯' : 'Gerenciar ❯'}
        </Text>
      </TouchableOpacity>

      {/* BANNER GLOBAL DE SUGESTÕES PENDENTES (APLICA PV, PM E BBA DE UMA VEZ) */}
      {temSugestoesPendentes && (
        <View style={styles.bannerAplicarTodas}>
          <View style={styles.bannerAplicarTodasInfo}>
            <Text style={styles.bannerAplicarTodasTitle}>
              💡 Sugestões de classe pendentes
            </Text>
            <Text style={styles.bannerAplicarTodasDesc}>
              {itensSugestoesPendentes.join(' • ')}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.btnAplicarTodas}
            onPress={handleAplicarTodasSugestoes}
            activeOpacity={0.8}
            accessibilityLabel="Aplicar todas as sugestões pendentes de PV, PM e BBA"
          >
            <Text style={styles.btnAplicarTodasText}>✓ Aplicar Tudo</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* LAYOUT PRINCIPAL RESPONSIVO */}
      {isDesktop3Col ? (
        /* WINDOWS DESKTOP (3 COLUNAS): Atributos | PV, PM & PE | CA, Resistências & BBA */
        <View style={styles.desktop3ColRow}>
          <View style={styles.colAtributosDesktop}>
            {cardAtributosBasicos}
            {cardPontosAcao}
          </View>
          <View style={styles.colRecursosDesktop}>
            {cardRecursos}
          </View>
          <View style={styles.colResistenciasDesktop}>
            {cardCa}
            {cardResistencias}
            {cardBba}
          </View>
        </View>
      ) : isMedio2Col ? (
        /* WINDOWS SPLIT VIEW / TABLET (2 COLUNAS) */
        <View>
          <View style={styles.medio2ColRow}>
            <View style={styles.colAtributosMedio}>
              {cardAtributosBasicos}
              {cardPontosAcao}
            </View>
            <View style={styles.colRecursosMedio}>
              {cardRecursos}
            </View>
          </View>
          <View style={styles.medio2ColRow}>
            <View style={styles.colResistenciasMedio}>
              {cardCa}
              {cardResistencias}
            </View>
            <View style={styles.colBbaMedio}>
              {cardBba}
            </View>
          </View>
        </View>
      ) : (
        /* CELULAR / MOBILE (COMPACTO VERTICAL: Atributos 2x3 -> PV/PM/PE -> CA -> Resistências -> BBA & PA) */
        <View>
          {cardAtributosBasicos}
          {cardRecursos}
          {cardCa}
          {cardResistencias}
          {cardBba}
          {cardPontosAcao}
        </View>
      )}

      <ModalBuffsTemporarios
        visivel={modalBuffsAberto}
        ficha={ficha}
        onChange={onChange}
        onFechar={() => setModalBuffsAberto(false)}
      />

      <ModalCondicoes
        visivel={modalCondicoesAberto}
        tituloPersonagem={ficha.nomePersonagem || 'Personagem'}
        condicoesAtuais={condicoesAtivas}
        onSalvar={(novas) => {
          onChange({
            ...ficha,
            condicoes: novas.length > 0 ? novas : undefined,
          });
          setModalCondicoesAberto(false);
        }}
        onFechar={() => setModalCondicoesAberto(false)}
      />

      <ModalDetalheCondicao
        nomeCondicao={condicaoDetalheNome}
        onFechar={() => setCondicaoDetalheNome(null)}
        onEditarCondicoes={() => setModalCondicoesAberto(true)}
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
    paddingBottom: 32,
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
  },
  contentDesktopWide: {
    maxWidth: 1400,
    paddingHorizontal: 14,
  },
  contentMobile: {
    padding: 8,
    paddingBottom: 28,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    marginBottom: 12,
  },
  topActionsRowMobile: {
    gap: 8,
    marginBottom: 10,
  },
  topActionBuffs: {
    flex: 1.5,
    marginBottom: 0,
  },
  bannerAplicarTodas: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(139, 30, 30, 0.07)',
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
    gap: 10,
  },
  bannerAplicarTodasInfo: {
    flex: 1,
  },
  bannerAplicarTodasTitle: {
    fontSize: 12.5,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  bannerAplicarTodasDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  btnAplicarTodas: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 7,
  },
  btnAplicarTodasText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  desktop3ColRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  colAtributosDesktop: {
    flex: 0.96,
    minWidth: 280,
  },
  colRecursosDesktop: {
    flex: 1.38,
    minWidth: 360,
  },
  colResistenciasDesktop: {
    flex: 1.02,
    minWidth: 280,
  },
  medio2ColRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    marginBottom: 12,
  },
  colAtributosMedio: {
    flex: 0.95,
    minWidth: 260,
  },
  colRecursosMedio: {
    flex: 1.3,
    minWidth: 320,
  },
  colResistenciasMedio: {
    flex: 1.15,
  },
  colBbaMedio: {
    flex: 0.85,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  cardFlexFill: {
    flex: 1,
  },
  cardLastInCol: {
    marginBottom: 0,
  },
  cardFlexFillLast: {
    flex: 1,
    marginBottom: 0,
  },
  cardBody: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  cardBodyCompact: {
    padding: 10,
  },
  cardBodyStretch: {
    flex: 1,
  },
  cardBodyStretchBetween: {
    flex: 1,
    justifyContent: 'space-between',
  },
  resTableStretch: {
    flex: 1,
  },
  resRowStretch: {
    flex: 1,
  },
  rowCompact: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 6,
  },
  col: {
    flex: 1,
  },
  colSmall: {
    flex: 0.72,
  },
  colDestaque: {
    flex: 1.28,
  },
  // Atributos Desktop (Lista enxuta)
  atributoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
  },
  atributoDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceVariant,
  },
  atributoLabelCol: {
    flex: 1,
    paddingRight: 6,
  },
  atributoSigla: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  atributoNome: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  modBadge: {
    width: 58,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  modBadgeLabel: {
    fontSize: 8.5,
    fontWeight: 'bold',
    color: 'rgba(255,255,255,0.82)',
  },
  modBadgeValue: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  modBadgeValueBuff: {
    color: COLORS.successText,
  },
  // Atributos Mobile (Grade compacta 2x3)
  atributosGridMobile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  atributoMiniCard: {
    width: '48.5%',
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  atributoMiniTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  atributoMiniTitleCol: {
    flex: 1,
    paddingRight: 4,
  },
  atributoSiglaCompact: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  atributoNomeCompact: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
  },
  modBadgeCompact: {
    minWidth: 46,
    backgroundColor: COLORS.primary,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modBadgeLabelCompact: {
    fontSize: 8,
    fontWeight: 'bold',
    color: 'rgba(255,255,255,0.85)',
  },
  modBadgeValueCompact: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  atributoMiniStepperWrap: {
    alignItems: 'center',
  },
  atributoBaseNotaCenter: {
    fontSize: 9.5,
    color: COLORS.successText,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
  },
  // Sub-boxes PV, PM, PE, CA
  statusSubBox: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 8,
    padding: 9,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statusSubBoxPv: {
    borderLeftWidth: 4,
    borderLeftColor: '#C62828',
    backgroundColor: 'rgba(198,40,40,0.04)',
  },
  statusSubBoxPm: {
    borderLeftWidth: 4,
    borderLeftColor: '#1565C0',
    backgroundColor: 'rgba(21,101,192,0.04)',
  },
  statusSubBoxPe: {
    borderLeftWidth: 4,
    borderLeftColor: '#E69500',
    backgroundColor: 'rgba(230,149,0,0.05)',
  },
  statusHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  statusGroupTitle: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  statusTitlePv: {
    color: COLORS.dangerText,
  },
  statusTitlePm: {
    color: COLORS.infoText,
  },
  statusTitlePe: {
    color: '#D87A00',
  },
  statusValDestaque: {
    fontSize: 12.5,
    fontWeight: 'bold',
  },
  caSubBox: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 8,
    padding: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnResetarAtributos: {
    flex: 0.9,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  btnResetarMobile: {
    flex: 0.72,
    paddingHorizontal: 10,
  },
  btnResetarAtributosIcon: {
    fontSize: 17,
  },
  btnResetarAtributosTextCol: {
    flexShrink: 1,
  },
  btnResetarAtributosText: {
    color: COLORS.accentDarkText,
    fontSize: 12.5,
    fontWeight: 'bold',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  btnResetarAtributosSub: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    marginTop: 1,
  },
  caPillBuff: {
    backgroundColor: 'rgba(46, 107, 62, 0.12)',
    borderColor: '#2E6B3E',
    borderWidth: 1,
  },
  helperTextCompact: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 6,
    lineHeight: 15,
  },
  caBanner: {
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    padding: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  caBannerLeft: {
    flex: 1,
    paddingRight: 8,
  },
  caBannerTitle: {
    fontSize: 12.5,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  caFormulaText: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  caTotalBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  caTotalText: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: 'bold',
  },
  caPillsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 4,
  },
  caPill: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 6,
    paddingVertical: 5,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  caPillLabel: {
    fontSize: 9.5,
    color: COLORS.textSecondary,
  },
  caPillValue: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  // Tabela de Resistências
  resTable: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    overflow: 'hidden',
  },
  resHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceVariant,
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  resTh: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  resRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 7,
  },
  resColNome: {
    flex: 1,
    textAlign: 'left',
    paddingRight: 2,
  },
  resColNum: {
    width: 34,
    textAlign: 'center',
  },
  resColOutros: {
    width: 60,
    paddingHorizontal: 2,
  },
  resColTotal: {
    width: 48,
    textAlign: 'center',
  },
  resNomeText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  resAtribText: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
  },
  resCellText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  resTotalBadge: {
    width: 44,
    marginLeft: 4,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resTotalText: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  resTotalTextBuff: {
    color: COLORS.successText,
  },
  // Banner de Buffs
  bannerBuffs: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  bannerBuffsAtivo: {
    backgroundColor: 'rgba(200, 157, 60, 0.12)',
    borderColor: COLORS.gold,
    borderWidth: 1.5,
  },
  bannerBuffsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  bannerBuffsIcon: {
    fontSize: 18,
  },
  bannerBuffsTextCol: {
    flex: 1,
  },
  bannerBuffsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  bannerBuffsTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  bannerBuffsSubtitle: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  badgeBuffsContador: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 10,
  },
  badgeBuffsContadorText: {
    fontSize: 9,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  bannerBuffsActionText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.accentText,
    marginLeft: 6,
  },
  atributoBaseNota: {
    fontSize: 9.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  modBadgeAtivo: {
    backgroundColor: 'rgba(46, 107, 62, 0.14)',
    borderColor: 'rgba(46, 107, 62, 0.45)',
    borderWidth: 1,
  },
  modBadgeLabelTotal: {
    fontSize: 8,
    fontWeight: 'bold',
    color: COLORS.successText,
  },
  modBadgeLimitado: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1,
  },
  modBadgeLabelLimitado: {
    fontSize: 7.5,
    fontWeight: 'bold',
    color: COLORS.warningTextStrong,
  },
  modBadgeValueLimitado: {
    color: COLORS.warningTextStrong,
  },
  atributoLimiteArmaduraNota: {
    fontSize: 9.5,
    color: COLORS.warningTextStrong,
    fontWeight: '600',
    marginTop: 2,
  },
  atributoLimiteArmaduraNotaCenter: {
    fontSize: 9,
    color: COLORS.warningTextStrong,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
  },
  pvMaxBuffBadge: {
    marginTop: 5,
    backgroundColor: 'rgba(198, 40, 40, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(198, 40, 40, 0.25)',
    padding: 5,
    borderRadius: 6,
  },
  pvMaxBuffBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.dangerText,
    textAlign: 'center',
  },
  pmMaxBuffBadge: {
    marginTop: 5,
    backgroundColor: 'rgba(21, 101, 192, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(21, 101, 192, 0.25)',
    padding: 5,
    borderRadius: 6,
  },
  pmMaxBuffBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.infoText,
    textAlign: 'center',
  },
  pvTempBadge: {
    marginTop: 6,
    backgroundColor: 'rgba(198, 40, 40, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(198, 40, 40, 0.25)',
    padding: 5,
    borderRadius: 6,
  },
  pvTempBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.dangerText,
    textAlign: 'center',
  },
  resBuffNota: {
    fontSize: 9,
    fontWeight: 'bold',
    color: COLORS.successText,
    marginTop: 2,
    textAlign: 'center',
  },
  resTotalBadgeBuff: {
    backgroundColor: 'rgba(46, 107, 62, 0.2)',
    borderColor: 'rgba(46, 107, 62, 0.45)',
    borderWidth: 1,
  },
  sugestaoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    marginTop: 6,
    gap: 8,
  },
  sugestaoTexto: {
    flex: 1,
    fontSize: 10.5,
    color: COLORS.textSecondary,
  },
  sugestaoValor: {
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  btnAplicarSugestao: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  btnAplicarSugestaoTexto: {
    color: '#FFF',
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  bbaTotalCol: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 4,
  },
  bbaTotalLabel: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
    marginBottom: 4,
  },
  bbaTotalBadge: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    height: 42,
    paddingHorizontal: 12,
    minWidth: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bbaTotalText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  resColRolar: {
    width: 34,
    textAlign: 'center',
  },
  btnRolarRes: {
    width: 30,
    height: 30,
    borderRadius: 7,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  btnRolarResIcon: {
    fontSize: 14,
  },
  iniciativaStrip: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  iniciativaLeft: {
    flex: 1,
    minWidth: 0,
  },
  iniciativaTitle: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  iniciativaSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  iniciativaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iniciativaBadge: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    minWidth: 44,
    alignItems: 'center',
  },
  iniciativaValor: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  btnRolarIniciativa: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  btnRolarIniciativaText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  bannerCondicoes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
    gap: 10,
  },
  bannerCondicoesAtivo: {
    backgroundColor: COLORS.warningBgSoft,
    borderColor: '#D97706',
  },
  bannerCondicoesLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  bannerCondicoesIcon: {
    fontSize: 16,
  },
  bannerCondicoesTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  bannerCondicoesTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  bannerCondicoesTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
  },
  badgeCondicoesContador: {
    backgroundColor: '#D97706',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 10,
  },
  badgeCondicoesContadorText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  bannerCondicoesSubtitle: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  condicoesChipsPreview: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  condicaoChipInline: {
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  condicaoChipInlineText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.warningTextStrong,
  },
  bannerCondicoesActionText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
});
