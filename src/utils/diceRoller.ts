export const MAX_DADOS_POR_ROLAGEM = 30;
export const MIN_LADOS_DADO = 2;
export const MAX_LADOS_DADO = 1000;
export const MAX_TAMANHO_FORMULA = 120;

export type ModoManterDados = 'kh' | 'kl';

export interface DadoRolado {
  lados: number;
  resultado: number;
  sinal: 1 | -1;
  descartado?: boolean;
}

export interface TermoDadoFormula {
  tipo: 'dado';
  sinal: 1 | -1;
  quantidade: number;
  lados: number;
  manter?: {
    modo: ModoManterDados;
    quantidade: number;
  };
}

export interface TermoConstanteFormula {
  tipo: 'constante';
  valor: number;
}

export type TermoFormula = TermoDadoFormula | TermoConstanteFormula;

export interface FormulaParseada {
  formulaOriginal: string;
  formulaNormalizada: string;
  termosDado: TermoDadoFormula[];
  modificador: number;
  totalDados: number;
}

export interface ResultadoRolagem {
  formulaOriginal: string;
  formulaNormalizada: string;
  dados: DadoRolado[];
  modificador: number;
  total: number;
  critico: boolean;
  falhaCritica: boolean;
}

export type GeradorAleatorio = () => number;

const REGEX_TERMO_DADO = /^(\d*)d(\d+)(?:(kh|kl)(\d*))?$/i;
const REGEX_TERMO_CONSTANTE = /^(\d+)$/;

function formatarTermoDado(termo: TermoDadoFormula): string {
  const base = `${termo.quantidade}d${termo.lados}`;
  if (!termo.manter) {
    return base;
  }
  return `${base}${termo.manter.modo}${termo.manter.quantidade}`;
}

function formatarFormulaNormalizada(
  termosDado: TermoDadoFormula[],
  modificador: number
): string {
  const partes: string[] = [];

  termosDado.forEach((termo, index) => {
    const textoDado = formatarTermoDado(termo);
    if (index === 0) {
      partes.push(termo.sinal === -1 ? `-${textoDado}` : textoDado);
    } else {
      partes.push(termo.sinal === -1 ? `- ${textoDado}` : `+ ${textoDado}`);
    }
  });

  if (modificador !== 0) {
    const absMod = Math.abs(modificador);
    if (partes.length === 0) {
      partes.push(modificador < 0 ? `-${absMod}` : `${absMod}`);
    } else {
      partes.push(modificador < 0 ? `- ${absMod}` : `+ ${absMod}`);
    }
  }

  return partes.join(' ');
}

function extrairTokensComSinal(formulaLimpa: string): Array<{ sinal: 1 | -1; corpo: string }> {
  const tokens: Array<{ sinal: 1 | -1; corpo: string }> = [];
  let i = 0;

  while (i < formulaLimpa.length) {
    let sinal: 1 | -1 = 1;

    if (formulaLimpa[i] === '+' || formulaLimpa[i] === '-') {
      sinal = formulaLimpa[i] === '-' ? -1 : 1;
      i++;
      if (i >= formulaLimpa.length || formulaLimpa[i] === '+' || formulaLimpa[i] === '-') {
        throw new Error('Operador inválido na fórmula de dados.');
      }
    } else if (tokens.length > 0) {
      throw new Error('Operador ausente entre termos da fórmula de dados.');
    }

    const inicio = i;
    while (i < formulaLimpa.length && formulaLimpa[i] !== '+' && formulaLimpa[i] !== '-') {
      i++;
    }

    const corpo = formulaLimpa.slice(inicio, i);
    if (!corpo) {
      throw new Error('Termo vazio na fórmula de dados.');
    }

    tokens.push({ sinal, corpo });
  }

  return tokens;
}

/**
 * Faz o parse e validação estrita de uma fórmula de RPG.
 * Suporta combinações como `1d20`, `2d20kh1`, `2d20kl1`, `1d10+2d4+3`, `3d6-1`, `1d100`.
 */
