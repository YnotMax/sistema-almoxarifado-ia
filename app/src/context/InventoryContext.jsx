import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { storageService } from '../services/storageService';
import { 
  supabase, 
  listarTecnicos, 
  obterPerfilOperador, 
  salvarPerfilOperador, 
  listarEstoquesCisDisponiveis 
} from '../services/supabaseClient';
import { useAudio } from '../hooks/useAudio';

const InventoryContext = createContext(null);

const INITIAL_CATALOG = {
  '7891129224049': 'CRC08CBANA',
  '7891129134959': 'CRC08CBANA',
  '511123224049': 'CRC08CBANA',
  '5501129224049': 'CRC08CBANA',
  'CT05CBB2232768': 'CRT05CBBNA'
};

export const InventoryProvider = ({ children }) => {
  const keys = storageService.getKeys();
  
  // Estado de Modo: 'aparelhos' | 'materiais'
  const [mode, setMode] = useState(() => storageService.load(keys.ACTIVE_MODE, 'aparelhos'));
  
  // Itens contados por modo (Inicializados do storage local com fallback seguro)
  const [itemsAparelhos, setItemsAparelhos] = useState(() => storageService.load(keys.ITEMS_APARELHOS, []));
  const [itemsMateriais, setItemsMateriais] = useState(() => storageService.load(keys.ITEMS_MATERIAIS, []));
  
  // Catálogo EAN / Descrição
  const [lookupDB, setLookupDB] = useState(() => {
    const saved = storageService.load(keys.EAN_LOOKUP, {});
    return { ...INITIAL_CATALOG, ...saved };
  });

  // Base do Sistema ERP - Aparelhos
  const [systemStock, setSystemStock] = useState(() => 
    storageService.load(keys.SYSTEM_STOCK, { byPatrimonio: {}, bySerie: {} })
  );

  // Base do Sistema ERP - Catálogo de Materiais
  const [materiaisCatalog, setMateriaisCatalog] = useState(() => {
    try {
      const emCache = localStorage.getItem('logicore_materiais_saldo_positivo');
      return emCache ? JSON.parse(emCache) : [];
    } catch {
      return [];
    }
  });

  // Histórico de bipados (para evitar duplicatas)
  const [scannedHistory, setScannedHistory] = useState(() => 
    storageService.load(keys.HISTORY, { patrimonios: {}, series: {}, materiais: {} })
  );

  // Configurações do App
  const [config, setConfig] = useState(storageService.loadConfig);

  // Perfil do Almoxarife e Regionais Ativas
  const [operador, setOperador] = useState(() => ({
    nome: config.operadorNome || 'Tony Costa',
    cargo: 'Almoxarife Líder',
    filial_padrao: config.filialPadrao || 'Filial Sul',
    estoques_ativos: config.regionaisAtivas || ['Sul - Aparelhos', 'Sul - Climatização', 'Sul - Equipamentos']
  }));

  // Lista dinâmica de técnicos vindos do Supabase (zero hardcoded)
  const [tecnicos, setTecnicos] = useState([]);
  const [carregandoTecnicos, setCarregandoTecnicos] = useState(false);

  // Lista de todas as regionais disponíveis no CIS
  const [estoquesDisponiveis, setEstoquesDisponiveis] = useState([
    'Sul - Aparelhos', 'Sul - Climatização', 'Sul - Climatização', 'Sul - Equipamentos', 
    'Sul - Express', 'Sul - Campo Externo', 'Sul - Contas Especiais', 'Sul - Serviços', 
    'Sul - Manutenção', 'Sul - Refrigeração', 'Litoral - Aparelhos', 'Matriz - Aparelhos'
  ]);
  
  // Feedback e Alertas
  const [feedback, setFeedback] = useState({ show: false, text: '', type: 'success' });
  const [duplicateAlert, setDuplicateAlert] = useState(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [editingItem, setEditingItem] = useState(null);
  const [screenFlash, setScreenFlash] = useState({ active: false, type: 'success' });

  // Hook de áudio
  const { playBeep, playDoubleBeep, playWarning } = useAudio(config.soundEnabled);

  // Itens do modo atual
  const currentItems = mode === 'aparelhos' ? (itemsAparelhos || []) : (itemsMateriais || []);

  // Salvar no storage local
  useEffect(() => {
    storageService.save(keys.ACTIVE_MODE, mode);
  }, [mode, keys]);

  useEffect(() => {
    storageService.save(keys.ITEMS_APARELHOS, itemsAparelhos || []);
  }, [itemsAparelhos, keys]);

  useEffect(() => {
    storageService.save(keys.ITEMS_MATERIAIS, itemsMateriais || []);
  }, [itemsMateriais, keys]);

  useEffect(() => {
    storageService.save(keys.HISTORY, scannedHistory || { patrimonios: {}, series: {}, materiais: {} });
  }, [scannedHistory, keys]);

  useEffect(() => {
    storageService.save(keys.EAN_LOOKUP, lookupDB || {});
  }, [lookupDB, keys]);

  useEffect(() => {
    storageService.saveConfig(config);
  }, [config]);

  // Carregar catálogo de materiais completo assincronamente sem inchar o bundle
  useEffect(() => {
    let cancelado = false;
    const carregarCatalogoAssincrono = async () => {
      try {
        const res = await fetch('/data/materiaisCatalog.json');
        if (res.ok) {
          const dados = await res.json();
          if (!cancelado && Array.isArray(dados)) {
            setMateriaisCatalog(dados);
          }
        }
      } catch (err) {
        console.warn('Não foi possível carregar catálogo assíncrono:', err);
      }
    };
    carregarCatalogoAssincrono();
    return () => { cancelado = true; };
  }, []);

  // Monitor de status online/offline
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Carregar lista de técnicos dinamicamente do Supabase
  const recarregarTecnicos = useCallback(async () => {
    try {
      setCarregandoTecnicos(true);
      const data = await listarTecnicos(false); // traz todos para visualização nas configurações
      if (data && data.length > 0) {
        setTecnicos(data);
      }
    } catch (err) {
      console.warn('Erro ao carregar técnicos do Supabase:', err);
    } finally {
      setCarregandoTecnicos(false);
    }
  }, []);

  // Carregar perfil e regionais do Supabase na inicialização
  useEffect(() => {
    recarregarTecnicos();

    // Carregar perfil do operador
    obterPerfilOperador(config.operadorNome || 'Tony Costa')
      .then(p => {
        if (p) {
          setOperador(p);
          setConfig(prev => ({
            ...prev,
            operadorNome: p.nome,
            filialPadrao: p.filial_padrao,
            regionaisAtivas: p.estoques_ativos,
            soundEnabled: p.sound_enabled !== false
          }));
        }
      })
      .catch(e => console.warn('Falha ao carregar perfil do operador:', e));

    // Carregar estoques disponíveis no CIS
    listarEstoquesCisDisponiveis()
      .then(estoques => {
        if (estoques && estoques.length > 0) {
          setEstoquesDisponiveis(estoques);
        }
      })
      .catch(e => console.warn('Falha ao listar estoques CIS:', e));

    // 1. Carregar catálogo completo de referência para o leitor/scanner reconhecer modelos
    fetch('/data/aparelhosCatalog.json?v=' + Date.now())
      .then(res => res.json())
      .then(catalogo => {
        if (Array.isArray(catalogo)) {
          const nextSys = { byPatrimonio: {}, bySerie: {} };
          catalogo.forEach(a => {
            const etiq = (a.etiqueta || a.codigo_aparelho || '').toUpperCase().trim();
            const ser = (a.numero_serie || '').toUpperCase().trim();
            const obj = {
              ...a,
              etiqueta: a.etiqueta,
              material: a.material_modelo,
              serie: a.numero_serie,
              tipo: a.tipo,
              estoque: a.estoque_cis || a.estoque,
              proprietario: a.proprietario
            };
            if (etiq) nextSys.byPatrimonio[etiq] = obj;
            if (ser) nextSys.bySerie[ser] = obj;
          });
          setSystemStock(nextSys);
          storageService.save(keys.SYSTEM_STOCK, nextSys);
        }
      })
      .catch(err => console.warn('Erro ao carregar catálogo de referência:', err));

    // 2. Carregar SOMENTE aparelhos que foram fisicamente contados/conferidos no galpão (contado = true)
    supabase
      .from('aparelhos')
      .select('*')
      .eq('contado', true)
      .then(({ data, error }) => {
        if (!error && Array.isArray(data) && data.length > 0) {
          const contadosAparelhos = data.map(a => ({
            id: a.id || a.etiqueta,
            etiqueta: a.etiqueta,
            patrimonio: a.etiqueta,
            codigoAparelho: a.codigo_aparelho,
            materialModelo: a.material_modelo,
            modelo: a.material_modelo,
            categoria: a.categoria,
            tipo: a.tipo || 'Televisor',
            estado: a.estado || 'Novo',
            serie: a.numero_serie,
            numero_serie: a.numero_serie,
            estoqueCis: a.estoque_cis || 'Sul - Aparelhos',
            estoque: a.estoque_cis || 'Sul - Aparelhos',
            statusDivergencia: a.status_divergencia || 'ok',
            quantidade: 1,
            quantity: 1,
            timestamp: new Date(a.updated_at || Date.now()).toLocaleString('pt-BR'),
            synced: true
          }));

          setItemsAparelhos(contadosAparelhos);
          storageService.save(keys.ITEMS_APARELHOS, contadosAparelhos);
        } else {
          // Quando não há aparelhos contados no banco, zera a contagem física
          setItemsAparelhos([]);
          storageService.save(keys.ITEMS_APARELHOS, []);
        }
      })
      .catch(err => console.warn('Erro ao carregar aparelhos contados do Supabase:', err));

    // Carregar materiais que já possuem contagem física conferida no Supabase
    supabase
      .from('materiais')
      .select('*')
      .gt('saldo_fisico', 0)
      .then(({ data, error }) => {
        if (!error && Array.isArray(data) && data.length > 0) {
          setItemsMateriais(prev => {
            const map = new Map();
            data.forEach(m => {
              const cod = String(m.codigo).trim();
              const qtd = parseFloat(m.saldo_fisico) || 0;
              map.set(cod, {
                id: m.id || m.codigo,
                codigo: m.codigo,
                descricao: m.nome,
                unidade: m.unidade || 'UN',
                quantidade: qtd,
                quantity: qtd,
                saldo_bimer: parseFloat(m.saldo_bimer) || 0,
                localizacao: m.localizacao || '',
                timestamp: new Date(m.updated_at || Date.now()).toLocaleString('pt-BR'),
                synced: true
              });
            });
            // Preserva contagens locais que ainda não subiram
            (prev || []).forEach(localItem => {
              const cod = String(localItem.codigo || '').trim();
              if (cod && !localItem.synced) map.set(cod, localItem);
            });
            const lista = Array.from(map.values());
            storageService.save(keys.ITEMS_MATERIAIS, lista);
            return lista;
          });
        } else {
          setItemsMateriais([]);
          storageService.save(keys.ITEMS_MATERIAIS, []);
        }
      })
      .catch(err => console.warn('Erro ao carregar contagem física de materiais do Supabase:', err));
  }, [recarregarTecnicos, keys.SYSTEM_STOCK, keys.ITEMS_APARELHOS, keys.ITEMS_MATERIAIS]);

  // Flash visual na tela
  const triggerFlash = (type = 'success') => {
    setScreenFlash({ active: true, type });
    setTimeout(() => {
      setScreenFlash({ active: false, type: 'success' });
    }, 350);
  };

  const showFeedbackMessage = (text, type = 'success') => {
    setFeedback({ show: true, text, type });
    setTimeout(() => {
      setFeedback({ show: false, text: '', type: 'success' });
    }, 3000);
  };

  // Salvar perfil do operador (atualiza no Supabase e no estado)
  const salvarConfiguracoesOperador = async (novasConfiguracoes) => {
    try {
      const perfilAtualizado = {
        ...operador,
        nome: novasConfiguracoes.operadorNome || operador.nome,
        filial_padrao: novasConfiguracoes.filialPadrao || operador.filial_padrao,
        estoques_ativos: novasConfiguracoes.regionaisAtivas || operador.estoques_ativos,
        sound_enabled: novasConfiguracoes.soundEnabled !== false
      };

      const salvo = await salvarPerfilOperador(perfilAtualizado);
      setOperador(salvo);
      setConfig(prev => ({
        ...prev,
        operadorNome: salvo.nome,
        filialPadrao: salvo.filial_padrao,
        regionaisAtivas: salvo.estoques_ativos,
        soundEnabled: salvo.sound_enabled
      }));

      showFeedbackMessage('Configurações salvas no Supabase com sucesso!', 'success');
      return true;
    } catch (err) {
      console.error('Erro ao salvar perfil do operador:', err);
      // Fallback local
      setConfig(prev => ({
        ...prev,
        ...novasConfiguracoes
      }));
      showFeedbackMessage('Configurações salvas localmente!', 'info');
      return false;
    }
  };

  const learnEan = (ean, desc) => {
    if (!ean || !desc) return;
    const cleanEan = String(ean).trim();
    const cleanDesc = String(desc).trim();
    if (!cleanEan || !cleanDesc) return;
    setLookupDB(prev => ({ ...prev, [cleanEan]: cleanDesc }));
  };

  const linkEanToMaterial = (ean, codigoBimer, nomeMaterial) => {
    if (!ean || !codigoBimer) return;
    const cleanEan = String(ean).trim();
    learnEan(cleanEan, nomeMaterial);

    setMateriaisCatalog(prev => {
      const atualizados = prev.map(m => {
        if (String(m.codigo).trim() === String(codigoBimer).trim()) {
          return { ...m, ean: cleanEan };
        }
        return m;
      });
      try {
        localStorage.setItem('logicore_materiais_saldo_positivo', JSON.stringify(atualizados));
      } catch (e) {
        console.warn('Erro ao atualizar cache local de materiais');
      }
      return atualizados;
    });

    // Atualizar no Supabase em segundo plano
    supabase
      .from('materiais')
      .update({ ean: cleanEan, updated_at: new Date().toISOString() })
      .eq('codigo', String(codigoBimer).trim())
      .then(({ error }) => {
        if (error) console.warn('Erro ao vincular EAN no Supabase:', error);
      });

    showFeedbackMessage(`Código de barras vinculado ao item ${codigoBimer}!`, 'success');
  };

  const getItemCountedStats = (codigoOuEan, nomeOuDesc) => {
    if (!codigoOuEan && !nomeOuDesc) return { totalContado: 0, totalCounted: 0, contagens: 0, isCounted: false, historico: [] };
    const codeStr = String(codigoOuEan || '').trim().toLowerCase();
    const descStr = String(nomeOuDesc || '').trim().toLowerCase();

    const matches = (itemsMateriais || []).filter(item => {
      const itemCod = String(item.codigo || '').trim().toLowerCase();
      const itemDesc = String(item.descricao || item.nome || '').trim().toLowerCase();
      const itemEan = String(item.ean || '').trim().toLowerCase();
      return (codeStr && (itemCod === codeStr || itemEan === codeStr)) ||
             (descStr && itemDesc && itemDesc === descStr);
    });

    const totalContado = matches.reduce((acc, it) => acc + (parseFloat(it.quantidade !== undefined ? it.quantidade : it.quantity) || 0), 0);
    return {
      totalContado,
      totalCounted: totalContado,
      contagens: matches.length,
      countRecords: matches.length,
      isCounted: matches.length > 0 && totalContado > 0,
      historico: matches
    };
  };

  // Verificação síncrona local de duplicidade para Aparelhos
  const checkAparelhoDuplicado = useCallback((etiqueta, serie, idAtual = null) => {
    const cleanEtiq = String(etiqueta || '').trim().toUpperCase();
    const cleanSerie = String(serie || '').trim().toUpperCase();

    if (!cleanEtiq && !cleanSerie) return null;

    // 1. Procurar na lista de aparelhos contados localmente
    const encontradoLocal = (itemsAparelhos || []).find(item => {
      if (idAtual && (item.id === idAtual || item.etiqueta === idAtual)) return false;
      const itemEtiq = String(item.etiqueta || item.patrimonio || '').trim().toUpperCase();
      const itemSerie = String(item.serie || item.numero_serie || '').trim().toUpperCase();

      if (cleanEtiq && itemEtiq && itemEtiq === cleanEtiq) return true;
      if (cleanSerie && itemSerie && itemSerie === cleanSerie) return true;
      return false;
    });

    if (encontradoLocal) {
      const matchEtiq = cleanEtiq && String(encontradoLocal.etiqueta || encontradoLocal.patrimonio || '').trim().toUpperCase() === cleanEtiq;
      return {
        duplicado: true,
        origem: 'local',
        campo: matchEtiq ? 'etiqueta' : 'serie',
        valor: matchEtiq ? cleanEtiq : cleanSerie,
        item: encontradoLocal,
        mensagem: matchEtiq 
          ? `QR Code ${cleanEtiq} já foi bipado nesta contagem! (Modelo: ${encontradoLocal.modelo || encontradoLocal.materialModelo || 'Aparelho'})`
          : `Número de Série ${cleanSerie} já foi bipado nesta contagem! (Modelo: ${encontradoLocal.modelo || encontradoLocal.materialModelo || 'Aparelho'})`
      };
    }

    // 2. Procurar no histórico de bipados (scannedHistory)
    if (cleanEtiq && scannedHistory?.patrimonios?.[cleanEtiq]) {
      return {
        duplicado: true,
        origem: 'historico',
        campo: 'etiqueta',
        valor: cleanEtiq,
        mensagem: `Patrimônio ${cleanEtiq} já consta no histórico de itens bipados!`
      };
    }

    if (cleanSerie && scannedHistory?.series?.[cleanSerie]) {
      return {
        duplicado: true,
        origem: 'historico',
        campo: 'serie',
        valor: cleanSerie,
        mensagem: `Série ${cleanSerie} já consta no histórico de itens bipados!`
      };
    }

    return null;
  }, [itemsAparelhos, scannedHistory]);

  // Verificação assíncrona no banco de dados (Supabase)
  const checkAparelhoNoBanco = useCallback(async (etiqueta, serie, idAtual = null) => {
    const cleanEtiq = String(etiqueta || '').trim();
    const cleanSerie = String(serie || '').trim();

    if (!cleanEtiq && !cleanSerie) return null;

    // Primeiro faz a checagem local rápida
    const localDup = checkAparelhoDuplicado(cleanEtiq, cleanSerie, idAtual);
    if (localDup) return localDup;

    // Se estiver online, consulta a tabela 'aparelhos' no Supabase
    if (navigator.onLine) {
      try {
        let query = supabase
          .from('aparelhos')
          .select('id, etiqueta, numero_serie, material_modelo, contado, updated_at, estoque_cis')
          .eq('contado', true);

        if (cleanEtiq && cleanSerie) {
          query = query.or(`etiqueta.eq.${cleanEtiq},numero_serie.eq.${cleanSerie}`);
        } else if (cleanEtiq) {
          query = query.eq('etiqueta', cleanEtiq);
        } else {
          query = query.eq('numero_serie', cleanSerie);
        }

        const { data, error } = await query.limit(1);
        if (!error && Array.isArray(data) && data.length > 0) {
          const jaNoBanco = data[0];
          const matchEtiq = cleanEtiq && String(jaNoBanco.etiqueta || '').trim().toUpperCase() === cleanEtiq.toUpperCase();
          return {
            duplicado: true,
            origem: 'banco',
            campo: matchEtiq ? 'etiqueta' : 'serie',
            valor: matchEtiq ? cleanEtiq : cleanSerie,
            item: jaNoBanco,
            mensagem: matchEtiq
              ? `QR Code ${cleanEtiq} já consta no BANCO DE DADOS como já contado! (${jaNoBanco.material_modelo || 'Aparelho'})`
              : `Série ${cleanSerie} já consta no BANCO DE DADOS como já contada! (${jaNoBanco.material_modelo || 'Aparelho'})`
          };
        }
      } catch (err) {
        console.warn('Erro ao checar duplicidade no banco:', err);
      }
    }

    return null;
  }, [checkAparelhoDuplicado]);

  // Salvar item contado (Aparelho ou Material)
  const saveItem = async (itemData, isEdit = false) => {
    // 0. Bloqueio rigoroso de duplicidade para Aparelhos (Local e Banco)
    if (mode === 'aparelhos' && !isEdit) {
      const dupLocal = checkAparelhoDuplicado(itemData.etiqueta, itemData.serie);
      if (dupLocal) {
        playWarning();
        triggerFlash('warning');
        setDuplicateAlert({
          title: '⚠️ APARELHO JÁ BIPADO ANTERIORMENTE',
          desc: dupLocal.mensagem
        });
        showFeedbackMessage(dupLocal.mensagem, 'warning');
        return { success: false, duplicate: true, details: dupLocal };
      }

      const dupBanco = await checkAparelhoNoBanco(itemData.etiqueta, itemData.serie);
      if (dupBanco) {
        playWarning();
        triggerFlash('warning');
        setDuplicateAlert({
          title: '⚠️ JÁ REGISTRADO NO BANCO DE DADOS',
          desc: dupBanco.mensagem
        });
        showFeedbackMessage(dupBanco.mensagem, 'warning');
        return { success: false, duplicate: true, details: dupBanco };
      }
    }

    const inputQty = parseFloat(itemData.quantidade !== undefined ? itemData.quantidade : itemData.quantity) || 1;

    // 1. Somatório inteligente para materiais já contados
    if (mode === 'materiais' && !isEdit && itemData.codigo) {
      const codigoLimpo = String(itemData.codigo).trim().toLowerCase();
      const itemExistenteIndex = (itemsMateriais || []).findIndex(
        i => String(i.codigo || '').trim().toLowerCase() === codigoLimpo
      );

      if (itemExistenteIndex !== -1) {
        const itemExistente = itemsMateriais[itemExistenteIndex];
        const qtdExistente = parseFloat(itemExistente.quantidade !== undefined ? itemExistente.quantidade : itemExistente.quantity) || 0;
        const newTotal = qtdExistente + inputQty;

        const updatedItem = {
          ...itemExistente,
          quantidade: newTotal,
          quantity: newTotal,
          timestamp: new Date().toLocaleString('pt-BR'),
          synced: true
        };

        setItemsMateriais(prev => {
          const list = [...(prev || [])];
          list[itemExistenteIndex] = updatedItem;
          return list;
        });

        setEditingItem(null);
        setDuplicateAlert(null);
        showFeedbackMessage(`➕ Somado! Total acumulado: ${newTotal} ${itemData.unidade || 'UN'}`, 'info');

        // Atualizar saldo físico no Supabase
        if (navigator.onLine && itemData.codigo) {
          supabase
            .from('materiais')
            .update({ saldo_fisico: newTotal, updated_at: new Date().toISOString() })
            .eq('codigo', String(itemData.codigo).trim())
            .then(({ error }) => {
              if (error) console.warn('Erro ao atualizar saldo no Supabase:', error);
            });
        }
        return { success: true };
      }
    }

    // 2. Registro de novo item
    const newItem = {
      id: isEdit ? editingItem.id : Date.now().toString(),
      timestamp: isEdit ? editingItem.timestamp : new Date().toLocaleString('pt-BR'),
      synced: true,
      mode: mode,
      ...itemData,
      quantidade: inputQty,
      quantity: inputQty
    };

    const patKey = (newItem.patrimonio || newItem.etiqueta || '').toUpperCase().trim();
    if (patKey) {
      setScannedHistory(prev => ({
        ...(prev || {}),
        patrimonios: { ...((prev && prev.patrimonios) || {}), [patKey]: true }
      }));
    }
    if (newItem.serie) {
      setScannedHistory(prev => ({
        ...(prev || {}),
        series: { ...((prev && prev.series) || {}), [newItem.serie.toUpperCase().trim()]: true }
      }));
    }

    if (mode === 'aparelhos') {
      if (newItem.ean && newItem.modelo) learnEan(newItem.ean, newItem.modelo);
      setItemsAparelhos(prev => {
        const list = prev || [];
        if (isEdit) return list.map(i => i.id === newItem.id ? newItem : i);
        return [newItem, ...list];
      });

      // Upsert no Supabase
      if (navigator.onLine && (newItem.patrimonio || newItem.etiqueta)) {
        supabase
          .from('aparelhos')
          .upsert([{
            etiqueta: String(newItem.patrimonio || newItem.etiqueta).trim(),
            numero_serie: newItem.serie || null,
            material_modelo: newItem.modelo || newItem.materialModelo || 'Não informado',
            categoria: newItem.categoria || null,
            tipo: newItem.tipo || 'Outro',
            estado: newItem.estado || 'Novo',
            estoque_cis: newItem.estoque || operador?.filial_padrao || 'Sul - Aparelhos',
            status_divergencia: newItem.statusDivergencia || 'ok',
            contado: true,
            updated_at: new Date().toISOString()
          }], { onConflict: 'etiqueta' })
          .then(({ error }) => {
            if (error) console.warn('Erro ao registrar aparelho no Supabase:', error);
          });
      }
    } else {
      if (newItem.codigo && newItem.descricao) learnEan(newItem.codigo, newItem.descricao);
      setItemsMateriais(prev => {
        const list = prev || [];
        if (isEdit) return list.map(i => i.id === newItem.id ? newItem : i);
        return [newItem, ...list];
      });

      // Atualizar saldo físico no Supabase
      if (navigator.onLine && newItem.codigo) {
        supabase
          .from('materiais')
          .update({ 
            saldo_fisico: inputQty, 
            updated_at: new Date().toISOString() 
          })
          .eq('codigo', String(newItem.codigo).trim())
          .then(({ error }) => {
            if (error) console.warn('Erro ao registrar contagem física no Supabase:', error);
          });
      }
    }

    setEditingItem(null);
    setDuplicateAlert(null);
    showFeedbackMessage(isEdit ? 'Item atualizado!' : 'Item registrado com sucesso!');
  };

  const syncPending = async () => {
    if (!navigator.onLine) {
      showFeedbackMessage('Sem conexão à internet no momento.', 'warning');
      return;
    }
    const allPending = (currentItems || []).filter(i => !i.synced);
    if (allPending.length === 0) {
      showFeedbackMessage('Todos os itens já estão sincronizados no Supabase!', 'info');
      return;
    }

    try {
      if (mode === 'aparelhos') {
        const payload = allPending.map(a => ({
          etiqueta: String(a.etiqueta || a.patrimonio).trim(),
          numero_serie: a.serie || null,
          material_modelo: a.modelo || a.materialModelo || 'Não informado',
          categoria: a.categoria || null,
          tipo: a.tipo || 'Outro',
          estado: a.estado || 'Novo',
          estoque_cis: a.estoque || operador.filial_padrao,
          status_divergencia: a.statusDivergencia || 'ok',
          updated_at: new Date().toISOString()
        }));
        await supabase.from('aparelhos').upsert(payload, { onConflict: 'etiqueta' });
        setItemsAparelhos(prev => (prev || []).map(i => ({ ...i, synced: true })));
      } else {
        for (const it of allPending) {
          if (it.codigo) {
            await supabase
              .from('materiais')
              .update({ 
                saldo_fisico: parseFloat(it.quantidade !== undefined ? it.quantidade : it.quantity) || 1, 
                updated_at: new Date().toISOString() 
              })
              .eq('codigo', String(it.codigo).trim());
          }
        }
        setItemsMateriais(prev => (prev || []).map(i => ({ ...i, synced: true })));
      }
      showFeedbackMessage(`✓ ${allPending.length} itens sincronizados no Supabase!`, 'success');
    } catch (e) {
      console.error('Erro ao sincronizar pendentes:', e);
      showFeedbackMessage('Erro ao sincronizar com o Supabase.', 'warning');
    }
  };

  const removeItem = (id) => {
    if (mode === 'aparelhos') {
      setItemsAparelhos(prev => (prev || []).filter(i => i.id !== id));
    } else {
      setItemsMateriais(prev => (prev || []).filter(i => i.id !== id));
    }
    showFeedbackMessage('Item removido do inventário');
  };

  const updateQuantity = (id, newQuantity) => {
    const qty = parseFloat(newQuantity);
    if (isNaN(qty) || qty <= 0) return;

    const updateFn = prev => (prev || []).map(item => {
      if (item.id === id) {
        return { ...item, quantidade: qty, timestamp: new Date().toLocaleString('pt-BR') };
      }
      return item;
    });

    if (mode === 'aparelhos') setItemsAparelhos(updateFn);
    else setItemsMateriais(updateFn);
  };

  const clearCurrentList = () => {
    const nomeModo = mode === 'aparelhos' ? 'Aparelhos' : 'Materiais';
    if (window.confirm(`Tem certeza que deseja zerar a contagem física de ${nomeModo} para iniciar do zero?`)) {
      if (mode === 'aparelhos') {
        setItemsAparelhos([]);
        storageService.save(keys.ITEMS_APARELHOS, []);
        if (navigator.onLine) {
          supabase
            .from('aparelhos')
            .update({ contado: false, updated_at: new Date().toISOString() })
            .eq('contado', true)
            .then(({ error }) => {
              if (error) console.warn('Erro ao zerar contagem de aparelhos no Supabase:', error);
            });
        }
      } else {
        setItemsMateriais([]);
        storageService.save(keys.ITEMS_MATERIAIS, []);
        if (navigator.onLine) {
          supabase
            .from('materiais')
            .update({ saldo_fisico: 0, updated_at: new Date().toISOString() })
            .gt('saldo_fisico', 0)
            .then(({ error }) => {
              if (error) console.warn('Erro ao zerar contagem de materiais no Supabase:', error);
            });
        }
      }
      setEditingItem(null);
      showFeedbackMessage(`Contagem de ${nomeModo} zerada com sucesso! Pronto para nova contagem.`, 'success');
    }
  };

  return (
    <InventoryContext.Provider value={{
      mode,
      setMode,
      items: currentItems || [],
      allAparelhos: itemsAparelhos || [],
      allMateriais: itemsMateriais || [],
      itemsAparelhos: itemsAparelhos || [],
      itemsMateriais: itemsMateriais || [],
      lookupDB: lookupDB || {},
      systemStock: systemStock || {},
      materiaisCatalog: materiaisCatalog || [],
      scannedHistory: scannedHistory || {},
      config,
      setConfig,
      operador,
      setOperador,
      tecnicos,
      carregandoTecnicos,
      recarregarTecnicos,
      estoquesDisponiveis,
      salvarConfiguracoesOperador,
      feedback,
      duplicateAlert,
      setDuplicateAlert,
      isOnline,
      editingItem,
      setEditingItem,
      screenFlash,
      triggerFlash,
      saveItem,
      removeItem,
      updateQuantity,
      clearCurrentList,
      syncPending,
      showFeedbackMessage,
      showFeedback: showFeedbackMessage,
      playBeep,
      playDoubleBeep,
      playWarning,
      learnEan,
      linkEanToMaterial,
      getItemCountedStats,
      checkAparelhoDuplicado,
      checkAparelhoNoBanco
    }}>
      {children}
    </InventoryContext.Provider>
  );
};

export const useInventory = () => useContext(InventoryContext);
