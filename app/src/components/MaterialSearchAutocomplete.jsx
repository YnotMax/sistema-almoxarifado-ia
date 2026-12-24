import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useInventory } from '../context/InventoryContext';

export const MaterialSearchAutocomplete = ({ onSelectMaterial, initialValue = '' }) => {
  const { materiaisCatalog = [], getItemCountedStats } = useInventory();
  const [searchTerm, setSearchTerm] = useState(initialValue);
  const [isOpen, setIsOpen] = useState(false);
  const [apenasComSaldo, setApenasComSaldo] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    setSearchTerm(initialValue);
  }, [initialValue]);

  // Fechar dropdown ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Total de itens com saldo positivo no Bimer
  const totalComSaldo = useMemo(() => {
    return (materiaisCatalog || []).filter(m => {
      const s = m?.saldo_bimer !== undefined ? m.saldo_bimer : m?.quantidade;
      return Number(s) > 0;
    }).length;
  }, [materiaisCatalog]);

  // Filtragem rápida inteligente (múltiplas palavras, ignorando acentos)
  const suggestions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const words = term ? term.split(/\s+/) : [];

    return (materiaisCatalog || []).filter(mat => {
      const saldo = mat?.saldo_bimer !== undefined ? Number(mat.saldo_bimer) : Number(mat?.quantidade || 0);

      // Se o filtro apenas com saldo estiver ativo
      if (apenasComSaldo && saldo <= 0) {
        return false;
      }

      if (!term || term.length < 1) {
        return apenasComSaldo; // Se estiver sem termo e com filtro de saldo, lista os itens com saldo
      }

      const nomeNorm = String(mat?.nome || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const codNorm = String(mat?.codigo || '').toLowerCase();
      const eanNorm = String(mat?.ean || '').toLowerCase();
      const grupoNorm = String(mat?.grupo || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      
      const fullText = `${nomeNorm} ${codNorm} ${eanNorm} ${grupoNorm}`;

      return words.every(w => fullText.includes(w));
    }).slice(0, 20);
  }, [searchTerm, materiaisCatalog, apenasComSaldo]);

  const handleSelect = (mat) => {
    setSearchTerm(mat.nome);
    setIsOpen(false);
    onSelectMaterial(mat);
  };

  const handleClear = () => {
    setSearchTerm('');
    setIsOpen(false);
  };

  return (
    <div ref={wrapperRef} className="autocomplete-wrapper">
      <div className="form-group">
        <div className="autocomplete-header-row">
          <label htmlFor="material-autocomplete-input" className="autocomplete-label">
            <span><i className="fa-solid fa-magnifying-glass"></i> Busca Rápida no Catálogo Bimer</span>
          </label>
          
          <div className="autocomplete-filtro-chips">
            <button
              type="button"
              className={`chip-filtro-saldo ${apenasComSaldo ? 'ativo' : ''}`}
              onClick={() => {
                setApenasComSaldo(!apenasComSaldo);
                setIsOpen(true);
              }}
              title="Filtrar apenas materiais que possuem saldo físico/registrado em Filial Sul"
            >
              <i className="fa-solid fa-boxes-stacked"></i>
              <span>Com Saldo Filial Sul ({totalComSaldo})</span>
            </button>
            <span className="catalog-count-tag">
              Total: {(materiaisCatalog || []).length.toLocaleString('pt-BR')} itens
            </span>
          </div>
        </div>
        
        <div className="autocomplete-input-box">
          <input
            id="material-autocomplete-input"
            type="text"
            className="autocomplete-input"
            placeholder="Digite nome (ex: silicone, fita, tubo de cobre), cód. Bimer ou EAN..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
          />
          {searchTerm && (
            <button
              type="button"
              className="autocomplete-clear-btn"
              onClick={handleClear}
              title="Limpar busca"
            >
              <i className="fa-solid fa-circle-xmark"></i>
            </button>
          )}
        </div>
      </div>

      {/* Lista Suspensa de Sugestões */}
      {isOpen && suggestions.length > 0 && (
        <ul className="autocomplete-dropdown">
          {suggestions.map((mat, idx) => {
            const countedStats = getItemCountedStats(mat?.codigo, mat?.nome);
            const saldoReal = mat?.saldo_bimer !== undefined ? mat.saldo_bimer : (mat?.quantidade || 0);

            return (
              <li
                key={idx}
                onClick={() => handleSelect(mat)}
                className={`autocomplete-dropdown-item ${countedStats.isCounted ? 'is-counted' : ''} ${saldoReal > 0 ? 'tem-saldo' : ''}`}
              >
                <div className="dropdown-item-top">
                  <strong className="dropdown-item-name">
                    {mat.nome}
                  </strong>
                  <span className={`dropdown-item-unit ${saldoReal > 0 ? 'unit-com-saldo' : ''}`}>
                    {saldoReal > 0 && <i className="fa-solid fa-circle-check"></i>}
                    {saldoReal} {mat.unidade || 'UN'}
                  </span>
                </div>

                {/* Selo de Já Contado em Destaque */}
                {countedStats.isCounted && (
                  <div className="counted-indicator-row">
                    <span className="badge-counted-tag">
                      <i className="fa-solid fa-circle-check"></i> Já Contado: {countedStats.totalCounted} {mat.unidade || 'UN'}
                    </span>
                    {countedStats.countRecords > 1 && (
                      <span className="counted-records-text">
                        ({countedStats.countRecords} registros somados)
                      </span>
                    )}
                  </div>
                )}

                <div className="dropdown-item-meta">
                  {mat.codigo && <span className="tag-cod-bimer"><strong>Bimer:</strong> {mat.codigo}</span>}
                  {mat.grupo && <span><i className="fa-solid fa-folder"></i> {mat.grupo}</span>}
                  {mat.ean && <span><i className="fa-solid fa-barcode"></i> {mat.ean}</span>}
                  {mat.familia && <span>{mat.familia}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {isOpen && (searchTerm.trim().length >= 2 || apenasComSaldo) && suggestions.length === 0 && (
        <div className="autocomplete-empty-tip">
          <i className="fa-solid fa-circle-info"></i>
          <span>Nenhum material encontrado com os filtros atuais. Desmarque o filtro de saldo ou altere o termo da busca.</span>
        </div>
      )}
    </div>
  );
};