export function parsearFormula(formula: string): FormulaParseada {
  if (typeof formula !== 'string') {
    throw new Error('A fórmula de dados deve ser um texto.');
  }

  const trimmed = formula.trim();
  if (!trimmed) {
    throw new Error('Fórmula de dados vazia.');
  }

  if (trimmed.length > MAX_TAMANHO_FORMULA) {
    throw new Error(`Fórmula excede o tamanho máximo permitido (${MAX_TAMANHO_FORMULA} caracteres).`);
  }

  const compacta = trimmed.replace(/\s+/g, '');
  const tokens = extrairTokensComSinal(compacta);

  const termosDado: TermoDadoFormula[] = [];
  let modificador = 0;
  let totalDados = 0;

  for (const token of tokens) {
    const matchDado = token.corpo.match(REGEX_TERMO_DADO);
    if (matchDado) {
      const quantidadeStr = matchDado[1];
      const ladosStr = matchDado[2];
      const modoStr = matchDado[3]?.toLowerCase() as ModoManterDados | undefined;
      const manterQtdStr = matchDado[4];

      const quantidade = quantidadeStr === '' ? 1 : Number.parseInt(quantidadeStr, 10);
      const lados = Number.parseInt(ladosStr, 10);

      if (!Number.isFinite(quantidade) || quantidade < 1) {
        throw new Error(`Quantidade de dados inválida no termo "${token.corpo}".`);
      }

      if (!Number.isFinite(lados) || lados < MIN_LADOS_DADO || lados > MAX_LADOS_DADO) {
        throw new Error(
          `Quantidade de lados inválida (${lados}). Use dados entre d${MIN_LADOS_DADO} e d${MAX_LADOS_DADO}.`
        );
      }

      totalDados += quantidade;
      if (totalDados > MAX_DADOS_POR_ROLAGEM) {
        throw new Error(
          `Limite de segurança excedido: máximo de ${MAX_DADOS_POR_ROLAGEM} dados por rolagem.`
        );
      }

      let manter: TermoDadoFormula['manter'];
      if (modoStr) {
        const manterQuantidade = manterQtdStr === '' ? 1 : Number.parseInt(manterQtdStr, 10);
        if (!Number.isFinite(manterQuantidade) || manterQuantidade < 1) {
          throw new Error(`Modificador ${modoStr} inválido no termo "${token.corpo}".`);
        }
        if (manterQuantidade > quantidade) {
          throw new Error(
            `Não é possível manter ${manterQuantidade} dado(s) ao rolar ${quantidade}d${lados}.`
          );
        }
        manter = {
          modo: modoStr,
          quantidade: manterQuantidade,
        };
      }

      termosDado.push({
        tipo: 'dado',
        sinal: token.sinal,
        quantidade,
        lados,
        manter,
      });
      continue;
    }

    const matchConstante = token.corpo.match(REGEX_TERMO_CONSTANTE);
    if (matchConstante) {
      const valor = Number.parseInt(matchConstante[1], 10);
      if (!Number.isSafeInteger(valor)) {
        throw new Error(`Modificador numérico inválido: "${token.corpo}".`);
      }
      modificador += token.sinal * valor;
      continue;
    }

    throw new Error(`Termo inválido na fórmula de dados: "${token.corpo}".`);
  }

  if (termosDado.length === 0) {
    throw new Error('A fórmula precisa conter ao menos um dado (ex: 1d20).');
  }

  return {
    formulaOriginal: formula,
    formulaNormalizada: formatarFormulaNormalizada(termosDado, modificador),
    termosDado,
    modificador,
    totalDados,
  };
}

export function validarFormula(formula: string): { valida: boolean; erro?: string } {
  try {
    parsearFormula(formula);
    return { valida: true };
  } catch (erro) {
    return {
      valida: false,
      erro: erro instanceof Error ? erro.message : 'Fórmula inválida.',
    };
  }
}

