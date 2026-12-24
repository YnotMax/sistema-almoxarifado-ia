import React, { useState } from 'react';
import { useInventory } from '../context/InventoryContext';
import { 
  sincronizarMateriaisNoSupabase, 
  sincronizarAparelhosNoSupabase, 
  sincronizarCisEstoques 
} from '../services/supabaseClient';
import { activityLogService } from '../services/activityLogService';

/**
 * UploadPlanilhas - Carga Diária das Planilhas do Bimer e CIS
 * Versão conectada ao Supabase Oficial (projeto almoxarifado-demo):
 * 1. Dynamic Import do XLSX (reduz bundle inicial em ~400KB)
 * 2. Parser resiliente a deslocamento de colunas e cabeçalhos variáveis
 * 3. Sincronização direta na nuvem do Supabase com barra de progresso em tempo real
 */
export const UploadPlanilhas = () => {
  const { setMateriaisCatalog, showFeedback } = useInventory();
  const [bimerStatus, setBimerStatus] = useState({ 
    carregando: false, 
    total: null, 
    saldoPositivo: null, 
    data: null, 
    sincronizandoSupabase: false,
    progressoSupabase: 0, 
    syncSucesso: false,
    erroSupabase: null 
  });

  const [cisStatus, setCisStatus] = useState({ 
    carregando: false, 
    total: null, 
    totalSC: null, 
    data: null, 
    sincronizandoSupabase: false,
    progressoSupabase: 0, 
    syncSucesso: false,
    erroSupabase: null 
  });

  // Parser dinâmico de cabeçalho Bimer
  const mapearColunasBimer = (cabecalho) => {
    const norm = (val) => String(val || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    
    const mapa = {
      nome: -1,
      codigo: -1,
      ean: -1,
      unidade: -1,
      quantidade: -1,
      grupo: -1,
      familia: -1,
      empresa: -1
    };

    cabecalho.forEach((col, idx) => {
      const t = norm(col);
      if (t.includes('nome do produto') || t === 'produto' || t === 'descricao') mapa.nome = idx;
      else if (t.includes('ean') || t.includes('barras')) mapa.ean = idx;
      else if (t === 'codigo' || t === 'cod.' || t === 'cod' || t.startsWith('codigo')) mapa.codigo = idx;
      else if (t === 'unidade' || t === 'un') mapa.unidade = idx;
      else if (t.includes('qt. estoque (empresa)') || t.includes('qt. estoque') || t.includes('saldo') || t === 'quantidade' || t === 'qtd' || t === 'estoque') {
        if (mapa.quantidade === -1 || t.includes('qt. estoque (empresa)')) {
          mapa.quantidade = idx;
        }
      }
      else if (t.includes('grupo')) mapa.grupo = idx;
      else if (t.includes('familia')) mapa.familia = idx;
      else if (t.includes('empresa') || t.includes('fornecedor principal')) mapa.empresa = idx;
    });

    // Fallbacks seguros para planilhas padrão do Bimer
    if (mapa.nome === -1) mapa.nome = 0;
    if (mapa.codigo === -1) mapa.codigo = 3;
    if (mapa.unidade === -1) mapa.unidade = 6;
    if (mapa.quantidade === -1) mapa.quantidade = 10;

    return mapa;
  };

  const processarArquivoBimer = async (file) => {
    setBimerStatus(prev => ({ ...prev, carregando: true, erroSupabase: null, syncSucesso: false }));
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const XLSX = await import('xlsx');
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });

        if (!rows || rows.length < 2) {
          alert('Arquivo Excel do Bimer vazio ou sem dados suficientes.');
          setBimerStatus(prev => ({ ...prev, carregando: false }));
          return;
        }

        // Localizar a linha de cabeçalho
        let headerRowIndex = 0;
        for (let i = 0; i < Math.min(rows.length, 10); i++) {
          const rowStr = (rows[i] || []).join(' ').toLowerCase();
          if (rowStr.includes('produto') || rowStr.includes('codigo') || rowStr.includes('quantidade')) {
            headerRowIndex = i;
            break;
          }
        }

        const cols = mapearColunasBimer(rows[headerRowIndex] || []);
        const catalogo = [];
        let comSaldo = 0;

        for (let i = headerRowIndex + 1; i < rows.length; i++) {
          const r = rows[i];
          if (!r || !r[cols.nome] || !r[cols.codigo]) continue;

          const nome = String(r[cols.nome] || '').trim();
          const codigo = String(r[cols.codigo] || '').trim();
          const ean = cols.ean >= 0 && r[cols.ean] ? String(r[cols.ean]).trim() : '';
          const unidade = cols.unidade >= 0 && r[cols.unidade] ? String(r[cols.unidade]).trim() : 'UN';
          const grupo = cols.grupo >= 0 && r[cols.grupo] ? String(r[cols.grupo]).trim() : '';
          const familia = cols.familia >= 0 && r[cols.familia] ? String(r[cols.familia]).trim() : '';
          const empresa = cols.empresa >= 0 && r[cols.empresa] ? String(r[cols.empresa]).trim() : 'TECHCLIMA SUL';

          let saldo = 0;
          if (cols.quantidade >= 0 && r[cols.quantidade] !== undefined && r[cols.quantidade] !== null) {
            const parsed = parseFloat(String(r[cols.quantidade]).replace(',', '.'));
            saldo = isNaN(parsed) ? 0 : parsed;
          }

          if (saldo > 0) comSaldo++;

          catalogo.push({
            codigo,
            nome,
            unidade,
            ean,
            saldo_bimer: saldo,
            grupo,
            familia,
            empresa
          });
        }

        // 1. Atualiza memória RAM imediatamente para o operador
        if (setMateriaisCatalog) {
          setMateriaisCatalog(catalogo);
        }

        try {
          const comSaldoCompacto = catalogo.filter(c => c.saldo_bimer > 0);
          localStorage.setItem('logicore_materiais_saldo_positivo', JSON.stringify(comSaldoCompacto));
          localStorage.setItem('logicore_materiais_total', catalogo.length.toString());
        } catch (storageErr) {
          console.warn('LocalStorage quota, mantendo na memória RAM');
        }

        setBimerStatus(prev => ({
          ...prev,
          carregando: false,
          total: catalogo.length,
          saldoPositivo: comSaldo,
          data: new Date().toLocaleTimeString('pt-BR'),
          sincronizandoSupabase: true,
          progressoSupabase: 5
        }));

        if (showFeedback) {
          showFeedback(`Bimer carregado: ${catalogo.length} itens. Sincronizando com Supabase...`, 'info');
        }

        // 2. Sincronização em segundo plano diretamente no Supabase Oficial
        try {
          await sincronizarMateriaisNoSupabase(catalogo, (progresso) => {
            setBimerStatus(prev => ({ ...prev, progressoSupabase: progresso }));
          });

          setBimerStatus(prev => ({
            ...prev,
            sincronizandoSupabase: false,
            syncSucesso: true,
            progressoSupabase: 100
          }));

          if (showFeedback) {
            showFeedback(`✓ Base do Bimer 100% sincronizada no Supabase!`, 'success');
          }

          activityLogService.registrar({
            tipo: 'carga_planilha',
            titulo: 'Carga Planilha Bimer (Materiais)',
            detalhes: `${catalogo.length} itens sincronizados (${comSaldo} com saldo positivo em Filial Sul)`
          });
        } catch (syncErr) {
          console.error('Erro na sincronização Supabase:', syncErr);
          setBimerStatus(prev => ({
            ...prev,
            sincronizandoSupabase: false,
            erroSupabase: 'Erro ao enviar para o Supabase (dados salvos localmente)'
          }));
        }

      } catch (err) {
        console.error('Erro ao ler Excel do Bimer:', err);
        alert('Erro ao processar o arquivo do Bimer. Verifique o formato.');
        setBimerStatus(prev => ({ ...prev, carregando: false }));
      }
    };

    reader.readAsArrayBuffer(file);
  };

  const processarArquivoCIS = async (file) => {
    setCisStatus(prev => ({ ...prev, carregando: true, erroSupabase: null, syncSucesso: false }));
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const XLSX = await import('xlsx');
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });

        if (!rows || rows.length < 2) {
          alert('Arquivo Excel do CIS vazio ou sem dados suficientes.');
          setCisStatus(prev => ({ ...prev, carregando: false }));
          return;
        }

        const catalogoAparelhos = [];
        let totalSC = 0;

        // Detectar se é a planilha detalhada individual (com QR Code/UltimaEtiqueta) ou resumo
        const headerRow = rows[0] || [];
        const colMap = {};
        headerRow.forEach((col, idx) => {
          if (col) colMap[String(col).trim()] = idx;
        });

        const isDetalhadoAparelhos = 'UltimaEtiqueta' in colMap || 'NumeroSerie' in colMap;

        if (isDetalhadoAparelhos) {
          for (let i = 1; i < rows.length; i++) {
            const r = rows[i];
            if (!r || !r.some(v => v !== null && v !== undefined && v !== '')) continue;

            const etiq = colMap['UltimaEtiqueta'] !== undefined && r[colMap['UltimaEtiqueta']] 
              ? String(r[colMap['UltimaEtiqueta']]).trim() : '';
            if (!etiq || etiq.toLowerCase() === 'none') continue;

            const cod = colMap['Codigo'] !== undefined && r[colMap['Codigo']] ? String(r[colMap['Codigo']]).trim() : '';
            const material = colMap['Material'] !== undefined && r[colMap['Material']] ? String(r[colMap['Material']]).trim() : '';
            const tipo = colMap['Tipo'] !== undefined && r[colMap['Tipo']] ? String(r[colMap['Tipo']]).trim() : 'Outro';
            const categoria = colMap['Categoria'] !== undefined && r[colMap['Categoria']] ? String(r[colMap['Categoria']]).trim() : '';
            const estado = colMap['Estado'] !== undefined && r[colMap['Estado']] ? String(r[colMap['Estado']]).trim() : 'Novo';
            const serie = colMap['NumeroSerie'] !== undefined && r[colMap['NumeroSerie']] ? String(r[colMap['NumeroSerie']]).trim() : '';
            const estoque = colMap['Estoque'] !== undefined && r[colMap['Estoque']] ? String(r[colMap['Estoque']]).trim() : 'Sul - Aparelhos';
            const localizacao = colMap['Localizacao'] !== undefined && r[colMap['Localizacao']] ? String(r[colMap['Localizacao']]).trim() : 'Galpão Filial Sul';
            const proprietario = colMap['Proprietario'] !== undefined && r[colMap['Proprietario']] ? String(r[colMap['Proprietario']]).trim() : 'TechClima Logística — Filial Sul';

            const isSC = estoque.toUpperCase().includes('SC');
            if (isSC) totalSC++;

            catalogoAparelhos.push({
              etiqueta: etiq,
              codigo_aparelho: cod,
              material_modelo: material,
              tipo,
              categoria,
              estado,
              numero_serie: serie,
              estoque_cis: estoque,
              localizacao_fisica: localizacao,
              proprietario,
              is_filial_sul: isSC
            });
          }

          try {
            localStorage.setItem('logicore_aparelhos_filial_sul', JSON.stringify(catalogoAparelhos));
          } catch (storageErr) {
            console.warn('Storage quota aparelhos');
          }

          setCisStatus(prev => ({
            ...prev,
            carregando: false,
            total: catalogoAparelhos.length,
            totalSC,
            data: new Date().toLocaleTimeString('pt-BR'),
            sincronizandoSupabase: true,
            progressoSupabase: 10
          }));

          if (showFeedback) {
            showFeedback(`CIS Detalhado: ${catalogoAparelhos.length} aparelhos lidos (${totalSC} em SC). Sincronizando com Supabase...`, 'info');
          }

          try {
            await sincronizarAparelhosNoSupabase(catalogoAparelhos, (progresso) => {
              setCisStatus(prev => ({ ...prev, progressoSupabase: progresso }));
            });

            setCisStatus(prev => ({
              ...prev,
              sincronizandoSupabase: false,
              syncSucesso: true,
              progressoSupabase: 100
            }));

            if (showFeedback) {
              showFeedback(`✓ ${catalogoAparelhos.length} aparelhos físicos salvos no Supabase!`, 'success');
            }

            activityLogService.registrar({
              tipo: 'carga_planilha',
              titulo: 'Carga Planilha CIS (Aparelhos Individuais)',
              detalhes: `${catalogoAparelhos.length} aparelhos físicos sincronizados (${totalSC} em SC)`
            });
          } catch (syncErr) {
            console.error('Erro sincronização Aparelhos Supabase:', syncErr);
            setCisStatus(prev => ({
              ...prev,
              sincronizandoSupabase: false,
              erroSupabase: 'Erro ao enviar para o Supabase (dados salvos localmente)'
            }));
          }

        } else {
          // Formato resumo de saldos agrupados
          for (let i = 1; i < rows.length; i++) {
            const r = rows[i];
            if (!r || !r[0] || !r[1]) continue;

            const estoque = String(r[0] || '').trim();
            const material = String(r[1] || '').trim();
            const tipo = r[2] ? String(r[2]).trim() : '';

            let emEstoque = 0;
            if (r[3] !== undefined && r[3] !== null) {
              const parsed = parseFloat(String(r[3]).replace(',', '.'));
              emEstoque = isNaN(parsed) ? 0 : parsed;
            }

            const isSC = estoque.toUpperCase().includes('SC');
            if (isSC) totalSC++;

            catalogoAparelhos.push({
              estoque,
              material_modelo: material,
              tipo,
              em_estoque: emEstoque,
              is_filial_sul: isSC
            });
          }

          try {
            const apenasSCeFilialLitoral = catalogoAparelhos.filter(a => a.is_filial_sul || a.estoque.includes('ST'));
            localStorage.setItem('logicore_aparelhos_filial_sul', JSON.stringify(apenasSCeFilialLitoral));
          } catch (storageErr) {
            console.warn('Storage quota aparelhos');
          }

          setCisStatus(prev => ({
            ...prev,
            carregando: false,
            total: catalogoAparelhos.length,
            totalSC,
            data: new Date().toLocaleTimeString('pt-BR'),
            sincronizandoSupabase: true,
            progressoSupabase: 10
          }));

          if (showFeedback) {
            showFeedback(`CIS carregado: ${catalogoAparelhos.length} registros (${totalSC} em SC). Sincronizando Supabase...`, 'info');
          }

          try {
            await sincronizarCisEstoques(catalogoAparelhos, (progresso) => {
              setCisStatus(prev => ({ ...prev, progressoSupabase: progresso }));
            });

            setCisStatus(prev => ({
              ...prev,
              sincronizandoSupabase: false,
              syncSucesso: true,
              progressoSupabase: 100
            }));

            if (showFeedback) {
              showFeedback(`✓ Base do CIS (${catalogoAparelhos.length} registros) sincronizada no Supabase!`, 'success');
            }

            activityLogService.registrar({
              tipo: 'carga_planilha',
              titulo: 'Carga Planilha CIS (Aparelhos)',
              detalhes: `${catalogoAparelhos.length} saldos de estoques sincronizados (${totalSC} em SC)`
            });
          } catch (syncErr) {
            console.error('Erro sincronização CIS Supabase:', syncErr);
            setCisStatus(prev => ({
              ...prev,
              sincronizandoSupabase: false,
              erroSupabase: 'Erro ao enviar para o Supabase (dados salvos localmente)'
            }));
          }
        }

      } catch (err) {
        console.error('Erro ao ler Excel do CIS:', err);
        alert('Erro ao processar o arquivo do CIS.');
        setCisStatus(prev => ({ ...prev, carregando: false }));
      }
    };

    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="upload-planilhas-container">
      <div className="upload-header">
        <div className="upload-header-title">
          <i className="fa-solid fa-cloud-arrow-up"></i>
          <div>
            <h3>Carga & Atualização Diária de Saldos (Supabase Oficial)</h3>
            <p>Arraste os arquivos .xlsx do Bimer e CIS para atualizar a base local e sincronizar diretamente com o banco PostgreSQL no Supabase.</p>
          </div>
        </div>
      </div>

      <div className="upload-cards-grid">
        {/* Card Bimer */}
        <div className="upload-dropzone-card bimer">
          <div className="dropzone-badge"><i className="fa-solid fa-box-archive"></i> ERP Bimer (Materiais)</div>
          <h4>Planilha de Saldo do Bimer</h4>
          <p className="dropzone-instrucao">Arquivo tipo: <code>14102026.xlsx</code> ou <code>SC FILIAL SUL [data].xlsx</code></p>
          
          <label className="dropzone-label">
            <input 
              type="file" 
              accept=".xlsx, .xls"
              onChange={e => e.target.files?.[0] && processarArquivoBimer(e.target.files[0])}
            />
            <div className="dropzone-content">
              <i className="fa-solid fa-file-excel drop-icon"></i>
              <span>{bimerStatus.carregando ? 'Processando linhas...' : 'Clique ou arraste a planilha do Bimer aqui'}</span>
            </div>
          </label>

          {bimerStatus.total !== null && (
            <div className="upload-resultado-sucesso">
              <i className="fa-solid fa-circle-check"></i>
              <div style={{ flex: 1 }}>
                <strong>{bimerStatus.total} itens processados</strong>
                <span>{bimerStatus.saldoPositivo} com saldo &gt; 0 em Filial Sul &bull; Atualizado às {bimerStatus.data}</span>
                
                {/* Barra de Progresso Supabase */}
                {bimerStatus.sincronizandoSupabase && (
                  <div style={{ marginTop: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#0284c7', fontWeight: 'bold' }}>
                      <span><i className="fa-solid fa-database"></i> Sincronizando com Supabase...</span>
                      <span>{bimerStatus.progressoSupabase}%</span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden', marginTop: '3px' }}>
                      <div style={{ width: `${bimerStatus.progressoSupabase}%`, height: '100%', background: '#0284c7', transition: 'width 0.2s' }}></div>
                    </div>
                  </div>
                )}

                {bimerStatus.syncSucesso && (
                  <div style={{ marginTop: '4px', fontSize: '11px', color: '#166534', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <i className="fa-solid fa-cloud-check"></i> Salvo na nuvem do Supabase!
                  </div>
                )}

                {bimerStatus.erroSupabase && (
                  <div style={{ marginTop: '4px', fontSize: '11px', color: '#dc2626' }}>
                    ⚠️ {bimerStatus.erroSupabase}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Card CIS */}
        <div className="upload-dropzone-card cis">
          <div className="dropzone-badge"><i className="fa-solid fa-tv"></i> Portal CIS (Aparelhos)</div>
          <h4>Planilha de Saldo do CIS</h4>
          <p className="dropzone-instrucao">Arquivo tipo: <code>cts.aparelho...xlsx</code> ou <code>cts.estoqueSaldo...xlsx</code></p>

          <label className="dropzone-label">
            <input 
              type="file" 
              accept=".xlsx, .xls"
              onChange={e => e.target.files?.[0] && processarArquivoCIS(e.target.files[0])}
            />
            <div className="dropzone-content">
              <i className="fa-solid fa-file-excel drop-icon"></i>
              <span>{cisStatus.carregando ? 'Processando registros...' : 'Clique ou arraste a planilha do CIS aqui'}</span>
            </div>
          </label>

          {cisStatus.total !== null && (
            <div className="upload-resultado-sucesso">
              <i className="fa-solid fa-circle-check"></i>
              <div style={{ flex: 1 }}>
                <strong>{cisStatus.total} registros lidos</strong>
                <span>{cisStatus.totalSC} modelos ativos em Sul - Aparelhos &bull; Atualizado às {cisStatus.data}</span>

                {/* Barra de Progresso Supabase */}
                {cisStatus.sincronizandoSupabase && (
                  <div style={{ marginTop: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#8b5cf6', fontWeight: 'bold' }}>
                      <span><i className="fa-solid fa-database"></i> Sincronizando com Supabase...</span>
                      <span>{cisStatus.progressoSupabase}%</span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden', marginTop: '3px' }}>
                      <div style={{ width: `${cisStatus.progressoSupabase}%`, height: '100%', background: '#8b5cf6', transition: 'width 0.2s' }}></div>
                    </div>
                  </div>
                )}

                {cisStatus.syncSucesso && (
                  <div style={{ marginTop: '4px', fontSize: '11px', color: '#166534', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <i className="fa-solid fa-cloud-check"></i> Salvo na nuvem do Supabase!
                  </div>
                )}

                {cisStatus.erroSupabase && (
                  <div style={{ marginTop: '4px', fontSize: '11px', color: '#dc2626' }}>
                    ⚠️ {cisStatus.erroSupabase}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="upload-aviso-dica">
        <i className="fa-solid fa-cloud"></i>
        <div>
          <strong>Banco de Dados Conectado:</strong>
          <p>Seu projeto Supabase (<code>seu-projeto-demo</code>) está ativo e configurado. Todas as planilhas carregadas aqui atualizam a tabela <code>public.materiais</code> e <code>public.aparelhos</code> em nuvem em tempo real.</p>
        </div>
      </div>
    </div>
  );
};
