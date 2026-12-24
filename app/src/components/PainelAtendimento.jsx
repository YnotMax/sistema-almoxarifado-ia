import React, { useState } from 'react';

/**
 * PainelAtendimento - Mesa de Atendimento do Almoxarifado (Focado no PC/Desktop)
 * Permite ao operador copiar com 1 clique códigos e descrições para atender
 * as requisições no ERP Bimer e no portal Portal de Ativos sem perda de tempo.
 */
export const PainelAtendimento = ({ itens = [], tecnicoNome = '', onLimparAtendimento }) => {
  const [copiadoIdx, setCopiadoIdx] = useState(null);
  const [statusAtendimento, setStatusAtendimento] = useState({});

  const copiarTexto = (texto, idx, tipo) => {
    navigator.clipboard.writeText(texto);
    setCopiadoIdx(`${idx}-${tipo}`);
    setTimeout(() => setCopiadoIdx(null), 1800);
  };

  const toggleStatus = (idx, sistema) => {
    setStatusAtendimento(prev => ({
      ...prev,
      [`${idx}-${sistema}`]: !prev[`${idx}-${sistema}`]
    }));
  };

  const copiarTudoBimer = () => {
    const linhas = itens
      .filter(it => it.tipo === 'material' || !it.etiqueta)
      .map(it => `${it.codigo || ''}\t${it.quantidadeRetirada || it.quantity || 1}\t${it.unidade || 'UN'}`)
      .join('\n');

    if (!linhas) {
      alert('Nenhum material do Bimer na lista.');
      return;
    }

    navigator.clipboard.writeText(linhas);
    setCopiadoIdx('todos-bimer');
    setTimeout(() => setCopiadoIdx(null), 2000);
  };

  const copiarTudoCIS = () => {
    const linhas = itens
      .filter(it => it.tipo === 'aparelho' || it.etiqueta || it.patrimonio)
      .map(it => `${it.etiqueta || it.patrimonio || ''}\t${it.materialModelo || it.modelo || ''}\t${it.serie || ''}`)
      .join('\n');

    if (!linhas) {
      alert('Nenhum aparelho do CIS na lista.');
      return;
    }

    navigator.clipboard.writeText(linhas);
    setCopiadoIdx('todos-cis');
    setTimeout(() => setCopiadoIdx(null), 2000);
  };

  if (!itens || itens.length === 0) {
    return (
      <div className="painel-atendimento-card vazio">
        <div className="atendimento-header">
          <div className="atendimento-title">
            <i className="fa-solid fa-desktop"></i>
            <div>
              <h4>Mesa de Atendimento (Bimer & CIS)</h4>
              <span className="subtitulo">Aguardando itens retirados pelos técnicos...</span>
            </div>
          </div>
        </div>
        <div className="atendimento-empty-state">
          <i className="fa-solid fa-clipboard-check"></i>
          <p>Nenhum item na fila de atendimento.</p>
          <small>Quando o técnico retirar produtos no galpão, os códigos Bimer e etiquetas CIS aparecerão aqui com botões de cópia rápida para lançar no sistema.</small>
        </div>
      </div>
    );
  }

  return (
    <div className="painel-atendimento-card">
      <div className="atendimento-header">
        <div className="atendimento-title">
          <i className="fa-solid fa-desktop"></i>
          <div>
            <h4>Mesa de Atendimento (Bimer & CIS)</h4>
            <span className="subtitulo">Técnico: <strong>{tecnicoNome || 'Não informado'}</strong> &bull; {itens.length} {itens.length === 1 ? 'item' : 'itens'}</span>
          </div>
        </div>
        <div className="atendimento-header-actions">
          <button 
            type="button" 
            className="btn-copiar-bloco btn-bimer"
            onClick={copiarTudoBimer}
            title="Copiar todas as linhas tabuladas para colar no Bimer"
          >
            <i className="fa-solid fa-copy"></i>
            <span>{copiadoIdx === 'todos-bimer' ? '✓ Copiado!' : 'Copiar Tudo p/ Bimer'}</span>
          </button>
          <button 
            type="button" 
            className="btn-copiar-bloco btn-cis"
            onClick={copiarTudoCIS}
            title="Copiar todas as etiquetas e modelos para o CIS"
          >
            <i className="fa-solid fa-copy"></i>
            <span>{copiadoIdx === 'todos-cis' ? '✓ Copiado!' : 'Copiar Tudo p/ CIS'}</span>
          </button>
        </div>
      </div>

      <div className="atendimento-tabela-container">
        <table className="atendimento-tabela">
          <thead>
            <tr>
              <th>Tipo</th>
              <th>Identificador / Código</th>
              <th>Descrição / Modelo</th>
              <th>Qtd / Consumo</th>
              <th>Ações de Cópia</th>
              <th>Baixa Sistema</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((it, idx) => {
              const isAparelho = it.tipo === 'aparelho' || !!it.etiqueta || !!it.patrimonio;
              const codigo = it.codigo || it.codigoAparelho || '';
              const idPrincipal = isAparelho ? (it.etiqueta || it.patrimonio || codigo) : codigo;
              const descricao = it.nome || it.descricao || it.materialModelo || it.modelo || 'Item sem descrição';
              const qtd = it.consumoLiquido !== undefined ? it.consumoLiquido : (it.quantidadeRetirada || it.quantity || 1);
              const unidade = it.unidade || (isAparelho ? 'UN' : 'UN');

              const atendidoBimer = !!statusAtendimento[`${idx}-bimer`];
              const atendidoCIS = !!statusAtendimento[`${idx}-cis`];

              return (
                <tr key={idx} className={`${isAparelho ? 'linha-aparelho' : 'linha-material'} ${(isAparelho ? atendidoCIS : atendidoBimer) ? 'linha-atendida' : ''}`}>
                  <td>
                    <span className={`badge-tipo ${isAparelho ? 'aparelho' : 'material'}`}>
                      <i className={`fa-solid ${isAparelho ? 'fa-tv' : 'fa-box-archive'}`}></i>
                      {isAparelho ? 'CIS' : 'Bimer'}
                    </span>
                  </td>

                  <td>
                    <div className="id-bloco">
                      <strong>{idPrincipal}</strong>
                      {isAparelho && it.serie && <small className="serie-tag">S/N: {it.serie}</small>}
                    </div>
                  </td>

                  <td>
                    <div className="descricao-bloco">
                      <span className="desc-texto">{descricao}</span>
                      {it.observacao && <small className="obs-tag">{it.observacao}</small>}
                    </div>
                  </td>

                  <td>
                    <span className="qtd-tag">
                      {qtd} {unidade}
                      {it.quantidadeDevolvida > 0 && (
                        <small className="devolucao-info">(Dev: {it.quantidadeDevolvida})</small>
                      )}
                    </span>
                  </td>

                  <td>
                    <div className="botoes-copia-linha">
                      {isAparelho ? (
                        <>
                          <button
                            type="button"
                            className="btn-mini-copia"
                            onClick={() => copiarTexto(idPrincipal, idx, 'etiqueta')}
                            title="Copiar Etiqueta / QR Code"
                          >
                            <i className="fa-solid fa-qrcode"></i>
                            {copiadoIdx === `${idx}-etiqueta` ? 'Copiado' : 'Etiqueta'}
                          </button>
                          {it.materialModelo && (
                            <button
                              type="button"
                              className="btn-mini-copia"
                              onClick={() => copiarTexto(it.materialModelo, idx, 'modelo')}
                              title="Copiar Modelo"
                            >
                              <i className="fa-solid fa-barcode"></i>
                              {copiadoIdx === `${idx}-modelo` ? 'Copiado' : 'Modelo'}
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn-mini-copia"
                            onClick={() => copiarTexto(codigo, idx, 'codigo')}
                            title="Copiar apenas o Código Bimer"
                          >
                            <i className="fa-solid fa-hashtag"></i>
                            {copiadoIdx === `${idx}-codigo` ? 'Copiado' : 'Cód Bimer'}
                          </button>
                          <button
                            type="button"
                            className="btn-mini-copia"
                            onClick={() => copiarTexto(`${codigo}\t${qtd}\t${unidade}`, idx, 'linha')}
                            title="Copiar Linha Tabulada (Cód + Qtd)"
                          >
                            <i className="fa-solid fa-table-cells"></i>
                            {copiadoIdx === `${idx}-linha` ? 'Copiado' : 'Linha'}
                          </button>
                        </>
                      )}
                    </div>
                  </td>

                  <td>
                    {isAparelho ? (
                      <label className="checkbox-baixa">
                        <input
                          type="checkbox"
                          checked={atendidoCIS}
                          onChange={() => toggleStatus(idx, 'cis')}
                        />
                        <span>Baixa CIS</span>
                      </label>
                    ) : (
                      <label className="checkbox-baixa">
                        <input
                          type="checkbox"
                          checked={atendidoBimer}
                          onChange={() => toggleStatus(idx, 'bimer')}
                        />
                        <span>Req Bimer</span>
                      </label>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {onLimparAtendimento && (
        <div className="atendimento-footer">
          <button 
            type="button" 
            className="btn-concluir-atendimento"
            onClick={onLimparAtendimento}
          >
            <i className="fa-solid fa-circle-check"></i>
            <span>Concluir Atendimento e Liberar Fila</span>
          </button>
        </div>
      )}
    </div>
  );
};
