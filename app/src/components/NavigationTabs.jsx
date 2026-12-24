import React from 'react';
import { useInventory } from '../context/InventoryContext';

export const NavigationTabs = ({ activeTab, onTabChange, itensFilaAtendimento = 0 }) => {
  const { 
    mode, 
    materiaisCatalog = [], 
    systemStock = {}, 
    itemsAparelhos = [],
    allAparelhos = [],
    getItemCountedStats,
    operador
  } = useInventory();

  const apCounted = itemsAparelhos.length ? itemsAparelhos : allAparelhos;

  // Calcular total de pendências reais (não contadas com saldo > 0 no ERP)
  let pendingCount = 0;
  if (mode === 'materiais') {
    pendingCount = (materiaisCatalog || []).filter(mat => {
      const stats = getItemCountedStats(mat?.codigo, mat?.nome);
      const saldo = mat?.saldo_bimer !== undefined ? mat.saldo_bimer : mat?.quantidade;
      return !stats.isCounted && (Number(saldo) || 0) > 0;
    }).length;
  } else {
    const countedPatrimonios = new Set(
      (apCounted || []).map(it => (it?.etiqueta || it?.patrimonio || '').toUpperCase().trim()).filter(Boolean)
    );
    const countedSeries = new Set(
      (apCounted || []).map(it => (it?.serie || it?.numero_serie || '').toUpperCase().trim()).filter(Boolean)
    );
    if (systemStock && systemStock.byPatrimonio) {
      const regionaisAtivas = operador?.estoques_ativos || ['Sul - Aparelhos'];
      pendingCount = Object.values(systemStock.byPatrimonio).filter(sys => {
        const pertenceARegional = !sys.estoque || regionaisAtivas.some(r => String(sys.estoque).toUpperCase().includes(String(r).toUpperCase()));
        const isCounted = countedPatrimonios.has((sys?.etiqueta || '').toUpperCase().trim()) ||
                          (sys?.serie && countedSeries.has(String(sys.serie).toUpperCase().trim()));
        return pertenceARegional && !isCounted;
      }).length;
    }
  }

  // Obter contagem de divergências salvas
  let divergenciasCount = 0;
  try {
    const divs = JSON.parse(localStorage.getItem('logicore_divergencias') || '[]');
    divergenciasCount = divs.filter(d => d.status === 'pendente').length;
  } catch {
    divergenciasCount = 0;
  }

  return (
    <div className="nav-tabs-container">
      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'requisicao' ? 'active' : ''}`}
        onClick={() => onTabChange('requisicao')}
        title="Retirada e devolução de ferramentas e insumos fracionados"
      >
        <i className="fa-solid fa-clipboard-user"></i>
        <span>Requisição Técnico</span>
      </button>

      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'atendimento' ? 'active' : ''}`}
        onClick={() => onTabChange('atendimento')}
        title="Mesa de atendimento no PC para copiar códigos e linhas para o Bimer e CIS"
      >
        <i className="fa-solid fa-desktop"></i>
        <span>Mesa Atendimento</span>
        {itensFilaAtendimento > 0 && (
          <span className="nav-tab-badge fila">
            {itensFilaAtendimento}
          </span>
        )}
      </button>

      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'contagem' ? 'active' : ''}`}
        onClick={() => onTabChange('contagem')}
        title="Registro de aparelhos do CIS e materiais do Bimer"
      >
        <i className="fa-solid fa-barcode"></i>
        <span>Inventário / Cadastro</span>
      </button>

      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'divergencias' ? 'active' : ''}`}
        onClick={() => onTabChange('divergencias')}
        title="Auditoria de divergências da filial Filial Sul vs Filial Litoral e clientes"
      >
        <i className="fa-solid fa-triangle-exclamation"></i>
        <span>Divergências</span>
        {divergenciasCount > 0 && (
          <span className="nav-tab-badge divergencia">
            {divergenciasCount}
          </span>
        )}
      </button>

      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'upload' ? 'active' : ''}`}
        onClick={() => onTabChange('upload')}
        title="Atualização diária de saldos arrastando os arquivos Excel do Bimer e CIS"
      >
        <i className="fa-solid fa-cloud-arrow-up"></i>
        <span>Carga Planilhas</span>
      </button>

      <button
        type="button"
        className={`nav-tab-btn ${activeTab === 'pendentes' ? 'active' : ''}`}
        onClick={() => onTabChange('pendentes')}
        title="O que falta contar do catálogo com saldo registrado"
      >
        <i className="fa-solid fa-clock-rotate-left"></i>
        <span>Pendentes</span>
        {pendingCount > 0 && (
          <span className="nav-tab-badge">
            {pendingCount}
          </span>
        )}
      </button>
    </div>
  );
};
