import React, { useState, useEffect, useRef } from 'react';
import { useInventory } from '../context/InventoryContext';
import { IS_DEMO_MODE } from '../services/supabaseClient';
import '../styles/HermesCopilot.css';

const API_BASE_URL = (import.meta.env.VITE_HERMES_API_URL || '').trim();

function normalize(str = '') {
  return String(str).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Motor determinístico de demonstração (espelha o comportamento real das skills Python do Hermes)
function responderModoDemo(pergunta, materiais = [], systemStock = {}) {
  const q = normalize(pergunta);

  // 1. Consulta de divergências / auditoria forense
  if (q.includes('diverg') || q.includes('auditoria') || q.includes('quarentena') || q.includes('rua 98')) {
    const aps = Object.values(systemStock?.byPatrimonio || {});
    const vermelhos = aps.filter((a) => a.cor_galpao === 'VERMELHO');
    const amarelos = aps.filter((a) => a.cor_galpao === 'AMARELO');
    const verdes = aps.filter((a) => a.cor_galpao === 'VERDE');
    return [
      '📊 **Resumo Forense do Galpão (Base Sintética Demo):**',
      '',
      '| Classificação | Quantidade | Ação Recomendada |',
      '|---|---|---|',
      `| 🟢 Verde (Conferido) | ${verdes.length} ativos | Liberado para expedição / endereçamento |`,
      `| 🔴 Vermelho (Outra Filial) | ${vermelhos.length} ativos | Transferência fiscal Filial Litoral → Sul |`,
      `| 🟡 Amarelo (Sem Baixa Cliente) | ${amarelos.length} ativos | Registrar retorno de contrato no portal |`,
      '',
      'Abra a aba **Divergências** para filtrar, marcar como resolvido ou exportar o CSV para a matriz.'
    ].join('\n');
  }

  // 2. Itens zerados / lista de compras do mês
  if (q.includes('zerado') || q.includes('compra') || q.includes('faltando') || q.includes('ruptura')) {
    const zerados = materiais.filter((m) => Number(m.saldo_bimer || 0) <= 0).slice(0, 8);
    const linhas = zerados.map(
      (m) => `| \`${m.codigo}\` | ${m.nome} | ${m.unidade} | 0 | ${m.saldo_matriz ?? 10} |`
    );
    return [
      `🛒 **Lista Consolidada de Reposição (itens zerados na filial — top ${zerados.length}):**`,
      '',
      '| Código ERP | Descrição Oficial | Unid | Filial | Matriz |',
      '|---|---|---|---|---|',
      ...linhas,
      '',
      '💡 *Na operação real, a skill determinística em Python varre todas as solicitações recebidas no WhatsApp e consolida o pedido de compras mensal automaticamente.*'
    ].join('\n');
  }

  // 3. Consulta de aparelhos / máquinas (BTU, TV, Frigobar, Split, Condensadora)
  if (q.includes('condensadora') || q.includes('evaporadora') || q.includes('split') || q.includes('btu') || q.includes('televisor') || q.includes('frigobar') || q.includes('tv')) {
    const aps = Object.values(systemStock?.byPatrimonio || {});
    const tokens = q.split(/\s+/).filter((t) => t.length >= 2 && !['quais', 'temos', 'tem', 'qual', 'para', 'com', 'preciso', 'quero', 'saldo'].includes(t));
    const matches = aps.filter((a) => {
      const hay = normalize(`${a.etiqueta} ${a.material_modelo} ${a.categoria} ${a.tipo} ${a.estoque}`);
      return tokens.some((tk) => hay.includes(tk));
    }).slice(0, 6);

    if (matches.length > 0) {
      const rows = matches.map((a) => `| \`${a.etiqueta}\` | ${a.categoria || a.material_modelo} | ${a.estoque || 'Sul - Aparelhos'} | ${a.cor_galpao || 'VERDE'} |`);
      return [
        `📦 **Ativos encontrados na base (${matches.length} exibidos):**`,
        '',
        '| Patrimônio | Equipamento | Estoque | Status |',
        '|---|---|---|---|',
        ...rows
      ].join('\n');
    }
  }

  // 4. Tradução de pedido informal de campo ("balde pequeno", "cobre 3/8", "gas", "luva", etc.)
  const stopwords = new Set(['fala', 'preciso', 'de', 'um', 'uma', 'uns', 'dois', 'duas', 'do', 'da', 'no', 'na', 'para', 'pra', 'com', 'tem', 'saldo', 'estoque', 'quero', 'rolo', 'rolos', 'irmao', 'pequeno', 'grande', 'por', 'favor', 'me', 've', 'ver', 'e', 'o', 'a', 'os', 'as', 'em']);
  const rawTerms = q.replace(/[?!.,"]/g, ' ').split(/\s+/).filter((w) => w.length >= 2 && !stopwords.has(w));

  // Dicionário de apelidos comuns de chão de campo -> termos oficiais do ERP
  const synonymMap = {
    balde: ['balde', '12l'],
    cobre: ['cobre', 'tubo'],
    gas: ['gas', 'refrigerante', 'r-410a', 'r-32'],
    fita: ['fita', 'pvc', 'isolante'],
    suporte: ['suporte', 'mao francesa'],
    cabo: ['cabo', 'pp'],
    bomba: ['bomba', 'vacuo', 'dreno'],
    luva: ['luva', 'epi'],
    oculos: ['oculos', 'epi'],
    alicate: ['alicate', 'amperimetro'],
  };

  const expanded = new Set(rawTerms);
  rawTerms.forEach((t) => {
    if (synonymMap[t]) synonymMap[t].forEach((s) => expanded.add(s));
  });

  const scored = materiais
    .map((m) => {
      const hay = normalize(`${m.codigo} ${m.nome} ${m.grupo} ${m.familia}`);
      let score = 0;
      for (const term of expanded) {
        if (hay.includes(term)) score += term.length >= 3 ? 3 : 2;
      }
      // Boost exato para balde pequeno + cobre 3/8
      if (q.includes('balde') && hay.includes('balde')) score += 10;
      if (q.includes('3/8') && hay.includes('3/8') && hay.includes('cobre')) score += 12;
      return { item: m, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  if (scored.length > 0) {
    const rows = scored.map(({ item: m }) => {
      const statusFilial = Number(m.saldo_bimer) > 0 ? `**${m.saldo_bimer} ${m.unidade}**` : `0 (Matriz: ${m.saldo_matriz ?? 8} ${m.unidade})`;
      return `| \`${m.codigo}\` | ${m.nome} | ${statusFilial} |`;
    });
    return [
      '✅ **Tradução Informal → Código Oficial ERP Bimer (Demo Sintética):**',
      '',
      '| Código | Descrição Oficial ERP | Saldo Filial / Matriz |',
      '|---|---|---|',
      ...rows,
      '',
      '⚡ *Consulta executada via regra determinística local (< 5ms) — zero desperdício de tokens de IA.*'
    ].join('\n');
  }

  return [
    `🤖 **Hermes (Modo Demo Interativa)** — Base ativa: **${materiais.length} materiais** e **${Object.keys(systemStock?.byPatrimonio || {}).length} ativos sintéticos**.`,
    '',
    'Tente perguntar como um técnico no WhatsApp:',
    '- `"Preciso de um balde pequeno e 2 rolos de cobre 3/8"`',
    '- `"Tem condensadora 18000 BTUs no galpão?"`',
    '- `"Quais itens estão zerados para compra?"`',
    '- `"Resumo das divergências do galpão"`'
  ].join('\n');
}

export const HermesCopilot = () => {
  const { materiaisCatalog = [], systemStock = {} } = useInventory();
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState(IS_DEMO_MODE || !API_BASE_URL ? 'demo' : 'checking');
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: '👋 Olá! Sou o **Hermes**, assistente de almoxarifado.\nNesta **demo interativa**, você pode consultar o catálogo sintético (297 materiais + 90 ativos) usando linguagem natural de campo — ex.: **"preciso de um balde pequeno e cobre 3/8"**.'
    }
  ]);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (IS_DEMO_MODE || !API_BASE_URL) {
      setStatus('demo');
      return;
    }
    const checkStatus = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/hermes/status`, { signal: AbortSignal.timeout(2500) });
        setStatus(res.ok ? 'online' : 'demo');
      } catch {
        setStatus('demo');
      }
    };
    checkStatus();
  }, []);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }
  }, [messages, isOpen]);

  const handleSendMessage = async (textToSend) => {
    const text = (textToSend || input).trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setInput('');
    setLoading(true);

    try {
      if (status === 'online' && API_BASE_URL) {
        const res = await fetch(`${API_BASE_URL}/api/hermes/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mensagem: text })
        });
        if (res.ok) {
          const data = await res.json();
          setMessages((prev) => [...prev, { role: 'assistant', content: data.resposta || 'Ação concluída.' }]);
          return;
        }
      }

      // Fallback transparente / Modo Demo Interativa
      await new Promise((r) => setTimeout(r, 260));
      const resposta = responderModoDemo(text, materiaisCatalog, systemStock);
      setMessages((prev) => [...prev, { role: 'assistant', content: resposta }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const limparConversa = () => {
    setMessages([
      { role: 'assistant', content: '🧹 Conversa reiniciada. Teste perguntar sobre qualquer material, BTU ou divergência!' }
    ]);
  };

  const renderFormattedText = (text) => {
    const lines = text.split('\n');
    const elements = [];
    let tableRows = [];
    let isInsideTable = false;

    const flushTable = (keyPrefix) => {
      if (tableRows.length > 0) {
        elements.push(
          <div key={`${keyPrefix}-table`} style={{ overflowX: 'auto', margin: '8px 0' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <tbody>
                {tableRows.map((row, rIdx) => {
                  const cells = row.split('|').map((c) => c.trim()).filter((c, i, a) => !(i === 0 && c === '') && !(i === a.length - 1 && c === ''));
                  if (cells.every((c) => /^[-:]+$/.test(c))) return null;
                  const isHeader = rIdx === 0;
                  return (
                    <tr key={rIdx} style={{ background: isHeader ? 'rgba(255,255,255,0.06)' : (rIdx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)') }}>
                      {cells.map((cell, cIdx) => (
                        isHeader ? (
                          <th key={cIdx} style={{ padding: '4px 8px', borderBottom: '1px solid rgba(255,255,255,0.15)', textAlign: 'left', color: '#38bdf8' }}>
                            {cell}
                          </th>
                        ) : (
                          <td
                            key={cIdx}
                            style={{ padding: '4px 8px', borderBottom: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1' }}
                            dangerouslySetInnerHTML={{
                              __html: cell.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/`(.*?)`/g, '<code>$1</code>')
                            }}
                          />
                        )
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
        tableRows = [];
        isInsideTable = false;
      }
    };

    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        isInsideTable = true;
        tableRows.push(trimmed);
        return;
      } else if (isInsideTable) {
        flushTable(idx);
      }

      let formatted = line
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code>$1</code>');

      if (trimmed.startsWith('- ')) {
        elements.push(<div key={idx} style={{ marginLeft: '12px', marginBottom: '4px' }} dangerouslySetInnerHTML={{ __html: '• ' + formatted.replace(/^-\s*/, '') }} />);
      } else if (trimmed === '') {
        elements.push(<div key={idx} style={{ height: '6px' }} />);
      } else {
        elements.push(<p key={idx} style={{ margin: '4px 0' }} dangerouslySetInnerHTML={{ __html: formatted }} />);
      }
    });

    if (isInsideTable) flushTable('end');
    return elements;
  };

  return (
    <>
      <button
        className={`hermes-float-btn ${isOpen ? 'active' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        title="Hermes Copilot — Assistente de Almoxarifado"
        aria-label="Abrir Hermes Copilot"
      >
        <i className={`fa-solid ${isOpen ? 'fa-xmark' : 'fa-brain'}`}></i>
        <span className="hermes-status-dot online" title={status === 'online' ? 'API Online' : 'Demo Interativa Ativa'} />
      </button>

      {isOpen && (
        <div className="hermes-panel">
          <div className="hermes-header">
            <div className="hermes-header-left">
              <div className="hermes-avatar">
                <i className="fa-solid fa-robot"></i>
              </div>
              <div>
                <h3 className="hermes-title">
                  Hermes Copilot
                  <span style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', marginLeft: '6px' }}>
                    {status === 'online' ? 'API Online' : 'Demo Interativa'}
                  </span>
                </h3>
                <p className="hermes-subtitle">
                  <i className="fa-solid fa-boxes-stacked" style={{ color: '#10b981' }}></i> ERP Bimer &bull;
                  <i className="fa-solid fa-barcode" style={{ color: '#38bdf8' }}></i> Ativos &bull;
                  <i className="fa-solid fa-bolt" style={{ color: '#f59e0b' }}></i> Busca &lt;5ms
                </p>
              </div>
            </div>

            <div className="hermes-header-actions">
              <button className="hermes-icon-btn" onClick={limparConversa} title="Limpar conversa">
                <i className="fa-solid fa-trash-can"></i>
              </button>
              <button className="hermes-icon-btn" onClick={() => setIsOpen(false)} title="Minimizar">
                <i className="fa-solid fa-chevron-down"></i>
              </button>
            </div>
          </div>

          <div className="hermes-chips-bar">
            <button className="hermes-chip" onClick={() => handleSendMessage('Preciso de um balde pequeno e 2 rolos de cobre 3/8')}>
              🪣 Balde + Cobre 3/8
            </button>
            <button className="hermes-chip" onClick={() => handleSendMessage('Tem condensadora 18000 BTUs no galpão?')}>
              ❄️ Split 18k BTU
            </button>
            <button className="hermes-chip" onClick={() => handleSendMessage('Quais itens estão zerados para compra?')}>
              🛒 Compras / Zerados
            </button>
            <button className="hermes-chip" onClick={() => handleSendMessage('Resumo das divergências do galpão')}>
              ⚠️ Divergências
            </button>
          </div>

          <div className="hermes-messages">
            {messages.map((m, idx) => (
              <div key={idx} className={`hermes-msg ${m.role}`}>
                <div className="hermes-msg-bubble">{renderFormattedText(m.content)}</div>
              </div>
            ))}
            {loading && (
              <div className="hermes-msg assistant">
                <div className="hermes-msg-bubble">Consultando catálogo...</div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="hermes-input-area">
            <textarea
              ref={inputRef}
              className="hermes-input"
              placeholder='Ex: "preciso de um balde pequeno e cobre 3/8"...'
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
            />
            <button className="hermes-send-btn" onClick={() => handleSendMessage()} disabled={loading || !input.trim()}>
              <i className="fa-solid fa-paper-plane"></i>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
