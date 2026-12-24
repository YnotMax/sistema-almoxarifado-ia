import React, { useState } from 'react';
import { InventoryProvider, useInventory } from './context/InventoryContext';
import { Header } from './components/Header';
import { NavigationTabs } from './components/NavigationTabs';
import { Scanner } from './components/Scanner';
import { FormAparelhos } from './components/FormAparelhos';
import { FormMateriais } from './components/FormMateriais';
import { DuplicateAlert } from './components/DuplicateAlert';
import { ItemsList } from './components/ItemsList';
import { ActionToolbar } from './components/ActionToolbar';
import { SettingsModal } from './components/SettingsModal';
import { PendingItemsList } from './components/PendingItemsList';
import { RequisicaoTecnico } from './components/RequisicaoTecnico';
import { PainelAtendimento } from './components/PainelAtendimento';
import { CentralDivergencias } from './components/CentralDivergencias';
import { UploadPlanilhas } from './components/UploadPlanilhas';
import { HermesCopilot } from './components/HermesCopilot';
import { IS_DEMO_MODE } from './services/supabaseClient';
import { activityLogService } from './services/activityLogService';

import './styles/App.css';
import './styles/components.css';

const MainApp = () => {
  const { mode, feedback, screenFlash, setEditingItem } = useInventory();
  const [activeTab, setActiveTab] = useState('requisicao'); // 'requisicao' | 'atendimento' | 'contagem' | 'divergencias' | 'upload' | 'pendentes'
  const [scannedData, setScannedData] = useState(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Fila de atendimento da mesa do PC (itens para lançar no ERP)
  const [filaAtendimento, setFilaAtendimento] = useState(() => {
    try {
      const salvas = localStorage.getItem('logicore_fila_atendimento');
      if (salvas) return JSON.parse(salvas);
      if (IS_DEMO_MODE) {
        return [
          {
            id: 'demo-fila-1',
            codigo: '04182',
            descricao: 'BALDE PLÁSTICO REFORÇADO 12L USO TÉCNICO',
            unidade: 'UN',
            quantidadeRetirada: 2,
            quantidadeDevolvida: 0,
            consumoLiquido: 2,
            tipo: 'material'
          },
          {
            id: 'demo-fila-2',
            codigo: '01901',
            descricao: 'TUBO DE COBRE FLEXÍVEL 1/4 POL (ROLO 15M)',
            unidade: 'RL',
            quantidadeRetirada: 1,
            quantidadeDevolvida: 0.4,
            consumoLiquido: 0.6,
            tipo: 'material'
          }
        ];
      }
      return [];
    } catch {
      return [];
    }
  });
  const [tecnicoAtendimento, setTecnicoAtendimento] = useState(() => {
    return localStorage.getItem('logicore_tecnico_atendimento') || 'Carlos Silva';
  });

  const handleEditItem = (item) => {
    setEditingItem(item);
    setActiveTab('contagem');
    window.scrollTo({ top: 300, behavior: 'smooth' });
  };

  const handleEnviarAtendimento = ({ tecnico, itens }) => {
    setTecnicoAtendimento(tecnico || 'Carlos Silva');
    setFilaAtendimento(itens || []);
    try {
      localStorage.setItem('logicore_fila_atendimento', JSON.stringify(itens || []));
      localStorage.setItem('logicore_tecnico_atendimento', tecnico || 'Carlos Silva');
    } catch (e) {
      console.warn('Erro ao persistir fila de atendimento', e);
    }
    setActiveTab('atendimento');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLimparAtendimento = () => {
    if (filaAtendimento.length > 0) {
      activityLogService.registrar({
        tipo: 'atendimento_erp',
        titulo: `Baixa ERP Concluída: Técnico ${tecnicoAtendimento}`,
        detalhes: `${filaAtendimento.length} ${filaAtendimento.length === 1 ? 'item atendido' : 'itens atendidos'} no Bimer/CIS`
      });
    }
    setFilaAtendimento([]);
    try {
      localStorage.removeItem('logicore_fila_atendimento');
    } catch (e) {
      console.warn('Erro ao limpar storage', e);
    }
  };

  return (
    <div className="app-container app-layout-desktop">
      {IS_DEMO_MODE && (
        <div style={{
          background: '#0f172a',
          color: '#e2e8f0',
          borderBottom: '2px solid #a8e62e',
          padding: '8px 16px',
          fontSize: '0.8rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <span>
            <strong style={{ color: '#a8e62e' }}>MODO DEMO SINTÉTICO</strong> · 297 materiais + 90 ativos fictícios (zero dado real de empresa) · Clique no ícone <i className="fa-solid fa-brain" style={{ color: '#38bdf8' }}></i> no canto inferior direito para testar o Hermes Copilot!
          </span>
          <a
            href="https://github.com/YnotMax/sistema-almoxarifado-ia"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#a8e62e', fontWeight: 700, textDecoration: 'underline' }}
          >
            Ver Código &amp; Arquitetura no GitHub ↗
          </a>
        </div>
      )}
      {/* Flash visual nas bordas */}
      <div className={`screen-flash ${screenFlash.active ? 'active' : ''} ${screenFlash.type === 'warning' ? 'warning' : ''} ${screenFlash.type === 'info' ? 'info' : ''}`} />

      {/* Header com Seletor e Status */}
      <Header onOpenSettings={() => setIsSettingsOpen(true)} />

      {/* Barra de Abas Completa (Requisição | Atendimento PC | Inventário | Divergências | Carga | Pendentes) */}
      <NavigationTabs 
        activeTab={activeTab} 
        onTabChange={setActiveTab} 
        itensFilaAtendimento={filaAtendimento.length}
      />

      <main className="main-content">
        {/* Banner de Feedback Rápido */}
        {feedback.show && (
          <div className={`feedback-banner ${feedback.type === 'warning' ? 'warning' : ''} ${feedback.type === 'info' ? 'info' : ''}`}>
            <span>
              <i className={`fa-solid ${feedback.type === 'warning' ? 'fa-triangle-exclamation' : (feedback.type === 'info' ? 'fa-circle-info' : 'fa-check-circle')}`}></i> {feedback.text}
            </span>
          </div>
        )}

        {/* 1. ABA DE ATENDIMENTO PC (Mesa do Almoxarife com Cópia Rápida para Bimer & CIS) */}
        {activeTab === 'atendimento' && (
          <PainelAtendimento 
            itens={filaAtendimento} 
            tecnicoNome={tecnicoAtendimento}
            onLimparAtendimento={handleLimparAtendimento}
          />
        )}

        {/* 2. ABA DE REQUISIÇÃO DO TÉCNICO (Retirada, Insumos Fracionados e Assinatura) */}
        {activeTab === 'requisicao' && (
          <div className="layout-split-desktop">
            <div className="coluna-operacao">
              {/* Scanner com Câmera e Lanterna */}
              <Scanner onCodeDetected={(data) => setScannedData(data)} />

              {/* Formulário de Requisição do Técnico */}
              <RequisicaoTecnico 
                scannedData={scannedData} 
                onResetScanned={() => setScannedData(null)}
                onEnviarAtendimento={handleEnviarAtendimento}
              />
            </div>

            {/* No Desktop, exibe ao lado a mesa de atendimento se houver itens */}
            <div className="coluna-atendimento-lateral desktop-only">
              <PainelAtendimento 
                itens={filaAtendimento} 
                tecnicoNome={tecnicoAtendimento}
                onLimparAtendimento={handleLimparAtendimento}
              />
            </div>
          </div>
        )}

        {/* 3. ABA DE INVENTÁRIO / CADASTRO ATIVO (CIS & Bimer) */}
        {activeTab === 'contagem' && (
          <>
            <DuplicateAlert />
            <Scanner onCodeDetected={(data) => setScannedData(data)} />

            {mode === 'aparelhos' ? (
              <FormAparelhos 
                scannedData={scannedData} 
                onResetScanned={() => setScannedData(null)} 
              />
            ) : (
              <FormMateriais 
                scannedData={scannedData} 
                onResetScanned={() => setScannedData(null)} 
              />
            )}

            <ItemsList onEditItem={handleEditItem} />
            <ActionToolbar />
          </>
        )}

        {/* 4. ABA DE DIVERGÊNCIAS (Auditoria da Filial Sul vs Filial Litoral e Clientes) */}
        {activeTab === 'divergencias' && (
          <CentralDivergencias />
        )}

        {/* 5. ABA DE CARGA DIÁRIA DE PLANILHAS (.xlsx Bimer & CIS) */}
        {activeTab === 'upload' && (
          <UploadPlanilhas />
        )}

        {/* 6. ABA DE PENDENTES */}
        {activeTab === 'pendentes' && (
          <PendingItemsList />
        )}
      </main>

      {/* Modal de Configurações */}
      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
      />

      {/* Hermes Copilot - Assistente Inteligente de Almoxarifado */}
      <HermesCopilot />
    </div>
  );
};

export default function App() {
  return (
    <InventoryProvider>
      <MainApp />
    </InventoryProvider>
  );
}
