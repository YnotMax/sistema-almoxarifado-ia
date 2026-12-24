import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useInventory } from '../context/InventoryContext';

export const FormAparelhos = ({ scannedData, onResetScanned }) => {
  const { 
    editingItem, 
    saveItem, 
    setEditingItem, 
    systemStock = {}, 
    itemsAparelhos = [],
    lookupDB = {},
    learnEan,
    materiaisCatalog = [],
    setDuplicateAlert, 
    showFeedback,
    showFeedbackMessage,
    playBeep,
    playWarning,
    checkAparelhoDuplicado,
    checkAparelhoNoBanco
  } = useInventory();

  // 1. Campos principais do fluxo de bipagem
  const [ean, setEan] = useState('');
  const [etiqueta, setEtiqueta] = useState('');
  const [serie, setSerie] = useState('');
  const [materialModelo, setMaterialModelo] = useState('');
  const [manterEan, setManterEan] = useState(false);
  
  // Controle de Duplicidade (Local e Banco de Dados)
  const [alertaDuplicidade, setAlertaDuplicidade] = useState(null);
  const [validandoBanco, setValidandoBanco] = useState(false);
  
  // Opções secundárias com padrões inteligentes
  const [codigoAparelho, setCodigoAparelho] = useState('');
  const [categoria, setCategoria] = useState('Televisor');
  const [tipo, setTipo] = useState('Televisor');
  const [estado, setEstado] = useState('Seminovo');
  const [estoqueCis, setEstoqueCis] = useState('Sul - Aparelhos');
  const [statusDivergencia, setStatusDivergencia] = useState('ok');
  const [observacoes, setObservacoes] = useState('');

  // Controle de interface enxuta e feedback
  const [mostrarAvancado, setMostrarAvancado] = useState(false);
  const [reconhecidoNoCis, setReconhecidoNoCis] = useState(false);
  const [origemModelo, setOrigemModelo] = useState(''); // 'ean' | 'cis' | 'manual'
  const [diagnosticoGalpao, setDiagnosticoGalpao] = useState(null);
  const [copiadoObsCis, setCopiadoObsCis] = useState(false);
  const [copiadoQrCis, setCopiadoQrCis] = useState(false);
  const [novoEnderecoCis, setNovoEnderecoCis] = useState(() => localStorage.getItem('logicore_ultimo_end_cis') || '');
  const [corrigidosRua99, setCorrigidosRua99] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('logicore_corrigidos_rua99') || '{}');
    } catch {
      return {};
    }
  });

  const marcarCorrigidoRua99 = (qrCode, enderecoNovo) => {
    if (!qrCode) return;
    const key = qrCode.trim().toUpperCase();
    const endFinal = (enderecoNovo || '').trim() || 'Endereçado no Galpão';
    const atualizado = { ...corrigidosRua99, [key]: endFinal };
    setCorrigidosRua99(atualizado);
    localStorage.setItem('logicore_corrigidos_rua99', JSON.stringify(atualizado));
    if (enderecoNovo && enderecoNovo.trim()) {
      localStorage.setItem('logicore_ultimo_end_cis', enderecoNovo.trim());
    }
    setObservacoes(`Saiu da Rua 98/99 -> Novo endereço CIS: ${endFinal}`);
    if (playBeep) playBeep();
  };

  // Refs para navegação sequencial fluida com o leitor óptico / biper
  const eanInputRef = useRef(null);
  const etiquetaInputRef = useRef(null);
  const serieInputRef = useRef(null);
  const modeloInputRef = useRef(null);
  const submitBtnRef = useRef(null);

  // Preencher quando entrar em modo edição
  useEffect(() => {
    if (editingItem) {
      setEan(editingItem.ean || '');
      setEtiqueta(editingItem.etiqueta || editingItem.patrimonio || '');
      setCodigoAparelho(editingItem.codigoAparelho || '');
      setMaterialModelo(editingItem.materialModelo || editingItem.modelo || '');
      setCategoria(editingItem.categoria || 'Televisor');
      setTipo(editingItem.tipo || 'Televisor');
      setEstado(editingItem.estado || 'Seminovo');
      setSerie(editingItem.serie || '');
      setEstoqueCis(editingItem.estoqueCis || editingItem.estoque || 'Sul - Aparelhos');
      setStatusDivergencia(editingItem.statusDivergencia || 'ok');
      setObservacoes(editingItem.obs || editingItem.observacoes || '');
      setReconhecidoNoCis(true);
      setOrigemModelo('edicao');
    }
  }, [editingItem]);

  // Função auxiliar para deduzir tipo e ícone
  const deduzirTipo = (textoModelo = '') => {
    const t = String(textoModelo).toLowerCase();
    if (t.includes('tv') || t.includes('televisor') || t.includes('led') || t.includes('smart') || t.includes('pt3')) return 'Televisor';
    if (t.includes('frigobar') || t.includes('refrigerador') || t.includes('crc08') || t.includes('geladeira')) return 'Refrigerador';
    if (t.includes('split') || t.includes('evaporadora') || t.includes('cbj09') || t.includes('condensadora') || t.includes('inverter') || t.includes('btu')) return 'Split';
    if (t.includes('computador') || t.includes('monitor') || t.includes('notebook')) return 'Computador';
    return 'Outro';
  };

  const getIconeAparelho = (tipoItem = '', modeloItem = '') => {
    const t = (tipoItem || deduzirTipo(modeloItem)).toLowerCase();
    if (t.includes('televisor') || t.includes('tv')) return 'fa-tv';
    if (t.includes('refrigerador') || t.includes('frigobar')) return 'fa-snowflake';
    if (t.includes('split') || t.includes('evaporadora') || t.includes('condensadora')) return 'fa-wind';
    if (t.includes('computador')) return 'fa-desktop';
    return 'fa-box';
  };

  // 1. Auto-completar inteligente ao digitar ou bipar Código EAN
  const handleEanChange = (valor) => {
    const clean = valor.trim();
    
    // Auto-correção inteligente: se o usuário bipou QR Code no campo EAN por engano
    if (clean.includes('.') || /^\d{3}\.\d{2}\.\d{3}$/.test(clean)) {
      setEtiqueta(clean);
      setEan('');
      handleEtiquetaChange(clean);
      if (serieInputRef.current) serieInputRef.current.focus();
      return;
    }

    setEan(clean);

    if (clean) {
      // 1. Procurar no catálogo de EAN (lookupDB)
      if (lookupDB && lookupDB[clean]) {
        const modEncontrado = lookupDB[clean];
        setMaterialModelo(modEncontrado);
        setTipo(deduzirTipo(modEncontrado));
        setReconhecidoNoCis(true);
        setOrigemModelo('ean');
        if (playBeep) playBeep();
        return;
      }

      // 2. Procurar em itens já bipados no histórico
      const jaBipado = (itemsAparelhos || []).find(it => it.ean && it.ean.trim() === clean && (it.modelo || it.materialModelo));
      if (jaBipado) {
        const mod = jaBipado.modelo || jaBipado.materialModelo;
        setMaterialModelo(mod);
        if (jaBipado.tipo) setTipo(jaBipado.tipo);
        else setTipo(deduzirTipo(mod));
        if (jaBipado.categoria) setCategoria(jaBipado.categoria);
        setReconhecidoNoCis(true);
        setOrigemModelo('historico');
        if (playBeep) playBeep();
        return;
      }

      // 3. Procurar no catálogo de materiais por EAN
      const matMatch = (materiaisCatalog || []).find(m => m.ean && String(m.ean).trim() === clean);
      if (matMatch) {
        const mod = matMatch.nome || matMatch.descricao;
        setMaterialModelo(mod);
        setTipo(deduzirTipo(mod));
        setReconhecidoNoCis(true);
        setOrigemModelo('catalogo');
        if (playBeep) playBeep();
        return;
      }
    }

    setOrigemModelo('');
  };

  // 2. Auto-completar instantâneo ao digitar ou bipar Etiqueta (QR Code)
  const handleEtiquetaChange = (valor) => {
    const clean = valor.trim();

    // Auto-correção inteligente: se o usuário bipou EAN no campo Etiqueta por engano
    if (/^\d{8,14}$/.test(clean) && !clean.includes('.')) {
      handleEanChange(clean);
      setEtiqueta('');
      if (etiquetaInputRef.current) etiquetaInputRef.current.focus();
      return;
    }

    setEtiqueta(clean);

    // Verificação de duplicidade instantânea para o QR Code
    if (clean && !editingItem && checkAparelhoDuplicado) {
      const dup = checkAparelhoDuplicado(clean, serie, editingItem?.id);
      if (dup) {
        setAlertaDuplicidade(dup);
        if (playWarning) playWarning();
      } else if (alertaDuplicidade?.campo === 'etiqueta') {
        setAlertaDuplicidade(null);
      }
    } else if (!clean && alertaDuplicidade?.campo === 'etiqueta') {
      setAlertaDuplicidade(null);
    }

    if (clean && systemStock && systemStock.byPatrimonio) {
      const match = systemStock.byPatrimonio[clean.toUpperCase()];
      if (match) {
        if (!materialModelo) setMaterialModelo(match.material || match.material_modelo || '');
        if (match.serie && !serie) setSerie(match.serie);
        if (match.tipo) setTipo(match.tipo);
        else setTipo(deduzirTipo(match.material || match.material_modelo));
        if (match.estoque) setEstoqueCis(match.estoque);
        if (match.estado) setEstado(match.estado);
        setReconhecidoNoCis(match.status_galpao !== 'sem_cadastro_cis');
        setOrigemModelo('cis');
        setDiagnosticoGalpao(match);
        setCopiadoObsCis(false);

        if (match.obs_cis_sugerida) {
          setObservacoes(match.obs_cis_sugerida);
        }
        if (match.status_galpao === 'bloqueado_contrato') {
          setStatusDivergencia('cliente');
          if (playWarning) playWarning();
        } else if (match.status_galpao === 'bloqueado_regional') {
          setStatusDivergencia('outra_filial');
          if (playWarning) playWarning();
        } else if (match.status_galpao === 'sem_cadastro_cis') {
          setStatusDivergencia('sem_etiqueta');
          if (playWarning) playWarning();
        } else {
          setStatusDivergencia('ok');
          if (playBeep) playBeep();
        }
        return;
      } else if (clean.length >= 6) {
        // QR Code completo digitado/bipado que não existe na base CIS
        setReconhecidoNoCis(false);
        setStatusDivergencia('sem_etiqueta');
        setDiagnosticoGalpao({
          etiqueta: clean,
          status_galpao: 'sem_cadastro_cis',
          cor_galpao: 'amarelo',
          rua_sugerida: 'SEPARAR (SEM CADASTRO CIS)',
          titulo_acao: '⚠️ NÃO MEXER AGORA: QR CODE NÃO ENCONTRADO NO CIS!',
          motivo_bloqueio: `O QR Code ${clean} não consta na base do sistema CIS (22/10).`,
          instrucao_acao: '1º Cole a etiqueta [? SEM CADASTRO CIS] neste aparelho.\n2º Confira no CIS se ele entrou nos +40 desta semana (se já estiver em Sul - Aparelhos, enderece normalmente!).\n3º Se realmente não existir no CIS, deixe separado para cadastrar.',
          obs_cis_sugerida: `[FISICO GALPAO SC - TRIAGEM] QR ${clean} nao localizado na base CIS`
        });
        if (playWarning) playWarning();
      }
    } else if (!clean) {
      setDiagnosticoGalpao(null);
    }
  };

  // 3. Auto-completar instantâneo ao digitar ou bipar Série
  const handleSerieChange = (valor) => {
    const clean = valor.trim();
    setSerie(clean);

    // Verificação de duplicidade instantânea para o Número de Série
    if (clean && !editingItem && checkAparelhoDuplicado) {
      const dup = checkAparelhoDuplicado(etiqueta, clean, editingItem?.id);
      if (dup) {
        setAlertaDuplicidade(dup);
        if (playWarning) playWarning();
      } else if (alertaDuplicidade?.campo === 'serie') {
        setAlertaDuplicidade(null);
      }
    } else if (!clean && alertaDuplicidade?.campo === 'serie') {
      setAlertaDuplicidade(null);
    }

    if (clean && systemStock && systemStock.bySerie) {
      const match = systemStock.bySerie[clean.toUpperCase()];
      if (match) {
        if (!materialModelo) setMaterialModelo(match.material || match.material_modelo || '');
        if (match.etiqueta && !etiqueta) setEtiqueta(match.etiqueta);
        if (match.tipo) setTipo(match.tipo);
        else setTipo(deduzirTipo(match.material || match.material_modelo));
        if (match.estoque) setEstoqueCis(match.estoque);
        if (match.estado) setEstado(match.estado);
        setReconhecidoNoCis(match.status_galpao !== 'sem_cadastro_cis');
        setOrigemModelo('cis');
        setDiagnosticoGalpao(match);
        setCopiadoObsCis(false);

        if (match.obs_cis_sugerida) {
          setObservacoes(match.obs_cis_sugerida);
        }
        if (match.status_galpao === 'bloqueado_contrato') {
          setStatusDivergencia('cliente');
          if (playWarning) playWarning();
        } else if (match.status_galpao === 'bloqueado_regional') {
          setStatusDivergencia('outra_filial');
          if (playWarning) playWarning();
        } else if (match.status_galpao === 'sem_cadastro_cis') {
          setStatusDivergencia('sem_etiqueta');
          if (playWarning) playWarning();
        } else {
          setStatusDivergencia('ok');
          if (playBeep) playBeep();
        }
      }
    }
  };

  // INTERCEPÇÃO DO BIPER (Keydown 'Enter' em cada campo avança para o próximo sem limpar)
  const handleEanKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (ean.trim()) {
        handleEanChange(ean.trim());
      }
      // Avança imediatamente para o QR Code de Patrimônio
      if (etiquetaInputRef.current) {
        etiquetaInputRef.current.focus();
        etiquetaInputRef.current.select();
      }
    }
  };

  const handleEtiquetaKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (etiqueta.trim()) {
        handleEtiquetaChange(etiqueta.trim());
      }
      // Avança imediatamente para o Número de Série
      if (serieInputRef.current) {
        serieInputRef.current.focus();
        serieInputRef.current.select();
      }
    }
  };

  const handleSerieKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (serie.trim()) {
        handleSerieChange(serie.trim());
      }
      // Se ainda não tiver modelo, foca no campo de modelo
      if (!materialModelo.trim() && modeloInputRef.current) {
        modeloInputRef.current.focus();
      } else if (submitBtnRef.current) {
        // Se já tiver modelo conferido, foca no botão de Adicionar / Próximo
        submitBtnRef.current.focus();
      }
    }
  };

  const handleModeloKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (submitBtnRef.current) {
        submitBtnRef.current.focus();
      }
    }
  };

  // Preencher quando o scanner por câmera ler QR Code ou código de barras
  useEffect(() => {
    if (scannedData) {
      const codigoLido = scannedData.ean || scannedData.patrimonio || scannedData.codigo || scannedData.raw || '';
      
      if (scannedData.type === 'ean' || (/^\d{8,14}$/.test(codigoLido) && !codigoLido.includes('.'))) {
        handleEanChange(codigoLido);
        if (etiquetaInputRef.current) etiquetaInputRef.current.focus();
      } else if (scannedData.type === 'patrimonio' || codigoLido.includes('.')) {
        handleEtiquetaChange(codigoLido);
        if (serieInputRef.current) serieInputRef.current.focus();
      } else {
        handleSerieChange(codigoLido);
        if (submitBtnRef.current) submitBtnRef.current.focus();
      }

      if (scannedData.modelo) {
        setMaterialModelo(scannedData.modelo);
        setTipo(deduzirTipo(scannedData.modelo));
      }
      if (scannedData.serie) {
        setSerie(scannedData.serie);
      }
      if (scannedData.obs) {
        setObservacoes(prev => prev ? `${prev} / ${scannedData.obs}` : scannedData.obs);
      }

      onResetScanned();
    }
  }, [scannedData, onResetScanned]);

  const handleLimpar = () => {
    if (!manterEan) {
      setEan('');
      setMaterialModelo('');
      setReconhecidoNoCis(false);
      setOrigemModelo('');
    }
    setEtiqueta('');
    setSerie('');
    setCodigoAparelho('');
    setCategoria('Televisor');
    setTipo('Televisor');
    setEstado('Seminovo');
    setEstoqueCis('Sul - Aparelhos');
    setStatusDivergencia('ok');
    setObservacoes('');
    setEditingItem(null);
    setDuplicateAlert(null);
    setAlertaDuplicidade(null);
    setDiagnosticoGalpao(null);
    setCopiadoObsCis(false);

    // Retorna foco para o início do fluxo
    setTimeout(() => {
      if (manterEan && etiquetaInputRef.current) {
        etiquetaInputRef.current.focus();
      } else if (eanInputRef.current) {
        eanInputRef.current.focus();
      }
    }, 60);
  };

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    const cleanEtiq = etiqueta.trim();
    const cleanSerie = serie.trim();
    const cleanEan = ean.trim();

    if (!cleanEtiq && !cleanSerie && !cleanEan) {
      alert('Por favor, informe ao menos o Código EAN, a Etiqueta de Patrimônio (QR Code) ou o Número de Série.');
      if (eanInputRef.current) eanInputRef.current.focus();
      return;
    }

    // 1. BLOQUEIO DE SEGURANÇA: Duplicidade Local na Contagem Atual
    if (!editingItem && checkAparelhoDuplicado) {
      const dupLocal = checkAparelhoDuplicado(cleanEtiq, cleanSerie, editingItem?.id);
      if (dupLocal) {
        setAlertaDuplicidade(dupLocal);
        if (playWarning) playWarning();
        if (setDuplicateAlert) {
          setDuplicateAlert({
            title: '⚠️ APARELHO JÁ BIPADO NESTA CONTAGEM',
            desc: dupLocal.mensagem
          });
        }
        alert(`⚠️ BLOQUEADO - DUPLICIDADE DETECTADA!\n\n${dupLocal.mensagem}\n\nEste aparelho já foi registrado anteriormente e não pode ser duplicado.`);
        if (dupLocal.campo === 'etiqueta' && etiquetaInputRef.current) {
          etiquetaInputRef.current.focus();
          etiquetaInputRef.current.select();
        } else if (serieInputRef.current) {
          serieInputRef.current.focus();
          serieInputRef.current.select();
        }
        return;
      }
    }

    // 2. BLOQUEIO DE SEGURANÇA: Duplicidade no Banco de Dados (Supabase)
    if (!editingItem && checkAparelhoNoBanco && navigator.onLine) {
      setValidandoBanco(true);
      try {
        const dupBanco = await checkAparelhoNoBanco(cleanEtiq, cleanSerie, editingItem?.id);
        if (dupBanco) {
          setValidandoBanco(false);
          setAlertaDuplicidade(dupBanco);
          if (playWarning) playWarning();
          if (setDuplicateAlert) {
            setDuplicateAlert({
              title: '⚠️ APARELHO JÁ REGISTRADO NO BANCO',
              desc: dupBanco.mensagem
            });
          }
          alert(`⚠️ BLOQUEADO - JÁ REGISTRADO NO BANCO!\n\n${dupBanco.mensagem}\n\nEste aparelho já consta como contado no banco de dados e não pode ser adicionado novamente.`);
          if (dupBanco.campo === 'etiqueta' && etiquetaInputRef.current) {
            etiquetaInputRef.current.focus();
            etiquetaInputRef.current.select();
          } else if (serieInputRef.current) {
            serieInputRef.current.focus();
            serieInputRef.current.select();
          }
          return;
        }
      } catch (err) {
        console.warn('Erro ao consultar banco:', err);
      } finally {
        setValidandoBanco(false);
      }
    }

    const tipoFinal = tipo || deduzirTipo(materialModelo);
    const modeloFinal = materialModelo.trim() || 'Modelo Não Especificado';

    const itemData = {
      tipoItem: 'aparelho',
      ean: cleanEan,
      etiqueta: cleanEtiq,
      patrimonio: cleanEtiq,
      codigoAparelho: codigoAparelho.trim(),
      materialModelo: modeloFinal,
      modelo: modeloFinal,
      categoria: categoria || tipoFinal,
      tipo: tipoFinal,
      estado,
      serie: cleanSerie,
      numero_serie: cleanSerie,
      proprietario: 'TechClima Logística — Filial Sul',
      estoqueCis,
      estoque: estoqueCis,
      statusDivergencia,
      obs: observacoes.trim(),
      observacoes: observacoes.trim(),
      quantity: 1
    };

    const res = await saveItem(itemData, !!editingItem);
    if (res && res.duplicate) {
      return; // Bloqueado pelo InventoryContext
    }

    setAlertaDuplicidade(null);

    // Se informou EAN e Modelo, memoriza a associação para os próximos aparelhos
    if (cleanEan && modeloFinal && modeloFinal !== 'Modelo Não Especificado') {
      if (learnEan) {
        learnEan(cleanEan, modeloFinal);
      }
    }

    // Se tiver marcado divergência, registra na central
    if (statusDivergencia !== 'ok') {
      try {
        const divs = JSON.parse(localStorage.getItem('logicore_divergencias') || '[]');
        const novaDiv = {
          id: Date.now(),
          tipoItem: 'aparelho',
          identificador: cleanEtiq || cleanSerie || cleanEan,
          descricao: `${tipoFinal} (${modeloFinal})`,
          tipoDivergencia: statusDivergencia,
          detalhes: observacoes || `Identificado durante conferência. Estoque CIS: ${estoqueCis}`,
          status: 'pendente',
          dataRegistro: new Date().toISOString().replace('T', ' ').substring(0, 16)
        };
        divs.unshift(novaDiv);
        localStorage.setItem('logicore_divergencias', JSON.stringify(divs));
      } catch (err) {
        console.warn('Erro ao registrar divergência automática', err);
      }
    }

    if (showFeedbackMessage) {
      showFeedbackMessage(`Aparelho ${cleanEtiq || cleanSerie || modeloFinal} registrado!`, 'success');
    }

    // Prepara os campos para o PRÓXIMO aparelho
    if (manterEan && cleanEan) {
      setEtiqueta('');
      setSerie('');
      setObservacoes('');
      setStatusDivergencia('ok');
      setEditingItem(null);
      setDuplicateAlert(null);
      setDiagnosticoGalpao(null);
      setCopiadoObsCis(false);
      setTimeout(() => {
        if (etiquetaInputRef.current) {
          etiquetaInputRef.current.focus();
        }
      }, 60);
    } else {
      handleLimpar();
    }
  };

  const iconeVisual = useMemo(() => getIconeAparelho(tipo, materialModelo), [tipo, materialModelo]);

  return (
    <form className="form-card aparelhos-cis-card form-enxuto-inventario" onSubmit={handleSubmit}>
      {/* CABEÇALHO */}
      <div className="form-header">
        <div className="form-header-title">
          <i className="fa-solid fa-barcode"></i>
          <div>
            <h3>{editingItem ? 'Editando Aparelho' : 'Leitura de Aparelho'}</h3>
            <span className="subtitulo">Fluxo ágil para bipador óptico: EAN ➔ QR Code ➔ Série</span>
          </div>
        </div>
        {(ean || etiqueta || serie || materialModelo) && (
          <button type="button" className="btn-clear-header" onClick={handleLimpar} title="Limpar campos">
            <i className="fa-solid fa-rotate-left"></i>
            <span>Limpar</span>
          </button>
        )}
      </div>

      {/* GUIA VISUAL DE PASSOS */}
      <div className="passos-bipagem-guia">
        <div className={`passo-item ${!ean ? 'ativo' : 'concluido'}`}>
          <span className="passo-numero">1</span>
          <span className="passo-texto">EAN (Modelo)</span>
        </div>
        <i className="fa-solid fa-chevron-right divisor-passo"></i>
        <div className={`passo-item ${ean && !etiqueta ? 'ativo' : (etiqueta ? 'concluido' : '')}`}>
          <span className="passo-numero">2</span>
          <span className="passo-texto">QR Code</span>
        </div>
        <i className="fa-solid fa-chevron-right divisor-passo"></i>
        <div className={`passo-item ${etiqueta && !serie ? 'ativo' : (serie ? 'concluido' : '')}`}>
          <span className="passo-numero">3</span>
          <span className="passo-texto">Nº Série</span>
        </div>
        <i className="fa-solid fa-chevron-right divisor-passo"></i>
        <div className={`passo-item ${serie && materialModelo ? 'ativo' : ''}`}>
          <span className="passo-numero">4</span>
          <span className="passo-texto">Conferir & Próximo</span>
        </div>
      </div>

      {/* ⚠️ ALERTA DE DUPLICIDADE EM TEMPO REAL */}
      {alertaDuplicidade && (
        <div className="alerta-duplicidade-box">
          <div className="alerta-duplicidade-top">
            <i className="fa-solid fa-triangle-exclamation"></i>
            <div>
              <strong>{alertaDuplicidade.origem === 'banco' ? '⚠️ JÁ REGISTRADO NO BANCO DE DADOS!' : '⚠️ APARELHO JÁ BIPADO NESTA CONTAGEM!'}</strong>
              <p>{alertaDuplicidade.mensagem}</p>
            </div>
          </div>
          <div className="alerta-duplicidade-acoes">
            <button
              type="button"
              className="btn-limpar-dup"
              onClick={() => {
                if (alertaDuplicidade.campo === 'etiqueta') {
                  setEtiqueta('');
                  if (etiquetaInputRef.current) etiquetaInputRef.current.focus();
                } else {
                  setSerie('');
                  if (serieInputRef.current) serieInputRef.current.focus();
                }
                setAlertaDuplicidade(null);
              }}
            >
              <i className="fa-solid fa-eraser"></i> Limpar {alertaDuplicidade.campo === 'etiqueta' ? 'QR Code' : 'Série'} duplicada
            </button>
          </div>
        </div>
      )}

      {/* 1. CAMPOS PRINCIPAIS DE ENTRADA (Em 3 colunas fluídas) */}
      <div className="inputs-principais-aparelho">
        {/* PASSO 1: CÓDIGO EAN */}
        <div className="form-group campo-destaque campo-ean">
          <div className="label-com-toggle">
            <label htmlFor="input-ean">
              <i className="fa-solid fa-barcode"></i> 1. Código EAN (Modelo)
            </label>
            <label className="toggle-manter-ean" title="Fixa o EAN e Modelo para bipar vários aparelhos do mesmo lote sem ter que bipar o EAN de novo">
              <input 
                type="checkbox" 
                checked={manterEan} 
                onChange={e => setManterEan(e.target.checked)} 
              />
              <span>Fixar lote</span>
            </label>
          </div>
          <input 
            ref={eanInputRef}
            id="input-ean"
            type="text" 
            inputMode="numeric"
            placeholder="Bipe o EAN (ex: 7891129224049)" 
            value={ean} 
            onChange={e => handleEanChange(e.target.value)}
            onKeyDown={handleEanKeyDown}
            autoFocus
          />
          {origemModelo === 'ean' && (
            <span className="helper-badge-ean sucesso">
              <i className="fa-solid fa-check"></i> Modelo identificado pelo EAN!
            </span>
          )}
          {origemModelo === 'historico' && (
            <span className="helper-badge-ean info">
              <i className="fa-solid fa-clock-rotate-left"></i> EAN de modelo já bipado antes!
            </span>
          )}
        </div>

        {/* PASSO 2: ETIQUETA QR CODE */}
        <div className="form-group campo-destaque campo-etiqueta">
          <label htmlFor="input-etiqueta">
            <i className="fa-solid fa-qrcode"></i> 2. QR Code (Patrimônio) *
            {alertaDuplicidade?.campo === 'etiqueta' && (
              <span style={{ color: '#ef4444', fontSize: '0.75rem', marginLeft: '0.4rem', fontWeight: 700 }}>
                ⚠️ JÁ BIPADO
              </span>
            )}
          </label>
          <input 
            ref={etiquetaInputRef}
            id="input-etiqueta"
            type="text" 
            inputMode="text"
            placeholder="Bipe o QR Code (ex: 034.82.383)" 
            value={etiqueta} 
            onChange={e => handleEtiquetaChange(e.target.value)}
            onKeyDown={handleEtiquetaKeyDown}
            className={alertaDuplicidade?.campo === 'etiqueta' ? 'input-erro-duplicado' : ''}
          />
        </div>

        {/* PASSO 3: NÚMERO DE SÉRIE */}
        <div className="form-group campo-destaque campo-serie">
          <label htmlFor="input-serie">
            <i className="fa-solid fa-fingerprint"></i> 3. Número de Série
            {alertaDuplicidade?.campo === 'serie' && (
              <span style={{ color: '#ef4444', fontSize: '0.75rem', marginLeft: '0.4rem', fontWeight: 700 }}>
                ⚠️ JÁ BIPADA
              </span>
            )}
          </label>
          <input 
            ref={serieInputRef}
            id="input-serie"
            type="text" 
            inputMode="text"
            placeholder="Bipe a Série (ex: S03482383)" 
            value={serie} 
            onChange={e => handleSerieChange(e.target.value)}
            onKeyDown={handleSerieKeyDown}
            className={alertaDuplicidade?.campo === 'serie' ? 'input-erro-duplicado' : ''}
          />
        </div>
      </div>

      {/* PAINEL GIGANTE DE DECISÃO NO GALPÃO (O QUE FAZER COM O APARELHO BIPADO) */}
      {diagnosticoGalpao && (() => {
        const qrKey = (diagnosticoGalpao.etiqueta || etiqueta || '').trim().toUpperCase();
        const jaCorrigido99 = qrKey && corrigidosRua99[qrKey];
        const ehAlertaRua99 = ['corrigir_rua_98', 'corrigir_rua_99', 'achado_da_r90', 'corrigir_rs_posto'].includes(diagnosticoGalpao.status_galpao);
        const corEfetiva = jaCorrigido99 ? 'verde' : diagnosticoGalpao.cor_galpao;

        const borderColor =
          corEfetiva === 'vermelho'
            ? '#dc2626'
            : corEfetiva === 'amarelo'
            ? '#d97706'
            : corEfetiva === 'azul_99'
            ? '#0284c7'
            : '#16a34a';

        const bgColor =
          corEfetiva === 'vermelho'
            ? '#fef2f2'
            : corEfetiva === 'amarelo'
            ? '#fffbeb'
            : corEfetiva === 'azul_99'
            ? '#e0f2fe'
            : '#f0fdf4';

        const titleColor =
          corEfetiva === 'vermelho'
            ? '#b91c1c'
            : corEfetiva === 'amarelo'
            ? '#b45309'
            : corEfetiva === 'azul_99'
            ? '#0369a1'
            : '#15803d';

        return (
          <div
            style={{
              marginTop: '0.85rem',
              marginBottom: '1rem',
              padding: '1rem 1.15rem',
              borderRadius: '12px',
              border: `3px solid ${borderColor}`,
              background: bgColor,
              color: '#111827',
              boxShadow: '0 4px 14px rgba(0,0,0,0.10)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <strong style={{ fontSize: '1.08rem', color: titleColor }}>
                {jaCorrigido99
                  ? `✅ JÁ RETIRADO DA RUA 98/99 E ENDEREÇADO NO CIS! (${jaCorrigido99})`
                  : diagnosticoGalpao.titulo_acao}
              </strong>
              <span
                style={{
                  background: borderColor,
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  padding: '0.28rem 0.75rem',
                  borderRadius: '999px',
                  letterSpacing: '0.03em'
                }}
              >
                {jaCorrigido99
                  ? `NOVO ENDEREÇO: ${jaCorrigido99}`
                  : `AÇÃO: ${diagnosticoGalpao.rua_sugerida || 'CONFERIR'}`}
              </span>
            </div>

            <div style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '0.5rem', color: '#1f2937' }}>
              📌 Situação no CIS:{' '}
              <span style={{ fontWeight: 600 }}>
                {jaCorrigido99
                  ? `Estava em ${diagnosticoGalpao.localizacao_cis || 'R98 E098 P9'} -> Você já mudou para: ${jaCorrigido99}`
                  : diagnosticoGalpao.motivo_bloqueio}
              </span>
            </div>

            <div
              style={{
                whiteSpace: 'pre-line',
                fontSize: '0.88rem',
                lineHeight: 1.45,
                background: 'rgba(255,255,255,0.85)',
                padding: '0.65rem 0.8rem',
                borderRadius: '8px',
                border: '1px solid rgba(0,0,0,0.08)'
              }}
            >
              {diagnosticoGalpao.instrucao_acao}
            </div>

            {/* BLOCO DE AÇÃO RÁPIDA NA HORA PARA QUEM ESTÁ NA RUA 98 / 99 / R90 / RS POSTO */}
            {ehAlertaRua99 && (
              <div
                style={{
                  marginTop: '0.75rem',
                  padding: '0.75rem',
                  background: '#ffffff',
                  borderRadius: '8px',
                  border: '1.5px solid #0284c7',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ fontWeight: 800, fontSize: '0.85rem', color: '#0369a1' }}>
                    ⚡ ENDEREÇAR AGORA NO CIS (Tirar de {diagnosticoGalpao.localizacao_cis || 'R98 E098 P9'}):
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
                    Já endereçados hoje (Saíram da 98/99): {Object.keys(corrigidosRua99).length}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(diagnosticoGalpao.etiqueta || etiqueta);
                      setCopiadoQrCis(true);
                      setTimeout(() => setCopiadoQrCis(false), 3000);
                    }}
                    style={{
                      background: copiadoQrCis ? '#16a34a' : '#0f172a',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '0.48rem 0.85rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    <i className={`fa-solid ${copiadoQrCis ? 'fa-check' : 'fa-copy'}`} style={{ marginRight: '0.35rem' }}></i>
                    {copiadoQrCis ? `QR ${diagnosticoGalpao.etiqueta || etiqueta} Copiado!` : `1º Copiar QR (${diagnosticoGalpao.etiqueta || etiqueta}) p/ Buscar no CIS`}
                  </button>

                  <input
                    type="text"
                    placeholder="Novo endereço CIS (Ex: R01 E001 P1)"
                    value={novoEnderecoCis}
                    onChange={e => setNovoEnderecoCis(e.target.value.toUpperCase())}
                    style={{
                      flex: '1 1 180px',
                      padding: '0.45rem 0.65rem',
                      borderRadius: '6px',
                      border: '1.5px solid #94a3b8',
                      fontSize: '0.85rem',
                      fontWeight: 700
                    }}
                  />

                  <button
                    type="button"
                    onClick={() => marcarCorrigidoRua99(diagnosticoGalpao.etiqueta || etiqueta, novoEnderecoCis)}
                    style={{
                      background: jaCorrigido99 ? '#15803d' : '#0284c7',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '0.48rem 0.9rem',
                      fontSize: '0.82rem',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    <i className="fa-solid fa-check-double" style={{ marginRight: '0.35rem' }}></i>
                    {jaCorrigido99 ? 'Atualizar Novo Endereço' : '2º Já Mudei no Galpão e Corrigi no CIS!'}
                  </button>
                </div>
              </div>
            )}

            {diagnosticoGalpao.obs_cis_sugerida && diagnosticoGalpao.cor_galpao !== 'verde' && !ehAlertaRua99 && (
              <div style={{ marginTop: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(diagnosticoGalpao.obs_cis_sugerida);
                    setCopiadoObsCis(true);
                  }}
                  style={{
                    background: copiadoObsCis ? '#16a34a' : '#1e293b',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.4rem 0.8rem',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <i className={`fa-solid ${copiadoObsCis ? 'fa-check' : 'fa-copy'}`} style={{ marginRight: '0.35rem' }}></i>
                  {copiadoObsCis ? 'Copiado! Cole nas Observações do CIS' : 'Copiar Aviso p/ Colar nas Observações do CIS'}
                </button>
                <code style={{ fontSize: '0.75rem', color: '#4b5563' }}>{diagnosticoGalpao.obs_cis_sugerida}</code>
              </div>
            )}
          </div>
        );
      })()}

      {/* 2. CARD DE CONFERÊNCIA VISUAL DO MODELO (Bate o olho e confirma se é TV, Frigobar, etc) */}
      <div className="bloco-conferencia-modelo">
        <label htmlFor="input-modelo">
          <i className="fa-solid fa-box-open"></i> 4. Material / Modelo Conferido:
        </label>
        <input 
          ref={modeloInputRef}
          id="input-modelo"
          type="text" 
          placeholder="Modelo do aparelho (preenche automático com o EAN ou digite)" 
          value={materialModelo} 
          onChange={e => {
            setMaterialModelo(e.target.value);
            setTipo(deduzirTipo(e.target.value));
          }}
          onKeyDown={handleModeloKeyDown}
          className="input-modelo-destaque"
        />

        {materialModelo && (
          <div className={`card-visual-tipo ${reconhecidoNoCis ? 'tipo-reconhecido' : 'tipo-avulso'}`}>
            <div className="card-visual-icone">
              <i className={`fa-solid ${iconeVisual}`}></i>
            </div>
            <div className="card-visual-textos">
              <div className="card-visual-topo">
                <span className="badge-tipo-nome">{tipo || deduzirTipo(materialModelo)}</span>
                {ean && (
                  <span className="badge-ean-tag">
                    <i className="fa-solid fa-barcode"></i> EAN: {ean}
                  </span>
                )}
                {reconhecidoNoCis ? (
                  <span className="badge-status-cis ok">
                    <i className="fa-solid fa-circle-check"></i> Reconhecido ({origemModelo === 'ean' ? 'Catálogo EAN' : (origemModelo === 'historico' ? 'Histórico Bipado' : estoqueCis)})
                  </span>
                ) : (
                  <span className="badge-status-cis novo">
                    <i className="fa-solid fa-sparkles"></i> Modelo novo (será memorizado para este EAN)
                  </span>
                )}
              </div>
              <strong className="card-visual-modelo">{materialModelo}</strong>
              <small className="card-visual-aviso">
                {tipo === 'Televisor' && '📺 Verifique se é TV mesmo na sua mão.'}
                {tipo === 'Refrigerador' && '❄️ Verifique se é Frigobar/Geladeira na sua mão.'}
                {tipo === 'Split' && '🌬️ Verifique se é Ar Condicionado (Split/Evap/Cond).'}
              </small>
            </div>
          </div>
        )}
      </div>

      {/* 3. BOTÃO DE OPÇÕES ADICIONAIS (Colapsado por padrão para economizar espaço na tela) */}
      <div className="bloco-opcoes-avancadas">
        <button 
          type="button" 
          className="btn-toggle-avancado"
          onClick={() => setMostrarAvancado(!mostrarAvancado)}
        >
          <i className={`fa-solid ${mostrarAvancado ? 'fa-chevron-up' : 'fa-sliders'}`}></i>
          <span>{mostrarAvancado ? 'Ocultar opções avançadas' : 'Mais opções (Estado, Estoque CIS, Divergência...)'}</span>
        </button>

        {mostrarAvancado && (
          <div className="campos-avancados-container">
            <div className="form-cis-grid compact-grid">
              <div className="form-group">
                <label htmlFor="select-estado">Estado:</label>
                <select id="select-estado" value={estado} onChange={e => setEstado(e.target.value)}>
                  <option value="Seminovo">Seminovo</option>
                  <option value="Novo">Novo</option>
                  <option value="Revisado">Revisado</option>
                  <option value="Em Manutenção">Em Manutenção</option>
                  <option value="Avaria / Sucata">Avaria / Sucata</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="select-estoque-cis">Estoque CIS:</label>
                <select id="select-estoque-cis" value={estoqueCis} onChange={e => setEstoqueCis(e.target.value)}>
                  <option value="Sul - Aparelhos">Sul - Aparelhos (Filial Sul)</option>
                  <option value="Sul - Contas Especiais">Sul - Contas Especiais</option>
                  <option value="RS POSTO - RESERVA TÉCNICA">RS Posto Reserva</option>
                  <option value="Litoral - Aparelhos">Litoral - Aparelhos (Filial Litoral)</option>
                  <option value="Outro">Outro Estoque</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="select-tipo">Tipo do Aparelho:</label>
                <select id="select-tipo" value={tipo} onChange={e => setTipo(e.target.value)}>
                  <option value="Televisor">Televisor</option>
                  <option value="Refrigerador">Refrigerador / Frigobar</option>
                  <option value="Split">Split (Ar Condicionado)</option>
                  <option value="Evaporadora">Evaporadora</option>
                  <option value="Condensadora">Condensadora</option>
                  <option value="Computador">Computador / Monitor</option>
                  <option value="Outro">Outro Equipamento</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="select-divergencia">Divergência:</label>
                <select id="select-divergencia" value={statusDivergencia} onChange={e => setStatusDivergencia(e.target.value)}>
                  <option value="ok">🟢 Regular</option>
                  <option value="outra_filial">⚠️ Consta em Filial Litoral (LT)</option>
                  <option value="cliente">⚠️ Em Cliente sem baixa</option>
                  <option value="sem_etiqueta">⚠️ Sem etiqueta</option>
                  <option value="extraviado">⚠️ Extraviado</option>
                </select>
              </div>

              <div className="form-group campo-full">
                <label htmlFor="input-obs">Observações / Prateleira:</label>
                <input 
                  id="input-obs"
                  type="text"
                  placeholder="Ex: Prateleira B2, caixa aberta..." 
                  value={observacoes} 
                  onChange={e => setObservacoes(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. BOTÃO GIGANTE DE CONFERIR E SALVAR (PRÓXIMO) */}
      <button 
        ref={submitBtnRef}
        type="submit" 
        className={`btn-save-main btn-adicionar-rapido ${alertaDuplicidade && !editingItem ? 'btn-bloqueado-duplicado' : ''}`}
        disabled={validandoBanco || (!!alertaDuplicidade && !editingItem)}
        title={alertaDuplicidade && !editingItem ? alertaDuplicidade.mensagem : 'Salvar e avançar para o próximo aparelho (ou pressione Enter)'}
      >
        {validandoBanco ? (
          <>
            <i className="fa-solid fa-spinner fa-spin"></i>
            <span>Consultando Banco de Dados...</span>
          </>
        ) : alertaDuplicidade && !editingItem ? (
          <>
            <i className="fa-solid fa-ban"></i>
            <span>Aparelho Já Bipado (Corrija para Salvar)</span>
          </>
        ) : (
          <>
            <i className={`fa-solid ${editingItem ? 'fa-check' : 'fa-circle-check'}`}></i>
            <span>{editingItem ? 'Salvar Alterações' : 'Conferir e Adicionar (Próximo)'}</span>
            <span className="tag-enter-atalho">Enter ↵</span>
          </>
        )}
      </button>
    </form>
  );
};
