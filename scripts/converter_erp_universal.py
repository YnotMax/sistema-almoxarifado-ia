# -*- coding: utf-8 -*-
"""
CONVERSOR UNIVERSAL DE ESTOQUE (QUALQUER ERP -> HERMES AGENT & APP SCANNER)
Autor: Tony Costa
Uso na Nova Empresa:
  Basta exportar a planilha de estoque do novo ERP (SAP, Totvs Protheus, Sankhya,
  Bling, Senior, Bimer ou Excel) e rodar:
      python scripts/converter_erp_universal.py caminho_da_planilha.xlsx

O script detecta automaticamente as colunas de Código, Descrição, Unidade, Saldo,
Endereço/Localização e Categoria e gera o `materiaisCatalog.json` pronto para o
Hermes Agent (Telegram/WhatsApp/MCP) e para o App Mobile de Scanner!
"""

import os
import sys
import json
import openpyxl

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

SINONIMOS_COLUNAS = {
    'codigo': ['codigo', 'código', 'cod', 'sku', 'id_produto', 'item', 'part_number', 'referencia', 'matnr'],
    'nome': ['descricao', 'descrição', 'nome', 'produto', 'material', 'item_descricao', 'maktx', 'especificacao'],
    'unidade': ['un', 'unid', 'unidade', 'um', 'medida', 'meins'],
    'saldo': ['saldo', 'qtd', 'quantidade', 'estoque', 'disponivel', 'disponível', 'fisico', 'físico', 'labst'],
    'localizacao': ['localizacao', 'localização', 'endereco', 'endereço', 'rua', 'prateleira', 'posicao', 'posição', 'bin', 'lgpbe'],
    'categoria': ['categoria', 'grupo', 'familia', 'família', 'tipo', 'classe', 'departamento', 'matkl'],
    'ean': ['ean', 'gtin', 'codigo_barras', 'código de barras', 'barcode']
}


def detectar_coluna(headers_norm, tipo):
    for cand in SINONIMOS_COLUNAS[tipo]:
        for idx, h in enumerate(headers_norm):
            if h == cand or cand in h:
                return idx
    return None


def converter_planilha(caminho_excel):
    if not os.path.exists(caminho_excel):
        print(f"[ERRO] Arquivo não encontrado: {caminho_excel}")
        return

    print(f"Carregando planilha do ERP: {caminho_excel} ...")
    wb = openpyxl.load_workbook(caminho_excel, data_only=True, read_only=True)
    ws = wb.active

    rows = ws.iter_rows(values_only=True)
    headers = next(rows, None)
    if not headers:
        print("[ERRO] Planilha vazia!")
        return

    headers_norm = [str(h or '').strip().lower() for h in headers]
    idx_cod = detectar_coluna(headers_norm, 'codigo')
    idx_nom = detectar_coluna(headers_norm, 'nome')
    idx_un  = detectar_coluna(headers_norm, 'unidade')
    idx_sal = detectar_coluna(headers_norm, 'saldo')
    idx_loc = detectar_coluna(headers_norm, 'localizacao')
    idx_cat = detectar_coluna(headers_norm, 'categoria')
    idx_ean = detectar_coluna(headers_norm, 'ean')

    print(f"Mapeamento detectado -> Código:{idx_cod} | Nome:{idx_nom} | UN:{idx_un} | Saldo:{idx_sal} | Local:{idx_loc}")

    catalogo = []
    for r in rows:
        cod = str(r[idx_cod] if idx_cod is not None and r[idx_cod] is not None else '').strip()
        nom = str(r[idx_nom] if idx_nom is not None and r[idx_nom] is not None else '').strip()
        if not cod and not nom:
            continue

        un = str(r[idx_un] if idx_un is not None and r[idx_un] is not None else 'UN').strip()
        try:
            saldo = float(str(r[idx_sal] if idx_sal is not None and r[idx_sal] is not None else 0).replace(',', '.'))
        except ValueError:
            saldo = 0.0

        loc = str(r[idx_loc] if idx_loc is not None and r[idx_loc] is not None else '').strip()
        cat = str(r[idx_cat] if idx_cat is not None and r[idx_cat] is not None else 'GERAL').strip()
        ean = str(r[idx_ean] if idx_ean is not None and r[idx_ean] is not None else '').strip()

        catalogo.append({
            "codigo": cod,
            "nome": nom,
            "descricao": nom,
            "unidade": un,
            "saldo": saldo,
            "localizacao": loc,
            "categoria": cat,
            "ean": ean
        })

    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    destinos = [
        os.path.join(root_dir, 'data', 'materiaisCatalog.json'),
        os.path.join(root_dir, 'app', 'public', 'data', 'materiaisCatalog.json'),
        os.path.join(root_dir, 'app', 'src', 'data', 'materiaisCatalog.json'),
    ]

    for dst in destinos:
        if os.path.exists(os.path.dirname(dst)):
            with open(dst, 'w', encoding='utf-8') as f:
                json.dump(catalogo, f, ensure_ascii=False, indent=2)
            print(f"[OK] Catálogo salvo em: {dst} ({len(catalogo)} itens)")


if __name__ == '__main__':
    if len(sys.argv) > 1:
        converter_planilha(sys.argv[1])
    else:
        print("Uso: python scripts/converter_erp_universal.py <caminho_da_planilha_do_erp.xlsx>")
