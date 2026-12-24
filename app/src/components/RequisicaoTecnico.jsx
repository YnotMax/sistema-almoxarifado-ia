import React, { useState, useRef, useEffect } from 'react';
import { useInventory } from '../context/InventoryContext';
import { MaterialSearchAutocomplete } from './MaterialSearchAutocomplete';
import { salvarRequisicaoNoSupabase, criarTecnico } from '../services/supabaseClient';
import { activityLogService } from '../services/activityLogService';

export const RequisicaoTecnico = ({ scannedData, onResetScanned, onEnviarAtendimento }) => {
  const { 
    materiaisCatalog = [], 
    tecnicos = [], 
    recarregarTecnicos, 
    showFeedbackMessage, 
    triggerFlash, 
    playDoubleBeep 
  } = useInventory();

  // Técnicos ativos vindos dinamicamente do Supabase (zero hardcoded)
  const tecnicosAtivos = (tecnicos || []).filter(t => t.ativo !== false);
  const primeiroTecnico = tecnicosAtivos.length > 0 ? tecnicosAtivos[0].nome : '';

  const [tecnico, setTecnico] = useState(primeiroTecnico);
  const [novoTecnico, setNovoTecnico] = useState('');
  const [customTecnico, setCustomTecnico] = useState(false);

  useEffect(() => {
    if (!tecnico && tecnicosAtivos.length > 0) {
      setTecnico(tecnicosAtivos[0].nome);
    }
  }, [tecnicosAtivos, tecnico]);

  // Item selecionado para adicionar (com suporte a fracionados como cano de cobre)
  const [codigo, setCodigo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [unidade, setUnidade] = useState('UN');
  const [quantidadeRetirada, setQuantidadeRetirada] = useState(1);
  const [quantidadeDevolvida, setQuantidadeDevolvida] = useState(0);

  // Carrinho de itens requisitados
  const [carrinho, setCarrinho] = useState([]);
  const [modalFinalizar, setModalFinalizar] = useState(false);
  const [copiadoBimer, setCopiadoBimer] = useState(false);

  // Canvas de assinatura
  const canvasRef = useRef(null);
  const [desenhando, setDesenhando] = useState(false);
  const [temAssinatura, setTemAssinatura] = useState(false);

  // Quando o leitor óptico bipa um código
  useEffect(() => {
    if (scannedData) {
      const code = scannedData.codigo || scannedData.ean || scannedData.raw || '';
      if (code) {
        // Busca no catálogo de 11.921 itens
        const itemEncontrado = materiaisCatalog.find(
          m => String(m.codigo).trim() === String(code).trim() || (m.ean && String(m.ean).trim() === String(code).trim())
        );

        if (itemEncontrado) {
          setCodigo(itemEncontrado.codigo || code);
          setDescricao(itemEncontrado.nome || '');
          setUnidade(itemEncontrado.unidade || 'UN');
          setQuantidadeRetirada(1);
          setQuantidadeDevolvida(0);
          triggerFlash('info');
          if (playDoubleBeep) playDoubleBeep();
        } else {
          setCodigo(code);
          setDescricao('Item não localizado no catálogo (novo)');
          setUnidade('UN');
          setQuantidadeRetirada(1);
          setQuantidadeDevolvida(0);
          triggerFlash('warning');
        }

        if (onResetScanned) onResetScanned();
      }
    }
  }, [scannedData, materiaisCatalog]);

  const handleSelectAutocomplete = (item) => {
    if (item) {
      setCodigo(item.codigo || '');
      setDescricao(item.nome || item.descricao || '');
      setUnidade(item.unidade || 'UN');
      setQuantidadeRetirada(1);
      setQuantidadeDevolvida(0);
    }
  };

  const handleAdicionarAoCarrinho = (e) => {
    e.preventDefault();
    if (!codigo) {
      alert('Por favor, bipe ou selecione um item primeiro.');
      return;
    }

    const ret = Math.max(0, Number(quantidadeRetirada) || 0);
    const dev = Math.max(0, Number(quantidadeDevolvida) || 0);

    if (ret <= 0) {
      alert('A quantidade retirada deve ser maior que zero.');
      return;
    }

    if (dev > ret) {
      alert(`A devolução (${dev}) não pode ser maior que a retirada (${ret}).`);
      return;
    }

    const consumoLiquido = Number((ret - dev).toFixed(2));

    setCarrinho(prev => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        codigo,
        descricao,
        unidade,
        quantidadeRetirada: ret,
        quantidadeDevolvida: dev,
        consumoLiquido: consumoLiquido, // Campo calculado definitivo para o Bimer
        tipo: 'material'
      }
    ]);

    // Limpar campos de inserção
    setCodigo('');
    setDescricao('');
    setQuantidadeRetirada(1);
    setQuantidadeDevolvida(0);
    triggerFlash('success');
  };

  const handleRemoverItem = (index) => {
    setCarrinho(carrinho.filter((_, idx) => idx !== index));
  };

  const handleCopiarBimer = () => {
    if (carrinho.length === 0) return;

    // Formato padrão tabular para colar no ERP Bimer: Código [TAB] Consumo Líquido [TAB] Unidade
    const textoFormatado = carrinho
      .map(it => `${it.codigo}\t${it.consumoLiquido !== undefined ? it.consumoLiquido : it.quantidadeRetirada}\t${it.unidade}`)
      .join('\n');

    navigator.clipboard.writeText(textoFormatado);
    setCopiadoBimer(true);
    setTimeout(() => setCopiadoBimer(false), 2000);
  };

  // Funções do Canvas de Assinatura
  const iniciarDesenho = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches[0].clientX) - rect.left;
    const y = (e.clientY || e.touches[0].clientY) - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    setDesenhando(true);
  };

  const desenhar = (e) => {
    if (!desenhando) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || e.touches[0].clientX) - rect.left;
    const y = (e.clientY || e.touches[0].clientY) - rect.top;

    ctx.lineTo(x, y);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    setTemAssinatura(true);
  };

  const pararDesenho = () => {
    setDesenhando(false);
  };

  const limparAssinatura = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setTemAssinatura(false);
  };

  const handleSalvarRequisicao = async () => {
    const nomeFinal = customTecnico ? novoTecnico.trim() : tecnico;
    if (!nomeFinal) {
      alert('Selecione ou informe o nome do técnico.');
      return;
    }

    // Se for técnico novo digitado, cadastrar no Supabase para os próximos usos
    let tecnicoId = null;
    if (customTecnico && novoTecnico.trim()) {
      try {
        const novo = await criarTecnico({ nome: novoTecnico.trim(), filial: 'Filial Sul' });
        if (novo && novo.id) tecnicoId = novo.id;
        if (recarregarTecnicos) recarregarTecnicos();
      } catch (e) {
        console.warn('Erro ao cadastrar novo técnico no banco:', e);
      }
    } else {
      const tecnicoObj = tecnicosAtivos.find(t => t.nome === nomeFinal);
      if (tecnicoObj) tecnicoId = tecnicoObj.id;
    }

    // Obter assinatura digital do canvas
    const assinaturaBase64 = (canvasRef.current && temAssinatura) ? canvasRef.current.toDataURL('image/png') : null;

    // Salvar no Supabase (Cabeçalho + Itens + Assinatura)
    try {
      await salvarRequisicaoNoSupabase({
        tecnicoNome: nomeFinal,
        tecnicoId,
        tipo: 'materiais',
        observacoes: temAssinatura ? 'Requisição assinada digitalmente' : 'Requisição sem assinatura digital',
        assinaturaBase64,
        itens: carrinho.map(it => ({
          codigo: it.codigo,
          nome: it.descricao,
          quantidadeRetirada: it.quantidadeRetirada,
          quantidadeDevolvida: it.quantidadeDevolvida,
          consumoLiquido: it.consumoLiquido,
          unidade: it.unidade
        }))
      });
      if (showFeedbackMessage) {
        showFeedbackMessage(`Requisição de ${nomeFinal} salva no Supabase!`, 'success');
      }

      activityLogService.registrar({
        tipo: 'requisicao_tecnico',
        titulo: `Saída Balcão: Técnico ${nomeFinal}`,
        detalhes: `${carrinho.length} item(ns) retirados com assinatura digital`
      });
    } catch (err) {
      console.error('Erro ao gravar requisição no Supabase:', err);
    }

    // Se o callback estiver presente, transfere diretamente para a mesa de atendimento com dados completos
    if (onEnviarAtendimento && carrinho.length > 0) {
      onEnviarAtendimento({
        tecnico: nomeFinal,
        itens: carrinho.map(it => ({
          codigo: it.codigo,
          nome: it.descricao,
          quantidadeRetirada: it.quantidadeRetirada,
          quantidadeDevolvida: it.quantidadeDevolvida,
          consumoLiquido: it.consumoLiquido,
          unidade: it.unidade,
          tipo: 'material'
        }))
      });
    } else {
      alert(`Requisição para ${nomeFinal} com ${carrinho.length} itens registrada com sucesso!`);
    }

    setCarrinho([]);
    setModalFinalizar(false);
    limparAssinatura();
  };

  const nomeTecnicoFinal = customTecnico ? novoTecnico : tecnico;

  return (
    <div className="requisicao-container" style={{ padding: '12px' }}>
      {/* 1. SELETOR DE TÉCNICO */}
      <div className="card" style={{ background: '#1E293B', borderRadius: '12px', padding: '14px', marginBottom: '16px', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#94A3B8', textTransform: 'uppercase' }}>
            <i className="fa-solid fa-user-gear" style={{ marginRight: '6px' }}></i> Técnico Solicitante
          </span>
          <button
            type="button"
            onClick={() => setCustomTecnico(!customTecnico)}
            style={{ background: 'none', border: 'none', color: '#38BDF8', fontSize: '12px', cursor: 'pointer' }}
          >
            {customTecnico ? 'Escolher da lista' : '+ Outro técnico'}
          </button>
        </div>

        {customTecnico ? (
          <input
            type="text"
            placeholder="Nome do técnico..."
            value={novoTecnico}
            onChange={(e) => setNovoTecnico(e.target.value)}
            style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #334155', background: '#0F172A', color: '#fff', fontSize: '15px' }}
          />
        ) : (
          <select
            value={tecnico}
            onChange={(e) => setTecnico(e.target.value)}
            style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #334155', background: '#0F172A', color: '#fff', fontSize: '15px' }}
          >
            {tecnicosAtivos.length === 0 && (
              <option value="">Carregando técnicos...</option>
            )}
            {tecnicosAtivos.map(t => (
              <option key={t.id || t.nome} value={t.nome}>
                {t.nome} {t.filial ? `(${t.filial})` : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* 2. FORMULÁRIO DE INSERÇÃO RÁPIDA (BIPADO OU DIGITADO) */}
      <div className="card" style={{ background: '#1E293B', borderRadius: '12px', padding: '14px', marginBottom: '16px', color: '#fff' }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#38BDF8', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-qrcode"></i> Item Requisitado
        </h3>

        {/* Busca Autocomplete alternativa */}
        <div style={{ marginBottom: '12px' }}>
          <MaterialSearchAutocomplete onSelectMaterial={handleSelectAutocomplete} />
        </div>

        {codigo ? (
          <div style={{ background: '#0F172A', padding: '12px', borderRadius: '8px', border: '1px solid #38BDF8', marginBottom: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', background: '#0284C7', padding: '2px 8px', borderRadius: '4px', fontWeight: 'bold' }}>
                CÓD: {codigo}
              </span>
              <span style={{ fontSize: '12px', color: '#94A3B8' }}>{unidade}</span>
            </div>
            <div style={{ marginTop: '6px', fontSize: '14px', fontWeight: '600' }}>
              {descricao}
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '16px', border: '1px dashed #475569', borderRadius: '8px', color: '#94A3B8', fontSize: '13px', marginBottom: '12px' }}>
            Aponte a câmera para o QR Code do item ou pesquise pelo nome acima
          </div>
        )}

        {/* Quantidade Retirada, Devolução e Consumo Líquido */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
          <div>
            <label style={{ fontSize: '12px', color: '#94A3B8', display: 'block', marginBottom: '4px' }}>
              <i className="fa-solid fa-arrow-up-from-bracket"></i> Qtd Retirada:
            </label>
            <input
              type="number"
              step="any"
              min="0.1"
              value={quantidadeRetirada}
              onChange={(e) => setQuantidadeRetirada(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #334155', background: '#0F172A', color: '#fff', fontSize: '15px', fontWeight: 'bold' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '12px', color: '#94A3B8', display: 'block', marginBottom: '4px' }}>
              <i className="fa-solid fa-arrow-down-to-bracket"></i> Devolução / Sobra:
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={quantidadeDevolvida}
              onChange={(e) => setQuantidadeDevolvida(e.target.value)}
              placeholder="0"
              style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #334155', background: '#0F172A', color: '#fff', fontSize: '15px', fontWeight: 'bold' }}
            />
          </div>
        </div>

        {/* Badge de Consumo Líquido em Tempo Real */}
        {Number(quantidadeRetirada) > 0 && (
          <div style={{
            background: '#0F172A',
            border: '1px solid #10B981',
            borderRadius: '6px',
            padding: '6px 10px',
            marginBottom: '12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '12px'
          }}>
            <span style={{ color: '#94A3B8' }}>Consumo Líquido p/ Baixa Bimer:</span>
            <strong style={{ color: '#10B981', fontSize: '14px' }}>
              {Math.max(0, Number((Number(quantidadeRetirada) - (Number(quantidadeDevolvida) || 0)).toFixed(2)))} {unidade}
            </strong>
          </div>
        )}

        <button
          type="button"
          onClick={handleAdicionarAoCarrinho}
          disabled={!codigo}
          style={{
            width: '100%',
            padding: '12px',
            borderRadius: '8px',
            border: 'none',
            background: codigo ? '#0284C7' : '#475569',
            color: '#fff',
            fontWeight: 'bold',
            fontSize: '15px',
            cursor: codigo ? 'pointer' : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px'
          }}
        >
          <i className="fa-solid fa-cart-plus"></i> Adicionar à Lista
        </button>
      </div>

      {/* 3. LISTA / CARRINHO DE ITENS REQUISITADOS */}
      <div className="card" style={{ background: '#1E293B', borderRadius: '12px', padding: '14px', marginBottom: '20px', color: '#fff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '14px', color: '#F1F5F9' }}>
            <i className="fa-solid fa-list-check" style={{ marginRight: '6px' }}></i> Lista do Técnico ({carrinho.length})
          </h3>
          {carrinho.length > 0 && (
            <button
              type="button"
              onClick={() => setCarrinho([])}
              style={{ background: 'none', border: 'none', color: '#EF4444', fontSize: '12px', cursor: 'pointer' }}
            >
              Limpar lista
            </button>
          )}
        </div>

        {carrinho.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 10px', color: '#64748B', fontSize: '13px' }}>
            Nenhum item adicionado ainda. Bipe os produtos para montar a requisição.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {carrinho.map((item, idx) => (
              <div
                key={item.id || idx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: '#0F172A',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #334155'
                }}
              >
                <div style={{ flex: 1, marginRight: '10px' }}>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', background: '#334155', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                      {item.codigo}
                    </span>
                    <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#38BDF8' }}>
                      {item.consumoLiquido} {item.unidade} (Consumo)
                    </span>
                    {item.quantidadeDevolvida > 0 && (
                      <span style={{ fontSize: '11px', color: '#10B981', background: 'rgba(16, 185, 129, 0.15)', padding: '1px 5px', borderRadius: '3px' }}>
                        Ret: {item.quantidadeRetirada} | Dev: {item.quantidadeDevolvida}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: '#CBD5E1', marginTop: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
                    {item.descricao}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoverItem(idx)}
                  style={{ background: 'none', border: 'none', color: '#EF4444', fontSize: '14px', cursor: 'pointer', padding: '6px' }}
                >
                  <i className="fa-solid fa-trash-can"></i>
                </button>
              </div>
            ))}

            {/* BOTÃO FINALIZAR REQUISIÇÃO */}
            <button
              type="button"
              onClick={() => setModalFinalizar(true)}
              style={{
                marginTop: '12px',
                width: '100%',
                padding: '14px',
                borderRadius: '8px',
                border: 'none',
                background: '#10B981',
                color: '#fff',
                fontWeight: 'bold',
                fontSize: '16px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
              }}
            >
              <i className="fa-solid fa-file-signature"></i> Finalizar Requisição
            </button>
          </div>
        )}
      </div>

      {/* 4. MODAL DE FINALIZAÇÃO E ASSINATURA */}
      {modalFinalizar && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '14px'
        }}>
          <div style={{
            background: '#1E293B',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            padding: '20px',
            color: '#fff',
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', color: '#10B981' }}>
                <i className="fa-solid fa-circle-check"></i> Resumo da Requisição
              </h3>
              <button
                type="button"
                onClick={() => setModalFinalizar(false)}
                style={{ background: 'none', border: 'none', color: '#94A3B8', fontSize: '18px', cursor: 'pointer' }}
              >
                &times;
              </button>
            </div>

            <p style={{ fontSize: '13px', color: '#CBD5E1', margin: '0 0 12px 0' }}>
              <strong>Técnico:</strong> {nomeTecnicoFinal}<br />
              <strong>Total de Itens:</strong> {carrinho.length}
            </p>

            {/* Ação Bimer: Copiar lista */}
            <div style={{ background: '#0F172A', padding: '10px', borderRadius: '8px', marginBottom: '16px', border: '1px solid #334155' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#38BDF8' }}>Para o Sistema Bimer:</span>
                <button
                  type="button"
                  onClick={handleCopiarBimer}
                  style={{
                    background: copiadoBimer ? '#10B981' : '#0284C7',
                    border: 'none',
                    borderRadius: '4px',
                    color: '#fff',
                    padding: '4px 10px',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <i className={`fa-solid ${copiadoBimer ? 'fa-check' : 'fa-copy'}`}></i> {copiadoBimer ? 'Copiado!' : 'Copiar Lista'}
                </button>
              </div>
              <div style={{ fontSize: '11px', color: '#94A3B8' }}>
                Copie os códigos e quantidades para colar diretamente na tela de requisição do Bimer.
              </div>
            </div>

            {/* Campo de Assinatura Digital do Técnico */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#94A3B8' }}>Assinatura do Técnico (com o dedo):</span>
                {temAssinatura && (
                  <button
                    type="button"
                    onClick={limparAssinatura}
                    style={{ background: 'none', border: 'none', color: '#EF4444', fontSize: '11px', cursor: 'pointer' }}
                  >
                    Limpar
                  </button>
                )}
              </div>
              <canvas
                ref={canvasRef}
                width={380}
                height={130}
                onMouseDown={iniciarDesenho}
                onMouseMove={desenhar}
                onMouseUp={pararDesenho}
                onMouseLeave={pararDesenho}
                onTouchStart={iniciarDesenho}
                onTouchMove={desenhar}
                onTouchEnd={pararDesenho}
                style={{
                  width: '100%',
                  height: '130px',
                  background: '#FFFFFF',
                  borderRadius: '8px',
                  touchAction: 'none',
                  cursor: 'crosshair'
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setModalFinalizar(false)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '8px',
                  border: '1px solid #475569',
                  background: 'transparent',
                  color: '#CBD5E1',
                  fontWeight: 'bold',
                  cursor: 'pointer'
                }}
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleSalvarRequisicao}
                style={{
                  flex: 2,
                  padding: '12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#10B981',
                  color: '#fff',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <i className="fa-solid fa-check-double"></i> Confirmar & Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
