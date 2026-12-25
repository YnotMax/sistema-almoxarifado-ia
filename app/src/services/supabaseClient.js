import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const IS_DEMO_MODE = !SUPABASE_URL || !SUPABASE_ANON_KEY;

// ==========================================
// DADOS INICIAIS 100% SINTÉTICOS (MODO DEMO)
// ==========================================
const DEMO_TECNICOS_DEFAULT = [
  { id: 'demo-tec-1', nome: 'Carlos Silva', matricula: 'TEC-101', telefone: '(48) 99900-0101', filial: 'Filial Sul', ativo: true },
  { id: 'demo-tec-2', nome: 'Mariana Costa', matricula: 'TEC-102', telefone: '(48) 99900-0102', filial: 'Filial Sul', ativo: true },
  { id: 'demo-tec-3', nome: 'Rafael Souza', matricula: 'TEC-103', telefone: '(48) 99900-0103', filial: 'Filial Sul', ativo: true },
  { id: 'demo-tec-4', nome: 'Lucas Almeida', matricula: 'TEC-104', telefone: '(48) 99900-0104', filial: 'Filial Litoral', ativo: true }
];

const DEMO_DIVERGENCIAS_DEFAULT = [
  {
    id: 'demo-div-1',
    tipo_item: 'aparelho',
    identificador: '040.12.156',
    descricao: 'Condensadora Split Inverter 18.000 BTUs 220V (SP-INV-18000-COND)',
    tipo_divergencia: 'outra_filial',
    detalhes: 'Equipamento bipado fisicamente na Rua 98 da Filial Sul, mas saldo sistêmico consta na Filial Litoral.',
    resolvido: false,
    criado_em: '2026-12-23T14:20:00Z'
  },
  {
    id: 'demo-div-2',
    tipo_item: 'aparelho',
    identificador: '040.12.178',
    descricao: 'Televisor Hotel LED 50" 4K Smart Commercial (TV-LED-50UHD-PRO)',
    tipo_divergencia: 'cliente',
    detalhes: 'Devolvido de locação e armazenado no galpão, aguardando baixa sistêmica de contrato.',
    resolvido: false,
    criado_em: '2026-12-23T16:05:00Z'
  },
  {
    id: 'demo-div-3',
    tipo_item: 'material',
    identificador: '01904',
    descricao: 'TUBO DE COBRE FLEXÍVEL 3/8 POL (ROLO 15M)',
    tipo_divergencia: 'sobra_bimer',
    detalhes: 'Saldo zerado na filial no ERP Bimer, porém existem 2 rolos fracionados na prateleira B2 (8 rolos na Matriz).',
    resolvido: false,
    criado_em: '2026-12-24T09:15:00Z'
  },
  {
    id: 'demo-div-4',
    tipo_item: 'aparelho',
    identificador: '040.12.162',
    descricao: 'Frigobar Compacto 80L 220V Branco (FRG-080L-BR)',
    tipo_divergencia: 'outra_filial',
    detalhes: 'Transferência física concluída sem lançamento de nota entre filiais.',
    resolvido: false,
    criado_em: '2026-12-24T10:40:00Z'
  },
  {
    id: 'demo-div-5',
    tipo_item: 'aparelho',
    identificador: '040.10.109',
    descricao: 'Evaporadora Split Inverter 12.000 BTUs 220V (SP-INV-12000-EVAP)',
    tipo_divergencia: 'sem_etiqueta',
    detalhes: 'Etiqueta patrimonial reimpressa em QR Code e vinculada ao nº de série no inventário.',
    resolvido: true,
    criado_em: '2026-12-22T11:10:00Z'
  }
];

const DEMO_ESTOQUES = [
  'Sul - Aparelhos',
  'Sul - Climatização',
  'Sul - Serviços',
  'Litoral - Aparelhos',
  'Matriz - Aparelhos'
];

function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

