/**
 * activityLogService - Serviço de Trilha de Auditoria & Diário de Bordo
 * Registra todas as operações executadas no almoxarifado (cargas de planilhas, 
 * requisições de técnicos, atendimentos Bimer/CIS, contagens de inventário e tarefas manuais)
 * com carimbo de data, hora e operador.
 */
import { supabase } from './supabaseClient';

const STORAGE_KEY = 'logicore_diario_atividades';

export const activityLogService = {
  /**
   * Registra uma nova atividade na linha do tempo
   * @param {Object} params
   * @param {string} params.tipo - 'carga_planilha' | 'requisicao_tecnico' | 'atendimento_erp' | 'inventario' | 'tarefa_manual'
   * @param {string} params.titulo - Resumo curto da ação (ex: "Atendimento Bimer: Técnico Israel")
   * @param {string} [params.detalhes] - Informações adicionais (ex: "4 itens baixados no sistema")
   * @param {string} [params.operador] - Nome do operador (padrão: "Tony Costa")
   */
  registrar: async ({ tipo = 'tarefa_manual', titulo, detalhes = '', operador = 'Tony Costa' }) => {
    if (!titulo) return null;

    const agora = new Date();
    const dataStr = agora.toISOString().split('T')[0]; // YYYY-MM-DD
    const horaStr = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const horaCurta = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const novoRegistro = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      tipo,
      titulo: titulo.trim(),
      detalhes: detalhes ? detalhes.trim() : '',
      operador: operador || 'Tony Costa',
      data: dataStr,
      hora: horaStr,
      horaCurta,
      timestamp: agora.toISOString()
    };

    // 1. Salva imediatamente no localStorage (Zero latência e offline-first)
    try {
      const salvas = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      const atualizadas = [novoRegistro, ...salvas].slice(0, 500); // mantém últimos 500 registros
      localStorage.setItem(STORAGE_KEY, JSON.stringify(atualizadas));
    } catch (err) {
      console.warn('Erro ao salvar atividade localmente:', err);
    }

    // 2. Persistência em nuvem no Supabase (se online)
    if (navigator.onLine && supabase) {
      try {
        supabase
          .from('log_atividades')
          .insert([{
            tipo: novoRegistro.tipo,
            titulo: novoRegistro.titulo,
            detalhes: novoRegistro.detalhes,
            operador: novoRegistro.operador,
            data_registro: novoRegistro.data,
            hora_registro: novoRegistro.horaCurta,
            created_at: novoRegistro.timestamp
          }])
          .then(({ error }) => {
            if (error && error.code !== '42P01') { // 42P01 é relation does not exist
              console.warn('Aviso ao sincronizar log no Supabase:', error.message);
            }
          })
          .catch(() => {});
      } catch (e) {
        // Falha silenciosa para não travar a UI
      }
    }

    return novoRegistro;
  },

  /**
   * Retorna todas as atividades salvas localmente
   */
  obterTodas: () => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  },

  /**
   * Retorna apenas as atividades do dia atual
   */
  obterHoje: () => {
    const hojeStr = new Date().toISOString().split('T')[0];
    const todas = activityLogService.obterTodas();
    return todas.filter(item => item.data === hojeStr);
  },

  /**
   * Gera o conteúdo formatado em Markdown para o Obsidian Vault
   * @param {string} [dataAlvo] - Data no formato YYYY-MM-DD (padrão: hoje)
   */
  gerarMarkdownObsidian: (dataAlvo) => {
    const data = dataAlvo || new Date().toISOString().split('T')[0];
    const todas = activityLogService.obterTodas();
    const doDia = todas.filter(item => item.data === data).reverse(); // ordem cronológica (manhã -> noite)

    const dataFormatadaBr = new Date(data + 'T12:00:00').toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    let md = `# 📅 Diário de Operações - ${dataFormatadaBr}\n\n`;
    md += `Tags: #diario #almoxarifado #operacoes #filial_sul\n`;
    md += `**Data:** ${data} | **Operador:** Tony Costa | **Filial:** Filial Sul\n\n`;
    md += `## ⏱️ Linha do Tempo de Atividades (${doDia.length} registros)\n\n`;

    if (doDia.length === 0) {
      md += `*Nenhuma atividade registrada nesta data.*\n`;
      return md;
    }

    doDia.forEach(item => {
      let icone = '📌';
      if (item.tipo === 'carga_planilha') icone = '📊';
      else if (item.tipo === 'requisicao_tecnico') icone = '👷';
      else if (item.tipo === 'atendimento_erp') icone = '🖥️';
      else if (item.tipo === 'inventario') icone = '📦';
      else if (item.tipo === 'tarefa_manual') icone = '📝';

      md += `- [x] **${item.horaCurta}** ${icone} **${item.titulo}**\n`;
      if (item.detalhes) {
        md += `  - *Detalhes:* ${item.detalhes}\n`;
      }
    });

    md += `\n---\n*Gerado automaticamente pelo Leitor de Inventário & Almoxarifado TechClima.*\n`;
    return md;
  }
};
