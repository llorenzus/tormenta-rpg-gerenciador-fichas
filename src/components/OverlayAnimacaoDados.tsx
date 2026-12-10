import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { formatarModificador } from '../models/ficha';
import { RolagemSessao } from '../models/sessao';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import { DadoRolado } from '../utils/diceRoller';
import {
  tocarSomCritico,
  tocarSomFalhaCritica,
  tocarSomRolagemDados,
} from '../utils/diceSound';
import {
  DURACAO_AUTO_FECHAR_MS,
  DURACAO_ROLAGEM_ANIMACAO_MS,
  FormaGeometricaDado,
  MAX_DADOS_ANIMADOS,
  MAX_FILA_ANIMACAO_DADOS,
  PreferenciaAnimacaoDados,
  deveAnimarRolagem,
  obterFormaGeometricaDado,
  prepararDadosParaAnimacao,
} from '../utils/animacaoDadosUtils';

export interface OverlayAnimacaoDadosProps {
  /** Rolagens ao vivo vindas do Firestore (filtradas obrigatoriamente por criadoEm > entrouEmTimestamp) */
  rolagensSessao?: RolagemSessao[];
  /** Timestamp de entrada na sessão ativa (bloqueia animações de histórico antigo) */
  entrouEmTimestamp?: number | null;
  /** Fila externa de rolagens locais/solo (modo offline ou local) */
  rolagemLocalDisparada?: RolagemSessao | null;
  /** UID do usuário atual para filtrar "Só minhas rolagens" */
  usuarioUid?: string | null;
  /** UID do Mestre da mesa ativa (para exibir título "Mestre" nas rolagens do Mestre) */
  mestreUid?: string | null;
  /** Preferência de animação salva no AsyncStorage */
  preferencia: PreferenciaAnimacaoDados;
  /** Preferência de efeito sonoro salva no AsyncStorage (padrão: true) */
  somAtivo?: boolean;
  /** Conjunto compartilhado de IDs já animados para evitar replay ao alternar modais */
  idsJaAnimadosRef?: React.MutableRefObject<Set<string>>;
}