// Cliente mock fluente compatível com chamadas .from().select().eq().order() em Modo Demo
function createDemoSupabaseMock() {
  const getTable = (table) => {
    if (table === 'historico_divergencias') {
      const existing = loadLocal('logicore_demo_divergencias', null);
      if (existing) return existing;
      saveLocal('logicore_demo_divergencias', DEMO_DIVERGENCIAS_DEFAULT);
      return DEMO_DIVERGENCIAS_DEFAULT;
    }
    if (table === 'tecnicos') {
      const existing = loadLocal('logicore_demo_tecnicos', null);
      if (existing) return existing;
      saveLocal('logicore_demo_tecnicos', DEMO_TECNICOS_DEFAULT);
      return DEMO_TECNICOS_DEFAULT;
    }
    if (table === 'aparelhos') {
      return loadLocal('logicore_demo_aparelhos_contados', []);
    }
    return [];
  };

  const setTable = (table, rows) => {
    if (table === 'historico_divergencias') saveLocal('logicore_demo_divergencias', rows);
    if (table === 'tecnicos') saveLocal('logicore_demo_tecnicos', rows);
    if (table === 'aparelhos') saveLocal('logicore_demo_aparelhos_contados', rows);
  };

  const makeBuilder = (table) => {
    const filters = [];
    let mode = 'select'; // 'select' | 'insert' | 'upsert' | 'update' | 'delete'
    let opPayload = null;
    let maxRows = null;

    const matchOrExpr = (row, expr) => {
      return String(expr)
        .split(',')
        .some((part) => {
          const m = part.trim().match(/^([^.]+)\.eq\.(.+)$/);
          if (m) return String(row[m[1]] ?? '').toLowerCase() === String(m[2]).toLowerCase();
          return false;
        });
    };

    const execute = () => {
      const curr = getTable(table);
      const matches = (r) => filters.every((f) => f(r));

      if (mode === 'insert') {
        const list = Array.isArray(opPayload) ? opPayload : [opPayload];
        const inserted = list.map((it) => ({
          id: it.id || `demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          criado_em: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...it
        }));
        setTable(table, [...inserted, ...curr]);
        return { data: inserted, error: null };
      }

      if (mode === 'upsert') {
        const list = Array.isArray(opPayload) ? opPayload : [opPayload];
        if (table === 'aparelhos') {
          const map = new Map(curr.map((r) => [r.etiqueta, r]));
          list.forEach((it) => map.set(it.etiqueta, { ...it, updated_at: new Date().toISOString() }));
          setTable(table, Array.from(map.values()));
        }
        return { data: list, error: null };
      }

      if (mode === 'update') {
        const next = curr.map((r) => (matches(r) ? { ...r, ...opPayload } : r));
        setTable(table, next);
        const updatedRows = next.filter(matches);
        return { data: updatedRows, error: null };
      }

      if (mode === 'delete') {
        setTable(table, curr.filter((r) => !matches(r)));
        return { data: null, error: null };
      }

      let rows = curr.filter(matches);
      if (typeof maxRows === 'number') rows = rows.slice(0, maxRows);
      return { data: rows, error: null };
    };

    const builder = {
      select() { return builder; },
      insert(items) { mode = 'insert'; opPayload = items; return builder; },
      upsert(items) { mode = 'upsert'; opPayload = items; return builder; },
      update(patch) { mode = 'update'; opPayload = patch; return builder; },
      delete() { mode = 'delete'; return builder; },
      eq(col, val) { filters.push((r) => r[col] === val); return builder; },
      neq(col, val) { filters.push((r) => r[col] !== val); return builder; },
      gt(col, val) { filters.push((r) => Number(r[col] ?? 0) > Number(val)); return builder; },
      gte(col, val) { filters.push((r) => Number(r[col] ?? 0) >= Number(val)); return builder; },
      lt(col, val) { filters.push((r) => Number(r[col] ?? 0) < Number(val)); return builder; },
      lte(col, val) { filters.push((r) => Number(r[col] ?? 0) <= Number(val)); return builder; },
      in(col, vals) { filters.push((r) => Array.isArray(vals) && vals.includes(r[col])); return builder; },
      is(col, val) { filters.push((r) => (val === null ? r[col] == null : r[col] === val)); return builder; },
      ilike(col, pat) {
        const needle = String(pat || '').replace(/%/g, '').toLowerCase();
        filters.push((r) => String(r[col] ?? '').toLowerCase().includes(needle));
        return builder;
      },
      like(col, pat) { return builder.ilike(col, pat); },
      or(expr) { filters.push((r) => matchOrExpr(r, expr)); return builder; },
      not() { return builder; },
      match(obj) {
        Object.entries(obj || {}).forEach(([k, v]) => filters.push((r) => r[k] === v));
        return builder;
      },
      order() { return builder; },
      limit(n) { maxRows = n; return builder; },
      range() { return builder; },
      maybeSingle() {
        const res = execute();
        const row = Array.isArray(res.data) ? (res.data[0] || null) : res.data;
        return Promise.resolve({ data: row, error: null });
      },
      single() {
        const res = execute();
        const row = Array.isArray(res.data) ? (res.data[0] || null) : res.data;
        return Promise.resolve({ data: row, error: null });
      },
      then(resolve, reject) {
        return Promise.resolve(execute()).then(resolve, reject);
      },
      catch(reject) {
        return Promise.resolve(execute()).catch(reject);
      },
      finally(cb) {
        return Promise.resolve(execute()).finally(cb);
      }
    };
    return builder;
  };

  return {
    from: (table) => makeBuilder(table)
  };
}

export const supabase = IS_DEMO_MODE
  ? createDemoSupabaseMock()
  : createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ==========================================
// HELPERS & OPERAÇÕES DE MATERIAIS (ERP BIMER)
// ==========================================
function parseNumeric(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = typeof val === 'number' ? val : parseFloat(String(val).replace(',', '.'));
  return isNaN(num) ? fallback : num;
}

export async function sincronizarMateriaisNoSupabase(materiais, onProgresso) {
  if (!materiais || materiais.length === 0) return { sucesso: true, total: 0 };
  if (IS_DEMO_MODE) {
    if (onProgresso) onProgresso(100);
    return { sucesso: true, total: materiais.length, demo: true };
  }

  const BATCH_SIZE = 500;
  let inseridos = 0;
  for (let i = 0; i < materiais.length; i += BATCH_SIZE) {
    const lote = materiais.slice(i, i + BATCH_SIZE).map((m) => ({
      codigo: String(m.codigo).trim(),
      nome: String(m.nome).trim(),
      unidade: m.unidade || 'UN',
      ean: m.ean || null,
      saldo_bimer: parseNumeric(m.saldo_bimer !== undefined ? m.saldo_bimer : m.quantidade, 0),
      grupo: m.grupo || null,
      familia: m.familia || null,
      empresa: m.empresa || 'TECHCLIMA SUL',
      updated_at: new Date().toISOString()
    }));

    const { error } = await supabase.from('materiais').upsert(lote, { onConflict: 'codigo' });
    if (error) throw error;
    inseridos += lote.length;
    if (onProgresso) onProgresso(Math.round((inseridos / materiais.length) * 100));
  }
  return { sucesso: true, total: inseridos };
}

export async function sincronizarCisEstoques(registros, onProgresso) {
  if (!registros || registros.length === 0) return { sucesso: true, total: 0 };
  if (IS_DEMO_MODE) {
    if (onProgresso) onProgresso(100);
    return { sucesso: true, total: registros.length, demo: true };
  }

  const BATCH_SIZE = 500;
  let inseridos = 0;
  for (let i = 0; i < registros.length; i += BATCH_SIZE) {
    const lote = registros.slice(i, i + BATCH_SIZE).map((r) => ({
      estoque: String(r.estoque || '').trim(),
      material: String(r.material || r.material_modelo || '').trim(),
      tipo_aparelho: r.tipo_aparelho || r.tipo || 'Outro',
      em_estoque: parseNumeric(r.em_estoque !== undefined ? r.em_estoque : r.emEstoque, 0),
      em_pedido_compra: parseNumeric(r.em_pedido_compra !== undefined ? r.em_pedido_compra : r.emPedidoCompra, 0),
      em_reserva: parseNumeric(r.em_reserva !== undefined ? r.em_reserva : r.emReserva, 0),
      em_requisicao: parseNumeric(r.em_requisicao !== undefined ? r.em_requisicao : r.emRequisicao, 0),
      em_transferencia: parseNumeric(r.em_transferencia !== undefined ? r.em_transferencia : r.emTransferencia, 0),
      em_pendencia_reserva: parseNumeric(r.em_pendencia_reserva !== undefined ? r.em_pendencia_reserva : r.emPendenciaReserva, 0),
      updated_at: new Date().toISOString()
    })).filter((r) => r.estoque && r.material);

    if (lote.length === 0) continue;
    const { error } = await supabase.from('cis_estoques').upsert(lote, { onConflict: 'estoque,material' });
    if (error) throw error;
    inseridos += lote.length;
    if (onProgresso) onProgresso(Math.round((inseridos / registros.length) * 100));
  }
  return { sucesso: true, total: inseridos };
}

export async function listarEstoquesCisDisponiveis() {
  if (IS_DEMO_MODE) return DEMO_ESTOQUES;
  try {
    const { data, error } = await supabase.from('cis_estoques').select('estoque').limit(2000);
    if (error) throw error;
    const unique = Array.from(new Set((data || []).map((d) => d.estoque))).sort();
    return unique.length > 0 ? unique : DEMO_ESTOQUES;
  } catch {
    return DEMO_ESTOQUES;
  }
}

export async function sincronizarAparelhosNoSupabase(aparelhos, onProgresso) {
  if (!aparelhos || aparelhos.length === 0) return { sucesso: true, total: 0 };
  if (IS_DEMO_MODE) {
    if (onProgresso) onProgresso(100);
    return { sucesso: true, total: aparelhos.length, demo: true };
  }

  const BATCH_SIZE = 200;
  let inseridos = 0;
  for (let i = 0; i < aparelhos.length; i += BATCH_SIZE) {
    const lote = aparelhos.slice(i, i + BATCH_SIZE).map((a) => {
      const rawEtiq = a.etiqueta || a.patrimonio || a.codigoAparelho;
      if (!rawEtiq || !String(rawEtiq).trim()) return null;
      return {
        etiqueta: String(rawEtiq).trim(),
        codigo_aparelho: a.codigoAparelho || a.codigo_aparelho || null,
        material_modelo: a.materialModelo || a.material_modelo || a.modelo || 'Não informado',
        categoria: a.categoria || null,
        tipo: a.tipo || 'Outro',
        estado: a.estado || 'Novo',
        numero_serie: a.serie || a.numero_serie || null,
        proprietario: a.proprietario || 'TechClima Logística — Filial Sul',
        estoque_cis: a.estoqueCis || a.estoque || 'Sul - Aparelhos',
        status_divergencia: a.statusDivergencia || a.status_divergencia || 'ok',
        observacoes: a.obs || a.observacoes || null,
        updated_at: new Date().toISOString()
      };
    }).filter(Boolean);

    if (lote.length === 0) continue;
    const { error } = await supabase.from('aparelhos').upsert(lote, { onConflict: 'etiqueta' });
    if (error) throw error;
    inseridos += lote.length;
    if (onProgresso) onProgresso(Math.round((inseridos / aparelhos.length) * 100));
  }
  return { sucesso: true, total: inseridos };
}

// ==========================================
// TÉCNICOS & PERFIL DO OPERADOR
// ==========================================
export async function listarTecnicos(somenteAtivos = true) {
  if (IS_DEMO_MODE) {
    const all = loadLocal('logicore_demo_tecnicos', DEMO_TECNICOS_DEFAULT);
    return somenteAtivos ? all.filter((t) => t.ativo !== false) : all;
  }
  let query = supabase.from('tecnicos').select('*').order('nome', { ascending: true });
  if (somenteAtivos) query = query.eq('ativo', true);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function criarTecnico({ nome, matricula = null, telefone = null, filial = 'Filial Sul' }) {
  if (IS_DEMO_MODE) {
    const all = loadLocal('logicore_demo_tecnicos', DEMO_TECNICOS_DEFAULT);
    const novo = {
      id: `demo-tec-${Date.now()}`,
      nome: nome.trim(),
      matricula: matricula ? matricula.trim() : `TEC-${100 + all.length + 1}`,
      telefone: telefone ? telefone.trim() : null,
      filial: filial.trim(),
      ativo: true
    };
    saveLocal('logicore_demo_tecnicos', [...all, novo]);
    return novo;
  }
  const { data, error } = await supabase
    .from('tecnicos')
    .insert([{ nome: nome.trim(), matricula, telefone, filial: filial.trim(), ativo: true }])
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function atualizarTecnico(id, updates) {
  if (IS_DEMO_MODE) {
    const all = loadLocal('logicore_demo_tecnicos', DEMO_TECNICOS_DEFAULT);
    const next = all.map((t) => (t.id === id ? { ...t, ...updates } : t));
    saveLocal('logicore_demo_tecnicos', next);
    return next.find((t) => t.id === id);
  }
  const { data, error } = await supabase.from('tecnicos').update(updates).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deletarTecnico(id) {
  if (IS_DEMO_MODE) {
    const all = loadLocal('logicore_demo_tecnicos', DEMO_TECNICOS_DEFAULT);
    saveLocal('logicore_demo_tecnicos', all.filter((t) => t.id !== id));
    return true;
  }
  const { error } = await supabase.from('tecnicos').delete().eq('id', id);
  if (error) throw error;
  return true;
}

export async function obterPerfilOperador(nome = 'Tony Costa') {
  const defaultProfile = {
    nome,
    cargo: 'Almoxarife Líder',
    filial_padrao: 'Filial Sul',
    estoques_ativos: ['Sul - Aparelhos', 'Sul - Climatização', 'Sul - Serviços'],
    sound_enabled: true
  };
  if (IS_DEMO_MODE) {
    return loadLocal('logicore_demo_perfil', defaultProfile);
  }
  try {
    const { data, error } = await supabase.from('perfis_usuarios').select('*').eq('nome', nome).limit(1).maybeSingle();
    if (error) throw error;
    if (data) return data;
    const { data: novo, error: insErr } = await supabase.from('perfis_usuarios').insert([defaultProfile]).select().single();
    if (insErr) throw insErr;
    return novo;
  } catch {
    return defaultProfile;
  }
}

export async function salvarPerfilOperador(perfil) {
  const payload = {
    nome: perfil.nome,
    cargo: perfil.cargo || 'Almoxarife',
    filial_padrao: perfil.filial_padrao || 'Filial Sul',
    estoques_ativos: perfil.estoques_ativos || ['Sul - Aparelhos'],
    sound_enabled: perfil.sound_enabled !== false,
    updated_at: new Date().toISOString()
  };
  if (IS_DEMO_MODE) {
    saveLocal('logicore_demo_perfil', payload);
    return payload;
  }
  if (perfil.id) {
    const { data, error } = await supabase.from('perfis_usuarios').update(payload).eq('id', perfil.id).select().single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase.from('perfis_usuarios').insert([payload]).select().single();
  if (error) throw error;
  return data;
}

export async function salvarRequisicaoNoSupabase({ tecnicoNome, tecnicoId, tipo = 'materiais', observacoes, assinaturaBase64, itens }) {
  if (IS_DEMO_MODE) {
    const reqs = loadLocal('logicore_demo_requisicoes', []);
    const reqData = {
      id: `demo-req-${Date.now()}`,
      numero_requisicao: reqs.length + 1001,
      tecnico_nome: tecnicoNome,
      tecnico_id: tecnicoId || null,
      tipo,
      observacoes,
      assinatura_base64: assinaturaBase64,
      itens,
      status: 'pendente',
      created_at: new Date().toISOString()
    };
    saveLocal('logicore_demo_requisicoes', [reqData, ...reqs]);
    return reqData;
  }

  const { data: reqData, error: reqError } = await supabase
    .from('requisicoes')
    .insert([{ tecnico_nome: tecnicoNome, tecnico_id: tecnicoId || null, tipo, observacoes, assinatura_base64: assinaturaBase64, status: 'pendente' }])
    .select()
    .single();
  if (reqError) throw reqError;

  if (itens && itens.length > 0) {
    const itensPayload = itens.map((it) => ({
      requisicao_id: reqData.id,
      codigo_item: String(it.codigo || it.etiqueta || '').trim(),
      descricao_item: it.nome || it.descricao || 'Item sem descrição',
      unidade: it.unidade || 'UN',
      quantidade_retirada: parseNumeric(it.quantidadeRetirada !== undefined ? it.quantidadeRetirada : it.quantidade, 1),
      quantidade_devolvida: parseNumeric(it.quantidadeDevolvida, 0)
    }));
    const { error: itensError } = await supabase.from('itens_requisicao').insert(itensPayload);
    if (itensError) throw itensError;
  }
  return reqData;
}

export async function salvarDivergenciaNoSupabase(divergencia) {
  if (IS_DEMO_MODE) {
    const curr = loadLocal('logicore_demo_divergencias', DEMO_DIVERGENCIAS_DEFAULT);
    const nova = {
      id: `demo-div-${Date.now()}`,
      tipo_item: divergencia.tipoItem || 'material',
      identificador: divergencia.identificador,
      descricao: divergencia.descricao,
      tipo_divergencia: divergencia.tipoDivergencia,
      detalhes: divergencia.detalhes,
      resolvido: divergencia.status === 'resolvido',
      criado_em: new Date().toISOString()
    };
    saveLocal('logicore_demo_divergencias', [nova, ...curr]);
    return nova;
  }

  const { data, error } = await supabase
    .from('historico_divergencias')
    .insert([{
      tipo_item: divergencia.tipoItem || 'material',
      identificador: divergencia.identificador,
      descricao: divergencia.descricao,
      tipo_divergencia: divergencia.tipoDivergencia,
      detalhes: divergencia.detalhes,
      resolvido: divergencia.status === 'resolvido'
    }])
    .select()
    .single();
  if (error) throw error;
  return data;
}
