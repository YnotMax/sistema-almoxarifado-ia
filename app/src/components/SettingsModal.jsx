import React, { useState, useEffect } from 'react';
import { useInventory } from '../context/InventoryContext';
import { 
  criarTecnico, 
  atualizarTecnico, 
  deletarTecnico 
} from '../services/supabaseClient';

export const SettingsModal = ({ isOpen, onClose }) => {
  const { 
    operador, 
    salvarConfiguracoesOperador, 
    tecnicos = [], 
    recarregarTecnicos, 
    estoquesDisponiveis = [], 
    config, 
    showFeedbackMessage 
  } = useInventory();

  // Aba ativa: 'perfil' | 'tecnicos' | 'sistema'
  const [abaAtiva, setAbaAtiva] = useState('perfil');

  // Estado do Perfil & Regionais
  const [nomeOperador, setNomeOperador] = useState(operador?.nome || 'Tony Costa');
  const [filialPadrao, setFilialPadrao] = useState(operador?.filial_padrao || 'Filial Sul');
  const [regionaisSelecionadas, setRegionaisSelecionadas] = useState(
    operador?.estoques_ativos || ['Sul - Aparelhos', 'Sul - Climatização', 'Sul - Equipamentos']
  );

  // Estado de Preferências
  const [soundEnabled, setSoundEnabled] = useState(config.soundEnabled !== false);

  // Estado para cadastro de novo técnico
  const [novoTecnicoNome, setNovoTecnicoNome] = useState('');
  const [novoTecnicoFilial, setNovoTecnicoFilial] = useState('Filial Sul');
  const [salvandoTecnico, setSalvandoTecnico] = useState(false);

  useEffect(() => {
    if (operador) {
      setNomeOperador(operador.nome || 'Tony Costa');
      setFilialPadrao(operador.filial_padrao || 'Filial Sul');
      if (operador.estoques_ativos && operador.estoques_ativos.length > 0) {
        setRegionaisSelecionadas(operador.estoques_ativos);
      }
    }
  }, [operador]);

  if (!isOpen) return null;

  const toggleRegional = (estoque) => {
    setRegionaisSelecionadas(prev => {
      if (prev.includes(estoque)) {
        if (prev.length === 1) {
          alert('Você deve manter pelo menos uma regional selecionada.');
          return prev;
        }
        return prev.filter(e => e !== estoque);
      } else {
        return [...prev, estoque];
      }
    });
  };

  const handleSalvarPerfil = async () => {
    await salvarConfiguracoesOperador({
      operadorNome: nomeOperador.trim(),
      filialPadrao: filialPadrao.trim(),
      regionaisAtivas: regionaisSelecionadas,
      soundEnabled
    });
    onClose();
  };

  const handleAdicionarTecnico = async (e) => {
    e.preventDefault();
    if (!novoTecnicoNome.trim()) {
      alert('Informe o nome do técnico.');
      return;
    }

    try {
      setSalvandoTecnico(true);
      await criarTecnico({
        nome: novoTecnicoNome.trim(),
        filial: novoTecnicoFilial.trim()
      });
      setNovoTecnicoNome('');
      await recarregarTecnicos();
      showFeedbackMessage(`Técnico ${novoTecnicoNome} cadastrado com sucesso!`, 'success');
    } catch (err) {
      console.error('Erro ao cadastrar técnico:', err);
      alert('Erro ao cadastrar técnico no banco de dados.');
    } finally {
      setSalvandoTecnico(false);
    }
  };

  const handleToggleStatusTecnico = async (t) => {
    try {
      await atualizarTecnico(t.id, { ativo: !t.ativo });
      await recarregarTecnicos();
      showFeedbackMessage(`Status de ${t.nome} atualizado!`, 'info');
    } catch (err) {
      console.error('Erro ao atualizar status:', err);
    }
  };

  const handleExcluirTecnico = async (t) => {
    if (window.confirm(`Deseja realmente remover o técnico "${t.nome}"?`)) {
      try {
        await deletarTecnico(t.id);
        await recarregarTecnicos();
        showFeedbackMessage(`Técnico removido!`, 'info');
      } catch (err) {
        console.error('Erro ao remover técnico:', err);
      }
    }
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(4px)',
      zIndex: 1000,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1rem',
      animation: 'fadeIn 0.2s ease'
    }}>
      <div style={{
        backgroundColor: 'var(--surface-color, #1E293B)',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '560px',
        maxHeight: '90vh',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        border: '1px solid #334155'
      }}>
        {/* Topo do Modal */}
        <div style={{ 
          padding: '1.25rem 1.5rem', 
          borderBottom: '1px solid #334155',
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          backgroundColor: '#0F172A'
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#F8FAFC', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <i className="fa-solid fa-sliders" style={{ color: '#38BDF8' }}></i> Configurações do Almoxarifado
            </h3>
            <span style={{ fontSize: '0.8rem', color: '#94A3B8' }}>
              Operação: {filialPadrao} • 100% Supabase
            </span>
          </div>
          <button 
            onClick={onClose} 
            style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94A3B8' }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {/* Abas de Navegação */}
        <div style={{ display: 'flex', backgroundColor: '#0F172A', borderBottom: '1px solid #334155', padding: '0 1rem' }}>
          <button
            type="button"
            onClick={() => setAbaAtiva('perfil')}
            style={{
              padding: '0.75rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: abaAtiva === 'perfil' ? '2px solid #38BDF8' : '2px solid transparent',
              color: abaAtiva === 'perfil' ? '#38BDF8' : '#94A3B8',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <i className="fa-solid fa-user-shield"></i> Perfil & Regionais
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('tecnicos')}
            style={{
              padding: '0.75rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: abaAtiva === 'tecnicos' ? '2px solid #38BDF8' : '2px solid transparent',
              color: abaAtiva === 'tecnicos' ? '#38BDF8' : '#94A3B8',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <i className="fa-solid fa-helmet-safety"></i> Técnicos ({tecnicos.length})
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('sistema')}
            style={{
              padding: '0.75rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: abaAtiva === 'sistema' ? '2px solid #38BDF8' : '2px solid transparent',
              color: abaAtiva === 'sistema' ? '#38BDF8' : '#94A3B8',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <i className="fa-solid fa-gear"></i> Sistema & Sons
          </button>
        </div>

        {/* Conteúdo das Abas */}
        <div style={{ padding: '1.25rem', overflowY: 'auto', flex: 1, color: '#F1F5F9' }}>
          
          {/* ABA 1: PERFIL & REGIONAIS */}
          {abaAtiva === 'perfil' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <div style={{ background: '#0F172A', padding: '1rem', borderRadius: '10px', border: '1px solid #334155' }}>
                <span style={{ fontSize: '0.8rem', color: '#38BDF8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Identificação do Operador
                </span>
                <div style={{ marginTop: '0.75rem', display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', color: '#94A3B8', display: 'block', marginBottom: '4px' }}>
                      Nome do Almoxarife
                    </label>
                    <input
                      type="text"
                      value={nomeOperador}
                      onChange={e => setNomeOperador(e.target.value)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155', background: '#1E293B', color: '#FFF', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', color: '#94A3B8', display: 'block', marginBottom: '4px' }}>
                      Filial Base
                    </label>
                    <input
                      type="text"
                      value={filialPadrao}
                      onChange={e => setFilialPadrao(e.target.value)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155', background: '#1E293B', color: '#FFF', fontSize: '0.9rem' }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#F1F5F9', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-warehouse" style={{ color: '#38BDF8' }}></i> Nossas Regionais Ativas (Filtro Padrão)
                  </label>
                  <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                    {regionaisSelecionadas.length} selecionadas
                  </span>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#94A3B8', margin: '0 0 0.75rem 0' }}>
                  Marque os estoques do CIS que pertencem à sua unidade de trabalho. O leitor continua inteligente para acusar divergências de qualquer outra filial do Brasil.
                </p>

                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', 
                  gap: '0.5rem',
                  maxHeight: '180px',
                  overflowY: 'auto',
                  padding: '4px'
                }}>
                  {estoquesDisponiveis.map(est => {
                    const isSelected = regionaisSelecionadas.includes(est);
                    return (
                      <div 
                        key={est}
                        onClick={() => toggleRegional(est)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          background: isSelected ? 'rgba(56, 189, 248, 0.15)' : '#0F172A',
                          border: isSelected ? '1px solid #38BDF8' : '1px solid #334155',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <input 
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          style={{ cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '0.8rem', color: isSelected ? '#38BDF8' : '#CBD5E1', fontWeight: isSelected ? 600 : 400 }}>
                          {est}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ABA 2: GERENCIADOR DE TÉCNICOS */}
          {abaAtiva === 'tecnicos' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Formulário de Adicionar Técnico */}
              <form onSubmit={handleAdicionarTecnico} style={{ background: '#0F172A', padding: '0.9rem', borderRadius: '10px', border: '1px solid #334155', display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.75rem', color: '#94A3B8', display: 'block', marginBottom: '4px' }}>
                    + Adicionar Novo Técnico
                  </label>
                  <input
                    type="text"
                    placeholder="Nome completo do técnico..."
                    value={novoTecnicoNome}
                    onChange={e => setNovoTecnicoNome(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155', background: '#1E293B', color: '#FFF', fontSize: '0.85rem' }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={salvandoTecnico}
                  style={{
                    backgroundColor: '#0284C7',
                    color: '#FFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '8px 14px',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    height: '35px'
                  }}
                >
                  <i className="fa-solid fa-user-plus"></i> {salvandoTecnico ? 'Salvando...' : 'Adicionar'}
                </button>
              </form>

              {/* Lista de Técnicos Dinâmica */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94A3B8', fontWeight: 600 }}>
                    Técnicos Cadastrados no Supabase ({tecnicos.length})
                  </span>
                  <button
                    type="button"
                    onClick={recarregarTecnicos}
                    style={{ background: 'none', border: 'none', color: '#38BDF8', fontSize: '0.75rem', cursor: 'pointer' }}
                  >
                    <i className="fa-solid fa-arrows-rotate"></i> Atualizar
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '250px', overflowY: 'auto' }}>
                  {tecnicos.map(t => (
                    <div 
                      key={t.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        background: '#0F172A',
                        border: '1px solid #334155'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <i className="fa-solid fa-circle-user" style={{ color: t.ativo ? '#22C55E' : '#64748B', fontSize: '1.1rem' }}></i>
                        <div>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: t.ativo ? '#F8FAFC' : '#94A3B8', textDecoration: t.ativo ? 'none' : 'line-through' }}>
                            {t.nome}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#64748B', marginLeft: '6px' }}>
                            {t.filial || 'Filial Sul'}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleStatusTecnico(t)}
                          style={{
                            background: t.ativo ? 'rgba(34, 197, 94, 0.1)' : 'rgba(100, 116, 139, 0.2)',
                            color: t.ativo ? '#22C55E' : '#94A3B8',
                            border: `1px solid ${t.ativo ? '#22C55E' : '#64748B'}`,
                            borderRadius: '4px',
                            padding: '2px 8px',
                            fontSize: '0.7rem',
                            cursor: 'pointer'
                          }}
                        >
                          {t.ativo ? 'Ativo' : 'Inativo'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleExcluirTecnico(t)}
                          title="Excluir técnico"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#EF4444',
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            padding: '4px'
                          }}
                        >
                          <i className="fa-solid fa-trash-can"></i>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ABA 3: SISTEMA & PREFERÊNCIAS */}
          {abaAtiva === 'sistema' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#0F172A', padding: '1rem', borderRadius: '10px', border: '1px solid #334155' }}>
                <span style={{ fontSize: '0.8rem', color: '#22C55E', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-database"></i> Banco de Dados Oficial Supabase
                </span>
                <p style={{ fontSize: '0.78rem', color: '#94A3B8', margin: '6px 0 0 0' }}>
                  O sistema está 100% conectado ao PostgreSQL nuvem do Supabase. A antiga integração com planilhas Google Sheets foi descontinuada para garantir máxima velocidade sem travamentos.
                </p>
                <div style={{ marginTop: '8px', fontSize: '0.72rem', color: '#64748B', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span>• Modo: Demo Interativa Sintética (ou Supabase próprio via .env)</span>
                  <span>• Ativos sintéticos: 90 equipamentos com auditoria Verde/Vermelho/Amarelo</span>
                  <span>• Materiais sintéticos: 297 itens de climatização, ferramentas e EPIs</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', background: '#0F172A', borderRadius: '8px', border: '1px solid #334155' }}>
                <input 
                  id="setting-sound"
                  type="checkbox" 
                  checked={soundEnabled}
                  onChange={e => setSoundEnabled(e.target.checked)}
                  style={{ width: '1.2rem', height: '1.2rem', cursor: 'pointer' }}
                />
                <label htmlFor="setting-sound" style={{ fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-volume-high" style={{ color: '#38BDF8' }}></i> Habilitar sons de bipe e alerta no leitor
                </label>
              </div>
            </div>
          )}

        </div>

        {/* Rodapé com Botão Salvar */}
        <div style={{ 
          padding: '1rem 1.25rem', 
          borderTop: '1px solid #334155', 
          backgroundColor: '#0F172A',
          display: 'flex', 
          gap: '0.75rem',
          justifyContent: 'flex-end'
        }}>
          <button 
            type="button" 
            onClick={onClose} 
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid #475569',
              background: 'transparent',
              color: '#F8FAFC',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer'
            }}
          >
            Fechar
          </button>
          <button 
            type="button" 
            onClick={handleSalvarPerfil} 
            style={{
              padding: '8px 20px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#059669',
              color: '#FFF',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <i className="fa-solid fa-check"></i> Salvar Alterações
          </button>
        </div>
      </div>
    </div>
  );
};