interface DadoAnimadoItemProps {
  dado: DadoRolado;
  indice: number;
  valorExibido: number;
  travado: boolean;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const DadoAnimadoItem: React.FC<DadoAnimadoItemProps> = ({
  dado,
  indice,
  valorExibido,
  travado,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const forma: FormaGeometricaDado = obterFormaGeometricaDado(dado.lados);
  const animProgresso = useRef(new Animated.Value(0)).current;
  const animQuique = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    animProgresso.setValue(0);
    animQuique.setValue(0);

    const atraso = Math.min(indice * 45, 220);

    Animated.sequence([
      Animated.delay(atraso),
      Animated.parallel([
        Animated.spring(animProgresso, {
          toValue: 1,
          friction: 5,
          tension: 90,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(animQuique, {
          toValue: 1,
          duration: Math.max(550, DURACAO_ROLAGEM_ANIMACAO_MS - atraso),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]).start();
  }, [animProgresso, animQuique, indice, dado.lados, dado.resultado]);

  const isCriticoD20 = travado && !dado.descartado && dado.lados === 20 && dado.resultado === 20;
  const isFalhaD20 = travado && !dado.descartado && dado.lados === 20 && dado.resultado === 1;

  const rotacao = animQuique.interpolate({
    inputRange: [0, 0.55, 0.85, 1],
    outputRange: ['-340deg', '-40deg', '10deg', '0deg'],
  });

  const translateY = animQuique.interpolate({
    inputRange: [0, 0.45, 0.72, 0.88, 1],
    outputRange: [-28, 4, -8, 2, 0],
  });

  const scale = animProgresso.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.35, 1.12, 1],
  });

  const corFundo = isCriticoD20
    ? '#B45309'
    : isFalhaD20
    ? COLORS.danger
    : COLORS.primary;

  const corBorda = isCriticoD20
    ? '#FDE047'
    : isFalhaD20
    ? '#FCA5A5'
    : COLORS.gold;

  const textoValor = `${dado.sinal === -1 ? '−' : ''}${valorExibido}`;

  const renderForma = () => {
    if (forma === 'triangulo') {
      // d4: Triângulo
      return (
        <View style={styles.shapeBox}>
          <View
            style={[
              styles.trianguloBorda,
              { borderBottomColor: corBorda },
            ]}
          />
          <View
            style={[
              styles.trianguloInterno,
              { borderBottomColor: corFundo },
            ]}
          />
          <View style={styles.trianguloTextoWrap}>
            <Text style={[styles.dadoNumero, dado.descartado && styles.textoDescartado]}>
              {textoValor}
            </Text>
            <Text style={styles.dadoLabel}>d{dado.lados}</Text>
          </View>
        </View>
      );
    }

    if (forma === 'quadrado') {
      // d6: Quadrado arredondado
      return (
        <View
          style={[
            styles.shapeQuadrado,
            { backgroundColor: corFundo, borderColor: corBorda },
          ]}
        >
          <Text style={[styles.dadoNumero, dado.descartado && styles.textoDescartado]}>
            {textoValor}
          </Text>
          <Text style={styles.dadoLabel}>d{dado.lados}</Text>
        </View>
      );
    }

    if (forma === 'losango') {
      // d8: Losango
      return (
        <View style={styles.shapeBox}>
          <View
            style={[
              styles.losangoRotacionado,
              { backgroundColor: corFundo, borderColor: corBorda },
            ]}
          />
          <View style={styles.centerOverlay}>
            <Text style={[styles.dadoNumero, dado.descartado && styles.textoDescartado]}>
              {textoValor}
            </Text>
            <Text style={styles.dadoLabel}>d{dado.lados}</Text>
          </View>
        </View>
      );
    }

    if (forma === 'pipa') {
      // d10 / d100: Pipa (diamante alongado com faceta superior)
      return (
        <View style={styles.shapeBox}>
          <View
            style={[
              styles.pipaCorpo,
              { backgroundColor: corFundo, borderColor: corBorda },
            ]}
          />
          <View style={styles.centerOverlay}>
            <Text
              style={[
                dado.lados === 100 ? styles.dadoNumeroPequeno : styles.dadoNumero,
                dado.descartado && styles.textoDescartado,
              ]}
            >
              {textoValor}
            </Text>
            <Text style={styles.dadoLabel}>d{dado.lados}</Text>
          </View>
        </View>
      );
    }

    if (forma === 'pentagono') {
      // d12: Pentágono / Escudo de 5 lados com borda dourada
      return (
        <View style={styles.shapeBox}>
          <View
            style={[
              styles.pentagonoTopoBorda,
              { borderBottomColor: corBorda },
            ]}
          />
          <View
            style={[
              styles.pentagonoTopoInterno,
              { borderBottomColor: corFundo },
            ]}
          />
          <View
            style={[
              styles.pentagonoBase,
              { backgroundColor: corFundo, borderColor: corBorda },
            ]}
          />
          <View style={styles.centerOverlay}>
            <Text style={[styles.dadoNumero, dado.descartado && styles.textoDescartado]}>
              {textoValor}
            </Text>
            <Text style={styles.dadoLabel}>d{dado.lados}</Text>
          </View>
        </View>
      );
    }

    // d20 (e demais): Hexágono / Icosaedro estilizado com borda dourada
    return (
      <View style={styles.shapeBox}>
        <View
          style={[
            styles.hexCapTopBorda,
            { borderBottomColor: corBorda },
          ]}
        />
        <View
          style={[
            styles.hexCapTopInterno,
            { borderBottomColor: corFundo },
          ]}
        />
        <View
          style={[
            styles.hexMiddle,
            { backgroundColor: corFundo, borderColor: corBorda },
          ]}
        />
        <View
          style={[
            styles.hexCapBottomBorda,
            { borderTopColor: corBorda },
          ]}
        />
        <View
          style={[
            styles.hexCapBottomInterno,
            { borderTopColor: corFundo },
          ]}
        />
        <View style={styles.centerOverlay}>
          <Text style={[styles.dadoNumero, dado.descartado && styles.textoDescartado]}>
            {textoValor}
          </Text>
          <Text style={styles.dadoLabel}>d{dado.lados}</Text>
        </View>
      </View>
    );
  };

  return (
    <Animated.View
      style={[
        styles.dadoWrapper,
        dado.descartado && styles.dadoDescartado,
        {
          transform: [{ translateY }, { scale }, { rotate: rotacao }],
        },
      ]}
    >
      {renderForma()}
    </Animated.View>
  );
};

export const OverlayAnimacaoDados: React.FC<OverlayAnimacaoDadosProps> = ({
  rolagensSessao = [],
  entrouEmTimestamp = null,
  rolagemLocalDisparada = null,
  usuarioUid = null,
  mestreUid = null,
  preferencia,
  somAtivo = true,
  idsJaAnimadosRef: idsJaAnimadosExternoRef,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [fila, setFila] = useState<RolagemSessao[]>([]);
  const [travado, setTravado] = useState<boolean>(false);
  const [valoresCiclados, setValoresCiclados] = useState<number[]>([]);

  const idsJaAnimadosInternoRef = useRef<Set<string>>(new Set());
  const idsJaAnimadosRef = idsJaAnimadosExternoRef ?? idsJaAnimadosInternoRef;
  const somAtivoRef = useRef<boolean>(somAtivo);
  somAtivoRef.current = somAtivo;

  const animCardEntrada = useRef(new Animated.Value(1)).current;
  const animTotalPop = useRef(new Animated.Value(0.75)).current;

  const rolagemAtual = fila.length > 0 ? fila[0] : null;

  const dispararVibraMobile = (padrao: number | number[]) => {
    if (Platform.OS === 'web') return;
    try {
      Vibration.vibrate(padrao);
    } catch {
      // Ignora em dispositivos sem suporte a vibração
    }
  };

  const enfileirarRolagens = (novas: RolagemSessao[]) => {
    if (novas.length === 0) return;
    setFila((prev) => {
      const combinado = [...prev, ...novas];
      return combinado.slice(-MAX_FILA_ANIMACAO_DADOS);
    });
  };

  // Se o usuário desativar animações, limpa imediatamente qualquer animação em curso
  useEffect(() => {
    if (preferencia === 'desativado') {
      setFila([]);
    }
  }, [preferencia]);

  // Observa novas rolagens da sessão online com filtro obrigatório criadoEm > entrouEmTimestamp
  useEffect(() => {
    if (rolagensSessao.length === 0) return;

    const novasParaAnimar: RolagemSessao[] = [];
    // Ordena da mais antiga para a mais nova entre as recém-chegadas para manter a ordem cronológica da fila
    const ordenadas = [...rolagensSessao].sort((a, b) => a.criadoEm - b.criadoEm);

    for (const r of ordenadas) {
      if (preferencia === 'desativado') {
        // Mesmo com animação visual desativada, toca efeito sonoro para novas rolagens pós-entrada se somAtivo
        if (
          somAtivoRef.current &&
          deveAnimarRolagem(r, {
            preferencia: 'todas',
            usuarioUid,
            entrouEmTimestamp,
            isLocalSolo: false,
            idsJaAnimados: idsJaAnimadosRef.current,
          })
        ) {
          idsJaAnimadosRef.current.add(r.id);
          tocarSomRolagemDados(r.dados.length);
          dispararVibraMobile([0, 22, 45, 18]);
        }
        continue;
      }

      if (
        deveAnimarRolagem(r, {
          preferencia,
          usuarioUid,
          entrouEmTimestamp,
          isLocalSolo: false,
          idsJaAnimados: idsJaAnimadosRef.current,
        })
      ) {
        idsJaAnimadosRef.current.add(r.id);
        novasParaAnimar.push(r);
      }
    }

    if (novasParaAnimar.length > 0) {
      enfileirarRolagens(novasParaAnimar);
    }
  }, [rolagensSessao, entrouEmTimestamp, usuarioUid, preferencia]);

  // Observa rolagens locais / modo solo (zero Firebase)
  useEffect(() => {
    if (!rolagemLocalDisparada) return;

    if (preferencia === 'desativado') {
      if (somAtivoRef.current && !idsJaAnimadosRef.current.has(rolagemLocalDisparada.id)) {
        idsJaAnimadosRef.current.add(rolagemLocalDisparada.id);
        tocarSomRolagemDados(rolagemLocalDisparada.dados.length);
        dispararVibraMobile([0, 22, 45, 18]);
      }
      return;
    }

    if (
      deveAnimarRolagem(rolagemLocalDisparada, {
        preferencia,
        usuarioUid,
        entrouEmTimestamp,
        isLocalSolo: true,
        idsJaAnimados: idsJaAnimadosRef.current,
      })
    ) {
      idsJaAnimadosRef.current.add(rolagemLocalDisparada.id);
      enfileirarRolagens([rolagemLocalDisparada]);
    }
  }, [rolagemLocalDisparada, preferencia, usuarioUid, entrouEmTimestamp]);

  const { dadosVisiveis, excedente } = useMemo(
    () =>
      rolagemAtual
        ? prepararDadosParaAnimacao(rolagemAtual.dados, MAX_DADOS_ANIMADOS)
        : { dadosVisiveis: [], excedente: 0 },
    [rolagemAtual]
  );

  // Ciclo da animação da rolagem atual: ~1s ciclando números + som -> trava resultado -> auto-fecha após ~3s
  useEffect(() => {
    if (!rolagemAtual) return;

    setTravado(false);
    animCardEntrada.setValue(0.2);
    animTotalPop.setValue(0.75);

    Animated.timing(animCardEntrada, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    if (somAtivoRef.current) {
      tocarSomRolagemDados(dadosVisiveis.length);
      dispararVibraMobile([0, 22, 45, 18, 55, 14]);
    }

    const gerarValoresAleatorios = () =>
      dadosVisiveis.map((d) => Math.floor(Math.random() * Math.max(2, d.lados)) + 1);

    setValoresCiclados(gerarValoresAleatorios());

    const intervalId = setInterval(() => {
      setValoresCiclados(gerarValoresAleatorios());
    }, 65);

    const timerTravar = setTimeout(() => {
      clearInterval(intervalId);
      setValoresCiclados(dadosVisiveis.map((d) => d.resultado));
      setTravado(true);

      if (somAtivoRef.current) {
        if (rolagemAtual.critico) {
          tocarSomCritico();
          dispararVibraMobile([0, 45, 60, 90]);
        } else if (rolagemAtual.falhaCritica) {
          tocarSomFalhaCritica();
          dispararVibraMobile(140);
        }
      }

      Animated.spring(animTotalPop, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }, DURACAO_ROLAGEM_ANIMACAO_MS);

    const timerFechar = setTimeout(() => {
      setFila((prev) => prev.slice(1));
    }, DURACAO_ROLAGEM_ANIMACAO_MS + DURACAO_AUTO_FECHAR_MS);

    return () => {
      clearInterval(intervalId);
      clearTimeout(timerTravar);
      clearTimeout(timerFechar);
    };
  }, [rolagemAtual?.id]);

  if (!rolagemAtual) {
    return null;
  }

  const handleDispensarAtual = () => {
    setFila((prev) => prev.slice(1));
  };

  const cardOpacity = animCardEntrada.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });
  const cardTranslateY = animCardEntrada.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 0],
  });

  const isCritico = travado && rolagemAtual.critico;
  const isFalhaCritica = travado && rolagemAtual.falhaCritica;

  return (
    <View
      style={[
        styles.overlayRoot,
        Platform.OS === 'web' && (styles.overlayRootWeb as any),
      ]}
      pointerEvents="box-none"
    >
      <Animated.View
        style={[
          styles.cardAnimatedWrap,
          { opacity: cardOpacity, transform: [{ translateY: cardTranslateY }] },
        ]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          activeOpacity={0.94}
          onPress={handleDispensarAtual}
          style={[
            styles.card,
            Platform.OS === 'web' && (styles.webPointerAuto as any),
            isCritico && styles.cardCritico,
            isFalhaCritica && styles.cardFalha,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Resultado da rolagem de dados. Toque para fechar."
        >
          {/* Cabeçalho compacto */}
          <View style={styles.cardHeader}>
            <View style={styles.headerTextCol}>
              <Text style={styles.personagemNome} numberOfLines={1}>
                🎲{' '}
                {mestreUid && rolagemAtual.autorUid === mestreUid
                  ? rolagemAtual.personagemNome && rolagemAtual.personagemNome !== 'Mestre'
                    ? rolagemAtual.personagemNome
                    : 'Mestre'
                  : rolagemAtual.personagemNome || rolagemAtual.autorNome}
              </Text>
              <Text style={styles.origemTexto} numberOfLines={1}>
                {rolagemAtual.origem} • {rolagemAtual.formula}
              </Text>
            </View>

            <View style={styles.headerRightCol}>
              {fila.length > 1 && (
                <View style={styles.filaBadge}>
                  <Text style={styles.filaBadgeText}>+{fila.length - 1}</Text>
                </View>
              )}
              <Text style={styles.fecharHint}>✕</Text>
            </View>
          </View>

          {/* Bandeja animada dos dados geométricos */}
          <View style={styles.dadosGrid}>
            {dadosVisiveis.map((dado, idx) => (
              <DadoAnimadoItem
                key={`${rolagemAtual.id}-dado-${idx}`}
                dado={dado}
                indice={idx}
                valorExibido={
                  travado ? dado.resultado : (valoresCiclados[idx] ?? dado.resultado)
                }
                travado={travado}
              />
            ))}

            {excedente > 0 && (
              <View style={styles.excedenteBadge}>
                <Text style={styles.excedenteBadgeText}>+{excedente} dados</Text>
              </View>
            )}
          </View>

          {/* Rodapé: Modificador + Total com destaque Crítico/Falha */}
          <View style={styles.footerRow}>
            <View style={styles.footerBadgesRow}>
              {rolagemAtual.modificador !== 0 && (
                <View style={styles.modPill}>
                  <Text style={styles.modPillText}>
                    Mod {formatarModificador(rolagemAtual.modificador)}
                  </Text>
                </View>
              )}

              {isCritico && (
                <View style={styles.critBadge}>
                  <Text style={styles.critBadgeText}>✨ CRÍTICO!</Text>
                </View>
              )}

              {isFalhaCritica && (
                <View style={styles.falhaBadge}>
                  <Text style={styles.falhaBadgeText}>💀 FALHA CRÍTICA!</Text>
                </View>
              )}

              {rolagemAtual.secreta && (
                <View style={styles.secretaBadge}>
                  <Text style={styles.secretaBadgeText}>🔒 Secreta</Text>
                </View>
              )}
            </View>

            <Animated.View
              style={[
                styles.totalBox,
                isCritico && styles.totalBoxCritico,
                isFalhaCritica && styles.totalBoxFalha,
                { transform: [{ scale: animTotalPop }] },
              ]}
            >
              <Text style={styles.totalLabel}>TOTAL</Text>
              <Text
                style={[
                  styles.totalValor,
                  isCritico && styles.totalValorCritico,
                  isFalhaCritica && styles.totalValorFalha,
                ]}
              >
                {travado ? rolagemAtual.total : '...'}
              </Text>
            </Animated.View>
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  overlayRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 99999,
    elevation: 999,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 58,
    paddingHorizontal: 14,
  },
  overlayRootWeb: {
    position: 'fixed' as any,
    pointerEvents: 'none' as any,
  },
  webPointerAuto: {
    pointerEvents: 'auto' as any,
  },
  cardAnimatedWrap: {
    width: '100%',
    maxWidth: 440,
  },
  card: {
    backgroundColor: '#261414',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.gold,
    padding: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.42,
    shadowRadius: 12,
    elevation: 12,
  },
  cardCritico: {
    borderColor: '#FACC15',
    backgroundColor: '#2B1F0B',
  },
  cardFalha: {
    borderColor: '#EF4444',
    backgroundColor: '#310E0E',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  personagemNome: {
    color: '#FFEAA7',
    fontSize: 14,
    fontWeight: 'bold',
  },
  origemTexto: {
    color: '#E5D5C0',
    fontSize: 11.5,
    marginTop: 1,
  },
  headerRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filaBadge: {
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  filaBadgeText: {
    color: '#1F1A17',
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  fecharHint: {
    color: '#C7B8A6',
    fontSize: 13,
    fontWeight: 'bold',
    paddingHorizontal: 4,
  },
  dadosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  dadoWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dadoDescartado: {
    opacity: 0.4,
  },
  shapeBox: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  centerOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // d4: Triângulo
  trianguloBorda: {
    width: 0,
    height: 0,
    borderLeftWidth: 28,
    borderRightWidth: 28,
    borderBottomWidth: 50,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  trianguloInterno: {
    position: 'absolute',
    top: 7,
    width: 0,
    height: 0,
    borderLeftWidth: 23,
    borderRightWidth: 23,
    borderBottomWidth: 41,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  trianguloTextoWrap: {
    position: 'absolute',
    top: 22,
    alignItems: 'center',
  },
  // d6: Quadrado arredondado
  shapeQuadrado: {
    width: 50,
    height: 50,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // d8: Losango
  losangoRotacionado: {
    width: 40,
    height: 40,
    borderRadius: 4,
    borderWidth: 2,
    transform: [{ rotate: '45deg' }],
  },
  // d10 / d100: Pipa
  pipaCorpo: {
    width: 36,
    height: 44,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 14,
    borderWidth: 2,
    transform: [{ rotate: '45deg' }],
  },
  // d12: Pentágono estilizado
  pentagonoTopoBorda: {
    position: 'absolute',
    top: 3,
    width: 0,
    height: 0,
    borderLeftWidth: 24,
    borderRightWidth: 24,
    borderBottomWidth: 16,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  pentagonoTopoInterno: {
    position: 'absolute',
    top: 6,
    width: 0,
    height: 0,
    borderLeftWidth: 22,
    borderRightWidth: 22,
    borderBottomWidth: 14,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  pentagonoBase: {
    position: 'absolute',
    top: 19,
    width: 48,
    height: 32,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    borderWidth: 2,
    borderTopWidth: 0,
  },
  // d20: Hexágono / Icosaedro estilizado
  hexCapTopBorda: {
    position: 'absolute',
    top: 1,
    width: 0,
    height: 0,
    borderLeftWidth: 24,
    borderRightWidth: 24,
    borderBottomWidth: 13,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  hexCapTopInterno: {
    position: 'absolute',
    top: 4,
    width: 0,
    height: 0,
    borderLeftWidth: 22,
    borderRightWidth: 22,
    borderBottomWidth: 11,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  hexMiddle: {
    width: 48,
    height: 28,
    borderLeftWidth: 2,
    borderRightWidth: 2,
  },
  hexCapBottomBorda: {
    position: 'absolute',
    bottom: 1,
    width: 0,
    height: 0,
    borderLeftWidth: 24,
    borderRightWidth: 24,
    borderTopWidth: 13,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  hexCapBottomInterno: {
    position: 'absolute',
    bottom: 4,
    width: 0,
    height: 0,
    borderLeftWidth: 22,
    borderRightWidth: 22,
    borderTopWidth: 11,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  dadoNumero: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
    lineHeight: 18,
  },
  dadoNumeroPequeno: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: 'bold',
    lineHeight: 15,
  },
  textoDescartado: {
    textDecorationLine: 'line-through',
  },
  dadoLabel: {
    color: '#FFEAA7',
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 10,
  },
  excedenteBadge: {
    backgroundColor: 'rgba(200, 157, 60, 0.25)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  excedenteBadgeText: {
    color: '#FFEAA7',
    fontSize: 12,
    fontWeight: 'bold',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(200, 157, 60, 0.28)',
    paddingTop: 8,
  },
  footerBadgesRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  modPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  modPillText: {
    color: '#FAF6EE',
    fontSize: 11.5,
    fontWeight: '700',
  },
  critBadge: {
    backgroundColor: '#FACC15',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  critBadgeText: {
    color: '#1F1A17',
    fontSize: 11,
    fontWeight: 'bold',
  },
  falhaBadge: {
    backgroundColor: COLORS.danger,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  falhaBadgeText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: 'bold',
  },
  secretaBadge: {
    backgroundColor: '#581C87',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  secretaBadgeText: {
    color: '#F3E8FF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  totalBox: {
    backgroundColor: COLORS.primary,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
    alignItems: 'center',
    minWidth: 64,
  },
  totalBoxCritico: {
    backgroundColor: '#CA8A04',
    borderColor: '#FEF08A',
  },
  totalBoxFalha: {
    backgroundColor: '#991B1B',
    borderColor: '#FCA5A5',
  },
  totalLabel: {
    color: '#FFEAA7',
    fontSize: 9,
    fontWeight: 'bold',
    letterSpacing: 0.6,
  },
  totalValor: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: 'bold',
    lineHeight: 22,
  },
  totalValorCritico: {
    color: '#FFFBEB',
  },
  totalValorFalha: {
    color: '#FEE2E2',
  },
});