function rolarUmDado(lados: number, rng: GeradorAleatorio): number {
  const amostra = rng();
  const clamped = Number.isFinite(amostra) ? Math.min(Math.max(amostra, 0), 0.999999999999) : 0;
  return Math.floor(clamped * lados) + 1;
}

/**
 * Executa a rolagem de uma fórmula de dados de RPG e retorna todos os detalhes individuais.
 * O parâmetro `rng` é opcional e útil para testes determinísticos.
 */
export function rolarFormula(
  formula: string,
  rng: GeradorAleatorio = Math.random
): ResultadoRolagem {
  const parseada = parsearFormula(formula);
  const dados: DadoRolado[] = [];

  for (const termo of parseada.termosDado) {
    const roladosTermo: DadoRolado[] = [];

    for (let i = 0; i < termo.quantidade; i++) {
      roladosTermo.push({
        lados: termo.lados,
        resultado: rolarUmDado(termo.lados, rng),
        sinal: termo.sinal,
      });
    }

    if (termo.manter && termo.manter.quantidade < roladosTermo.length) {
      const indicesOrdenados = roladosTermo
        .map((dado, idx) => ({ idx, resultado: dado.resultado }))
        .sort((a, b) => {
          if (termo.manter!.modo === 'kh') {
            return b.resultado - a.resultado || a.idx - b.idx;
          }
          return a.resultado - b.resultado || a.idx - b.idx;
        });

      const mantidos = new Set(
        indicesOrdenados.slice(0, termo.manter.quantidade).map((item) => item.idx)
      );

      roladosTermo.forEach((dado, idx) => {
        if (!mantidos.has(idx)) {
          dado.descartado = true;
        }
      });
    }

    dados.push(...roladosTermo);
  }

  let somaDados = 0;
  let critico = false;
  let falhaCritica = false;

  for (const dado of dados) {
    if (dado.descartado) continue;
    somaDados += dado.resultado * dado.sinal;

    if (dado.lados === 20 && dado.sinal === 1) {
      if (dado.resultado === 20) critico = true;
      if (dado.resultado === 1) falhaCritica = true;
    }
  }

  return {
    formulaOriginal: parseada.formulaOriginal,
    formulaNormalizada: parseada.formulaNormalizada,
    dados,
    modificador: parseada.modificador,
    total: somaDados + parseada.modificador,
    critico,
    falhaCritica,
  };
}

/**
 * Monta uma fórmula legível a partir dos dados selecionados na bandeja por toque.
 * Ordena os dados do maior poliedro para o menor (ex: { 10: 1, 4: 2 }, 3 -> "1d10 + 2d4 + 3").
 */
export function montarFormulaDaBandeja(
  itens: Record<number, number>,
  modificador: number = 0
): string {
  if (!itens || typeof itens !== 'object') {
    return '';
  }

  const entradasValidas = Object.entries(itens)
    .map(([ladosStr, qtdRaw]) => ({
      lados: Number.parseInt(ladosStr, 10),
      quantidade: Math.floor(Number(qtdRaw) || 0),
    }))
    .filter(
      (item) =>
        Number.isFinite(item.lados) &&
        item.lados >= MIN_LADOS_DADO &&
        item.lados <= MAX_LADOS_DADO &&
        item.quantidade > 0
    )
    .sort((a, b) => b.lados - a.lados);

  if (entradasValidas.length === 0) {
    return '';
  }

  const partes = entradasValidas.map((item) => `${item.quantidade}d${item.lados}`);
  const modLimpo = Number.isFinite(modificador) ? Math.trunc(modificador) : 0;

  if (modLimpo > 0) {
    return `${partes.join(' + ')} + ${modLimpo}`;
  }
  if (modLimpo < 0) {
    return `${partes.join(' + ')} - ${Math.abs(modLimpo)}`;
  }
  return partes.join(' + ');
}
