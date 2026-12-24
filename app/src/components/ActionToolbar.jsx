import React from 'react';
import { useInventory } from '../context/InventoryContext';

export const ActionToolbar = () => {
  const { mode, items, clearCurrentList, syncPending, showFeedbackMessage } = useInventory();

  const currentItems = items || [];

  const exportCSV = () => {
    if (currentItems.length === 0) {
      alert('A lista está vazia para exportar.');
      return;
    }

    let csvContent = '\uFEFF'; // UTF-8 BOM
    if (mode === 'aparelhos') {
      csvContent += 'Patrimonio;Modelo;NumeroSerie;EAN;Observacao;Quantidade;DataHora\n';
      currentItems.forEach(it => {
        csvContent += `"${it.patrimonio || ''}";"${it.modelo || ''}";"${it.serie || ''}";"${it.ean || ''}";"${it.obs || ''}";${it.quantity || 1};"${it.timestamp || ''}"\n`;
      });
    } else {
      csvContent += 'Codigo;Descricao;Unidade;Localizacao;Quantidade;Observacao;DataHora\n';
      currentItems.forEach(it => {
        csvContent += `"${it.codigo || ''}";"${it.descricao || ''}";"${it.unidade || ''}";"${it.localizacao || ''}";${it.quantity || 1};"${it.obs || ''}";"${it.timestamp || ''}"\n`;
      });
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `inventario_${mode}_${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showFeedbackMessage('Arquivo CSV exportado com sucesso!');
  };

  const exportExcel = async () => {
    if (currentItems.length === 0) {
      alert('A lista está vazia para exportar.');
      return;
    }

    try {
      const XLSX = await import('xlsx');
      let dataParaExcel = [];

      if (mode === 'aparelhos') {
        dataParaExcel = currentItems.map((it, idx) => ({
          'Item': idx + 1,
          'QR Code / Patrimônio': it.patrimonio || it.etiqueta || '',
          'Modelo': it.modelo || it.materialModelo || '',
          'Número de Série': it.serie || it.numero_serie || '',
          'Código EAN': it.ean || '',
          'Tipo': it.tipo || '',
          'Estado': it.estado || '',
          'Estoque CIS': it.estoqueCis || it.estoque || '',
          'Divergência': it.statusDivergencia || 'ok',
          'Observações': it.obs || it.observacoes || '',
          'Qtd': it.quantity || 1,
          'Data / Hora da Contagem': it.timestamp || ''
        }));
      } else {
        dataParaExcel = currentItems.map((it, idx) => ({
          'Item': idx + 1,
          'Código ERP': it.codigo || '',
          'Descrição do Material': it.descricao || it.nome || '',
          'Unidade': it.unidade || 'UN',
          'Localização / Prateleira': it.localizacao || '',
          'Qtd Contada (Físico)': it.quantity || it.quantidade || 1,
          'Saldo Sistema (Bimer)': it.saldoSistema !== null && it.saldoSistema !== undefined ? it.saldoSistema : (it.saldo_bimer || ''),
          'Fornecedor': it.fornecedor || '',
          'Observações': it.obs || '',
          'Data / Hora': it.timestamp || ''
        }));
      }

      const worksheet = XLSX.utils.json_to_sheet(dataParaExcel);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, mode === 'aparelhos' ? 'Aparelhos Contados' : 'Materiais Contados');

      const fileName = `inventario_${mode}_${new Date().toISOString().slice(0,10)}.xlsx`;
      XLSX.writeFile(workbook, fileName);
      showFeedbackMessage('Planilha Excel (.xlsx) baixada com sucesso!');
    } catch (err) {
      console.error('Erro ao gerar Excel:', err);
      // Fallback para CSV se der algum erro
      exportCSV();
    }
  };

  const copyToClipboard = () => {
    if (currentItems.length === 0) {
      alert('A lista está vazia para copiar.');
      return;
    }

    let text = `INVENTÁRIO ${mode.toUpperCase()}\n------------------------\n`;
    currentItems.forEach((it, idx) => {
      text += `${idx + 1}. Qtd: ${it.quantity || 1}\n`;
      if (mode === 'aparelhos') {
        if (it.patrimonio) text += `   Patrimônio: ${it.patrimonio}\n`;
        if (it.modelo) text += `   Modelo: ${it.modelo}\n`;
        if (it.serie) text += `   Série: ${it.serie}\n`;
        if (it.ean) text += `   EAN: ${it.ean}\n`;
      } else {
        if (it.codigo) text += `   Código: ${it.codigo}\n`;
        if (it.descricao) text += `   Descrição: ${it.descricao}\n`;
        if (it.unidade) text += `   Un: ${it.unidade}\n`;
        if (it.localizacao) text += `   Local: ${it.localizacao}\n`;
      }
      if (it.obs) text += `   Obs: ${it.obs}\n`;
      text += '\n';
    });

    navigator.clipboard.writeText(text).then(() => {
      showFeedbackMessage('Copiado para a área de transferência!');
    }).catch(() => {
      alert('Não foi possível copiar automaticamente.');
    });
  };

  return (
    <div className="bottom-action-toolbar">
      <button 
        type="button"
        className="btn-toolbar primary" 
        onClick={exportExcel} 
        title="Baixar planilha Excel (.xlsx) com todos os itens contados"
      >
        <i className="fa-solid fa-file-excel"></i>
        <span>Baixar Excel (.xlsx)</span>
      </button>

      <button 
        type="button"
        className="btn-toolbar" 
        onClick={exportCSV} 
        title="Baixar arquivo de texto CSV"
      >
        <i className="fa-solid fa-file-csv"></i>
        <span>CSV</span>
      </button>

      <button 
        type="button"
        className="btn-toolbar" 
        onClick={copyToClipboard}
      >
        <i className="fa-solid fa-copy"></i>
        <span>Copiar</span>
      </button>

      <button 
        type="button"
        className="btn-toolbar" 
        onClick={syncPending} 
        title="Enviar pendentes para o Supabase"
      >
        <i className="fa-solid fa-cloud-arrow-up"></i>
        <span>Sincronizar</span>
      </button>

      <button 
        type="button"
        className="btn-toolbar danger" 
        onClick={clearCurrentList} 
        title="Limpar todos os itens contados deste modo"
      >
        <i className="fa-solid fa-trash-can"></i>
      </button>
    </div>
  );
};