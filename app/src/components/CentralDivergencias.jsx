import React, { useState, useEffect } from 'react';
import { supabase, salvarDivergenciaNoSupabase } from '../services/supabaseClient';

const TIPOS_DIVERGENCIA = {
  outra_filial: 'Físico em Filial Sul mas consta em Filial Litoral (LT)',
  cliente: 'Em cliente sem baixa no sistema / CIS',
  sobra_bimer: 'Sobra física (presente no galpão com saldo zero no Bimer)',
  extraviado: 'Faltante / Extraviado (consta no sistema mas não está no galpão)',
  sem_etiqueta: 'Sem etiqueta de patrimônio / aguardando tombamento',
  outro: 'Outra divergência cadastral'
};

export const CentralDivergencias = () => {
  const [divergencias, setDivergencias] = useState(() => {
    try {
      const salvas = localStorage.getItem('logicore_divergencias');
      return salvas ? JSON.parse(salvas) : [];
    } catch {
      return [];
    }
  });

  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [novoTipoItem, setNovoTipoItem] = useState('aparelho');
  const [novoIdentificador, setNovoIdentificador] = useState('');
  const [novaDescricao, setNovaDescricao] = useState('');
  const [novoTipoDiv, setNovoTipoDiv] = useState('outra_filial');
  const [novosDetalhes, setNovosDetalhes] = useState('');
  const [mostrarFormulario, setMostrarFormulario] = useState(false);

  // Carregar do Supabase na inicialização
  useEffect(() => {
    supabase
      .from('historico_divergencias')
      .select('*')
      .order('criado_em', { ascending: false })
      .then(({ data, error }) => {
        if (!error && Array.isArray(data) && data.length > 0) {
          const formatadas = data.map(d => ({
            id: d.id,
            tipoItem: d.tipo_item,
            identificador: d.identificador,
            descricao: d.descricao,
            tipoDivergencia: d.tipo_divergencia,
            tipoDivergenciaLabel: TIPOS_DIVERGENCIA[d.tipo_divergencia] || d.tipo_divergencia,
            detalhes: d.detalhes,
            status: d.resolvido ? 'resolvido' : 'pendente',
            dataRegistro: d.criado_em ? d.criado_em.substring(0, 16).replace('T', ' ') : ''
          }));
          setDivergencias(formatadas);
        }
      })
      .catch(e => console.warn('Erro ao carregar divergências do Supabase:', e));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('logicore_divergencias', JSON.stringify(divergencias));
    } catch (e) {
      console.error('Erro ao salvar divergências localmente', e);
    }
  }, [divergencias]);

  const handleSalvarDivergencia = async (e) => {
    e.preventDefault();
    if (!novoIdentificador.trim() && !novaDescricao.trim()) {
      alert('Preencha o identificador (código/etiqueta) ou a descrição.');
      return;
    }

    const agora = new Date();
    const dataFormatada = agora.toISOString().replace('T', ' ').substring(0, 16);

    const novaLocal = {
      id: Date.now().toString(),
      tipoItem: novoTipoItem,
      identificador: novoIdentificador.trim(),
      descricao: novaDescricao.trim(),
      tipoDivergencia: novoTipoDiv,
      tipoDivergenciaLabel: TIPOS_DIVERGENCIA[novoTipoDiv] || novoTipoDiv,
      detalhes: novosDetalhes.trim(),
      status: 'pendente',
      dataRegistro: dataFormatada
    };

    setDivergencias(prev => [novaLocal, ...prev]);

    // Salvar no Supabase
    try {
      const salvo = await salvarDivergenciaNoSupabase({
        tipoItem: novoTipoItem,
        identificador: novoIdentificador.trim(),
        descricao: novaDescricao.trim(),
        tipoDivergencia: novoTipoDiv,
        detalhes: novosDetalhes.trim(),
        status: 'pendente'
      });
      if (salvo && salvo.id) {
        setDivergencias(prev => prev.map(d => d.id === novaLocal.id ? { ...d, id: salvo.id } : d));
      }
    } catch (err) {
      console.warn('Erro ao salvar no Supabase (mantido em local):', err);
    }

    setNovoIdentificador('');
    setNovaDescricao('');
    setNovosDetalhes('');
    setMostrarFormulario(false);
  };

  const alternarStatus = (id) => {
    setDivergencias(prev =>
      prev.map(div => {
        if (div.id === id) {
          const novoStatus = div.status === 'pendente' ? 'resolvido' : 'pendente';
          supabase
            .from('historico_divergencias')
            .update({ 
              resolvido: novoStatus === 'resolvido', 
              resolvido_em: novoStatus === 'resolvido' ? new Date().toISOString() : null 
            })
            .eq('id', id)
            .then(({ error }) => {
              if (error) console.warn('Erro ao atualizar status no Supabase:', error);
            });

          return { ...div, status: novoStatus };
        }
        return div;
      })
    );
  };

  const removerDivergencia = (id) => {
    if (confirm('Tem certeza que deseja remover este apontamento?')) {
      setDivergencias(prev => prev.filter(d => d.id !== id));
      supabase
        .from('historico_divergencias')
        .delete()
        .eq('id', id)
        .then(({ error }) => {
          if (error) console.warn('Erro ao remover divergência do Supabase:', error);
        });
    }
  };

  const exportarCSV = () => {
    const cabecalho = 'ID;Tipo Item;Identificador;Descricao;Tipo Divergencia;Detalhes;Status;Data Registro\n';
    const linhas = divergencias.map(d => 
      `"${d.id}";"${d.tipoItem}";"${d.identificador}";"${d.descricao}";"${d.tipoDivergenciaLabel}";"${d.detalhes}";"${d.status}";"${d.dataRegistro}"`
    ).join('\n');

    const blob = new Blob([`\uFEFF${cabecalho}${linhas}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `divergencias_estoque_filial_sul_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const listaFiltrada = divergencias.filter(d => {
    if (filtroTipo === 'todos') return true;
    if (filtroTipo === 'pendentes') return d.status === 'pendente';
    if (filtroTipo === 'resolvidos') return d.status === 'resolvido';
    return d.tipoDivergencia === filtroTipo;
  });

  const totalPendentes = divergencias.filter(d => d.status === 'pendente').length;
  const totalOutraFilial = divergencias.filter(d => d.tipoDivergencia === 'outra_filial').length;
  const totalCliente = divergencias.filter(d => d.tipoDivergencia === 'cliente').length;

  return (
    <div className="central-divergencias-container">
      {/* Topo informativo com KPIs da filial */}
      <div className="divergencias-kpi-grid">
        <div className="kpi-card total">
          <div className="kpi-icone"><i className="fa-solid fa-triangle-exclamation"></i></div>
          <div className="kpi-dados">
            <h3>{totalPendentes}</h3>
            <span>Pendências em Aberto</span>
          </div>
        </div>
        <div className="kpi-card outra_filial">
          <div className="kpi-icone"><i className="fa-solid fa-map-location-dot"></i></div>
          <div className="kpi-dados">
            <h3>{totalOutraFilial}</h3>
            <span>No Galpão / Sistema Filial Litoral</span>
          </div>
        </div>
        <div className="kpi-card cliente">
          <div className="kpi-icone"><i className="fa-solid fa-building-user"></i></div>
          <div className="kpi-dados">
            <h3>{totalCliente}</h3>
            <span>Em Clientes s/ Baixa</span>
          </div>
        </div>
      </div>

      {/* Barra de Ações e Filtro */}
      <div className="divergencias-toolbar">
        <div className="toolbar-filtros">
          <button 
            type="button" 
            className={`btn-filtro ${filtroTipo === 'todos' ? 'ativo' : ''}`}
            onClick={() => setFiltroTipo('todos')}
          >
            Todos ({divergencias.length})
          </button>
          <button 
            type="button" 
            className={`btn-filtro ${filtroTipo === 'pendentes' ? 'ativo' : ''}`}
            onClick={() => setFiltroTipo('pendentes')}
          >
            Pendentes ({totalPendentes})
          </button>
          <button 
            type="button" 
            className={`btn-filtro ${filtroTipo === 'outra_filial' ? 'ativo' : ''}`}
            onClick={() => setFiltroTipo('outra_filial')}
          >
            Filial Litoral (LT)
          </button>
          <button 
            type="button" 
            className={`btn-filtro ${filtroTipo === 'cliente' ? 'ativo' : ''}`}
            onClick={() => setFiltroTipo('cliente')}
          >
            Clientes
          </button>
        </div>

        <div className="toolbar-acoes-direita">
          <button 
            type="button" 
            className="btn-exportar-csv"
            onClick={exportarCSV}
            title="Exportar planilha para cobrança da matriz"
          >
            <i className="fa-solid fa-file-excel"></i>
            <span>Exportar CSV</span>
          </button>
          <button 
            type="button" 
            className="btn-nova-divergencia"
            onClick={() => setMostrarFormulario(!mostrarFormulario)}
          >
            <i className={`fa-solid ${mostrarFormulario ? 'fa-xmark' : 'fa-plus'}`}></i>
            <span>{mostrarFormulario ? 'Fechar Formulário' : 'Apontar Divergência'}</span>
          </button>
        </div>
      </div>

      {/* Formulário de Registro de Divergência */}
      {mostrarFormulario && (
        <form className="form-divergencia-card" onSubmit={handleSalvarDivergencia}>
          <div className="form-div-header">
            <h4><i className="fa-solid fa-pen-to-square"></i> Registrar Nova Divergência no Estoque</h4>
            <small>Guarde tudo o que estiver errado para auditoria e acerto com o CIS e Bimer</small>
          </div>

          <div className="form-div-grid">
            <div className="campo-grupo">
              <label>Tipo de Item</label>
              <select value={novoTipoItem} onChange={e => setNovoTipoItem(e.target.value)}>
                <option value="aparelho">Aparelho / Equipamento (CIS)</option>
                <option value="material">Material / Insumo (Bimer)</option>
              </select>
            </div>

            <div className="campo-grupo">
              <label>Tipo da Divergência</label>
              <select value={novoTipoDiv} onChange={e => setNovoTipoDiv(e.target.value)}>
                {Object.entries(TIPOS_DIVERGENCIA).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </div>

            <div className="campo-grupo">
              <label>Identificador (QR Code / Etiqueta / Código)</label>
              <input 
                type="text" 
                placeholder="Ex: 034.82.383 ou 018393"
                value={novoIdentificador}
                onChange={e => setNovoIdentificador(e.target.value)}
                required
              />
            </div>

            <div className="campo-grupo">
              <label>Descrição do Item / Modelo</label>
              <input 
                type="text" 
                placeholder="Ex: Televisor 50 LG ou Tubo de Cobre 1/2"
                value={novaDescricao}
                onChange={e => setNovaDescricao(e.target.value)}
              />
            </div>

            <div className="campo-grupo campo-full">
              <label>Observações / Onde está fisicamente e o que ocorreu</label>
              <textarea 
                rows="2"
                placeholder="Ex: Físico localizado no galpão Filial Sul, mas no CIS está no estoque de Filial Litoral. Solicitar transferência."
                value={novosDetalhes}
                onChange={e => setNovosDetalhes(e.target.value)}
              />
            </div>
          </div>

          <div className="form-div-botoes">
            <button type="submit" className="btn-salvar-div">
              <i className="fa-solid fa-check"></i>
              <span>Salvar Apontamento de Divergência</span>
            </button>
          </div>
        </form>
      )}

      {/* Lista de Divergências */}
      <div className="divergencias-lista">
        {listaFiltrada.length === 0 ? (
          <div className="lista-vazia-card">
            <i className="fa-solid fa-circle-check"></i>
            <p>Nenhuma divergência encontrada neste filtro.</p>
          </div>
        ) : (
          listaFiltrada.map(div => (
            <div key={div.id} className={`divergencia-item-card ${div.status === 'resolvido' ? 'resolvido' : 'pendente'}`}>
              <div className="div-item-header">
                <div className="div-item-tags">
                  <span className={`tag-tipo-item ${div.tipoItem}`}>
                    {div.tipoItem === 'aparelho' ? 'CIS - Aparelho' : 'Bimer - Material'}
                  </span>
                  <span className={`tag-categoria-div ${div.tipoDivergencia}`}>
                    {div.tipoDivergenciaLabel}
                  </span>
                  <span className={`tag-status ${div.status}`}>
                    {div.status === 'pendente' ? '⚠️ Pendente' : '✓ Resolvido'}
                  </span>
                </div>
                <span className="div-item-data">{div.dataRegistro}</span>
              </div>

              <div className="div-item-corpo">
                <div className="div-item-identificadores">
                  <strong>{div.identificador}</strong>
                  {div.descricao && <span>&bull; {div.descricao}</span>}
                </div>
                {div.detalhes && (
                  <p className="div-item-detalhes">{div.detalhes}</p>
                )}
              </div>

              <div className="div-item-acoes">
                <button 
                  type="button" 
                  className={`btn-acao-status ${div.status === 'pendente' ? 'resolver' : 'reabrir'}`}
                  onClick={() => alternarStatus(div.id)}
                >
                  <i className={`fa-solid ${div.status === 'pendente' ? 'fa-check' : 'fa-rotate-left'}`}></i>
                  <span>{div.status === 'pendente' ? 'Marcar como Resolvido' : 'Reabrir Pendência'}</span>
                </button>
                <button 
                  type="button" 
                  className="btn-acao-excluir"
                  onClick={() => removerDivergencia(div.id)}
                  title="Excluir apontamento"
                >
                  <i className="fa-solid fa-trash-can"></i>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
