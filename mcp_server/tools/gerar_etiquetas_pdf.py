"""
Gerador de Folhas de Etiquetas em PDF com QR Code (Padrão A4)
Compatível com papel A4 comum (para recorte) ou folhas adesivas Pimaco (3 colunas x 8 linhas = 24 etiquetas/folha).
"""
import os
import json
import io
from pathlib import Path
from typing import List, Optional, Dict, Any

import qrcode
from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

ROOT_DIR = Path(__file__).parent.parent.parent
CATALOG_PATH = ROOT_DIR / "data" / "materiaisCatalog.json"
OUTPUT_DEFAULT = ROOT_DIR / "templates" / "etiquetas_geradas.pdf"

# Configurações da Folha A4 (em milímetros)
PAGE_WIDTH, PAGE_HEIGHT = A4
MARGIN_LEFT = 8 * mm
MARGIN_TOP = 10 * mm
MARGIN_RIGHT = 8 * mm
MARGIN_BOTTOM = 10 * mm

COLS = 3
ROWS = 8
PER_PAGE = COLS * ROWS  # 24 etiquetas por página

USABLE_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT
USABLE_HEIGHT = PAGE_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM

LABEL_WIDTH = USABLE_WIDTH / COLS
LABEL_HEIGHT = USABLE_HEIGHT / ROWS

def carregar_catalogo() -> List[Dict[str, Any]]:
    if not CATALOG_PATH.exists():
        raise FileNotFoundError(f"Catálogo não encontrado em {CATALOG_PATH}")
    with open(CATALOG_PATH, "r", encoding="utf-8-sig") as f:
        return json.load(f)

def gerar_qr_code_image(codigo: str) -> io.BytesIO:
    """Gera a imagem do QR code em memória com alta nitidez"""
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=1,
    )
    qr.add_data(codigo)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    
    img_bytes = io.BytesIO()
    img.save(img_bytes, format="PNG")
    img_bytes.seek(0)
    return img_bytes

def desenhar_etiqueta(c: canvas.Canvas, x: float, y: float, w: float, h: float, item: Dict[str, Any]):
    """Desenha uma etiqueta individual na posição (x, y)"""
    # Borda sutil de corte
    c.setStrokeColor(colors.HexColor("#D1D5DB"))
    c.setLineWidth(0.5)
    c.rect(x + 1 * mm, y + 1 * mm, w - 2 * mm, h - 2 * mm, stroke=1, fill=0)

    codigo = item.get("codigo", "").strip()
    nome = item.get("nome", "").strip()
    unidade = item.get("unidade", "UN").strip()

    # Gera imagem do QR Code
    qr_bytes = gerar_qr_code_image(codigo if codigo else "000000")
    
    # Tamanho do QR Code dentro da etiqueta
    qr_size = min(h - 6 * mm, 22 * mm)
    qr_x = x + 3 * mm
    qr_y = y + (h - qr_size) / 2

    # Insere imagem QR
    from reportlab.lib.utils import ImageReader
    img_reader = ImageReader(qr_bytes)
    c.drawImage(img_reader, qr_x, qr_y, width=qr_size, height=qr_size, mask='auto')

    # Área de texto ao lado do QR Code
    text_x = qr_x + qr_size + 2 * mm
    text_max_w = (x + w) - text_x - 3 * mm

    # 1. Código Bimer (Grande e Negrito)
    c.setFont("Helvetica-Bold", 10)
    c.setFillColor(colors.HexColor("#1E293B"))
    c.drawString(text_x, y + h - 7 * mm, f"CÓD: {codigo}")

    # 2. Unidade
    c.setFont("Helvetica", 7)
    c.setFillColor(colors.HexColor("#64748B"))
    c.drawString(text_x, y + h - 10 * mm, f"UN: {unidade}")

    # 3. Descrição (dividida em até 3 linhas)
    c.setFont("Helvetica", 6.5)
    c.setFillColor(colors.HexColor("#0F172A"))
    
    # Quebra o nome em pedaços que caibam na largura
    palavras = nome.split()
    linhas = []
    linha_atual = ""
    for p in palavras:
        teste = f"{linha_atual} {p}".strip()
        if c.stringWidth(teste, "Helvetica", 6.5) <= text_max_w:
            linha_atual = teste
        else:
            if linha_atual:
                linhas.append(linha_atual)
            linha_atual = p
            if len(linhas) >= 2:  # Limita a 3 linhas para não invadir a borda
                break
    if linha_atual and len(linhas) < 3:
        linhas.append(linha_atual)

    desc_y = y + h - 13.5 * mm
    for linha in linhas[:3]:
        c.drawString(text_x, desc_y, linha)
        desc_y -= 2.8 * mm

def gerar_pdf_etiquetas(
    itens: Optional[List[Dict[str, Any]]] = None,
    output_path: Optional[Path] = None,
    limite: int = 24
) -> Path:
    """
    Gera o PDF com as etiquetas na folha A4.
    Gera nomes únicos com timestamp para nunca sobrescrever etiquetas anteriores
    e blinda contra erros de arquivo aberto no visualizador de PDF do Windows.
    """
    import datetime
    import shutil

    if itens is None:
        catalogo = carregar_catalogo()
        itens = [it for it in catalogo if it.get("codigo")][:limite]

    templates_dir = ROOT_DIR / "templates"
    templates_dir.mkdir(parents=True, exist_ok=True)

    # Identificador para o nome do arquivo
    primeiro_cod = str(itens[0].get("codigo", "")).strip() if itens else "lote"
    timestamp_str = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")

    if output_path:
        dest = output_path
    else:
        # Gera nome único para histórico
        dest = templates_dir / f"etiquetas_{primeiro_cod}_{timestamp_str}.pdf"

    # Salva o PDF único
    c = canvas.Canvas(str(dest), pagesize=A4)
    total = len(itens)
    for idx, item in enumerate(itens):
        page_idx = idx % PER_PAGE
        if idx > 0 and page_idx == 0:
            c.showPage()

        row = page_idx // COLS
        col = page_idx % COLS

        x = MARGIN_LEFT + col * LABEL_WIDTH
        y = PAGE_HEIGHT - MARGIN_TOP - (row + 1) * LABEL_HEIGHT

        desenhar_etiqueta(c, x, y, LABEL_WIDTH, LABEL_HEIGHT, item)

    c.save()
    print(f"[OK] PDF de etiquetas gerado com sucesso em: {dest} ({total} etiquetas)")

    # Tenta atualizar a cópia padrão sem quebrar caso esteja aberta em outro leitor
    try:
        shutil.copy2(dest, OUTPUT_DEFAULT)
    except Exception as e:
        # Se estiver aberto em outro leitor de PDF, não quebra a operação
        print(f"[AVISO] Não foi possível atualizar etiquetas_geradas.pdf fixo (arquivo em uso). Usando {dest.name}")

    return dest

if __name__ == "__main__":
    import sys
    qtd = int(sys.argv[1]) if len(sys.argv) > 1 else 24
    gerar_pdf_etiquetas(limite=qtd)
