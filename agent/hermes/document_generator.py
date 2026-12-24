"""
Módulo de Geração de Documentos do Hermes Agent:
- Geração de Relatórios e Romaneios em PDF (via ReportLab)
- Geração de Planilhas Excel .xlsx Formatadas (via OpenPyXL)
- Geração de Cards Visuais em Imagem .png (via Pillow/PIL)
"""
import os
from pathlib import Path
from datetime import datetime
from typing import List, Dict, Any, Optional

ROOT_DIR = Path(__file__).parent.parent.parent
OUTPUT_DIR = ROOT_DIR / "data" / "documentos_gerados"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

def gerar_pdf_relatorio(titulo: str, cabecalhos: List[str], linhas: List[List[Any]], nome_arquivo: Optional[str] = None, observacao: str = "") -> str:
    """
    Gera um relatório profissional em PDF com cabeçalho TechClima, tabela zebrada e sumário executivo.
    Retorna o caminho absoluto do arquivo PDF gerado.
    """
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

    if not nome_arquivo:
        data_str = datetime.now().strftime("%Y%m%d_%H%M%S")
        nome_arquivo = f"Relatorio_{data_str}.pdf"
    if not nome_arquivo.endswith(".pdf"):
        nome_arquivo += ".pdf"

    caminho = OUTPUT_DIR / nome_arquivo
    doc = SimpleDocTemplate(str(caminho), pagesize=A4, rightMargin=30, leftMargin=30, topMargin=30, bottomMargin=30)
    story = []
    styles = getSampleStyleSheet()

    # Estilos customizados
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontSize=18,
        leading=22,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=6
    )
    meta_style = ParagraphStyle(
        'DocMeta',
        parent=styles['Normal'],
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#64748b"),
        spaceAfter=14
    )
    body_style = ParagraphStyle(
        'DocBody',
        parent=styles['Normal'],
        fontSize=10,
        leading=13,
        textColor=colors.HexColor("#334155")
    )

    # 1. Cabeçalho Corporativo
    story.append(Paragraph(f"<b>TECHCLIMA</b> — Climatização & Logística", meta_style))
    story.append(Paragraph(titulo, title_style))
    agora = datetime.now().strftime("%d/%m/%Y às %H:%M")
    story.append(Paragraph(f"Gerado automaticamente pelo Hermes Agent em {agora}", meta_style))

    if observacao:
        story.append(Paragraph(f"<b>Nota:</b> {observacao}", body_style))
        story.append(Spacer(1, 10))

    # 2. Tabela de Dados
    table_data = [cabecalhos] + [[str(cell) for cell in row] for row in linhas]
    t = Table(table_data, colWidths=None)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#1e293b")),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 8),
        ('TOPPADDING', (0, 0), (-1, 0), 8),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 9),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.HexColor("#f8fafc"), colors.HexColor("#f1f5f9")]),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 1), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 6),
    ]))
    story.append(t)
    story.append(Spacer(1, 20))
    story.append(Paragraph("<i>Documento de controle interno — TechClima Logística & Almoxarifado</i>", meta_style))

    doc.build(story)
    return str(caminho)

def gerar_planilha_excel(titulo: str, cabecalhos: List[str], linhas: List[List[Any]], nome_arquivo: Optional[str] = None) -> str:
    """
    Gera uma planilha Excel .xlsx profissional e estilizada com cabeçalhos e auto-ajuste de colunas.
    Retorna o caminho absoluto do arquivo .xlsx gerado.
    """
    import openpyxl
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter

    if not nome_arquivo:
        data_str = datetime.now().strftime("%Y%m%d_%H%M%S")
        nome_arquivo = f"Planilha_{data_str}.xlsx"
    if not nome_arquivo.endswith(".xlsx"):
        nome_arquivo += ".xlsx"

    caminho = OUTPUT_DIR / nome_arquivo
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Dados"

    # Estilos
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(name="Arial", size=11, bold=True, color="FFFFFF")
    data_font = Font(name="Arial", size=10)
    thin_border = Border(
        left=Side(style='thin', color='CBD5E1'),
        right=Side(style='thin', color='CBD5E1'),
        top=Side(style='thin', color='CBD5E1'),
        bottom=Side(style='thin', color='CBD5E1')
    )

    # Escreve Cabeçalho
    for col_num, h in enumerate(cabecalhos, 1):
        cell = ws.cell(row=1, column=col_num, value=h)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = thin_border
    ws.row_dimensions[1].height = 25

    # Escreve Linhas
    for r_idx, row in enumerate(linhas, 2):
        ws.row_dimensions[r_idx].height = 20
        fill_cor = "F8FAFC" if r_idx % 2 == 0 else "FFFFFF"
        row_fill = PatternFill(start_color=fill_cor, end_color=fill_cor, fill_type="solid")

        for c_idx, val in enumerate(row, 1):
            cell = ws.cell(row=r_idx, column=c_idx, value=val)
            cell.font = data_font
            cell.fill = row_fill
            cell.border = thin_border
            cell.alignment = Alignment(vertical="center")

    # Ajuste automático de largura de colunas
    for col in ws.columns:
        max_len = max(len(str(cell.value or '')) for cell in col)
        col_letter = get_column_letter(col[0].column)
        ws.column_dimensions[col_letter].width = max(max_len + 4, 12)

    wb.save(str(caminho))
    return str(caminho)

def gerar_card_imagem(titulo: str, linhas_destaque: List[str], subtitulo: str = "TECHCLIMA — LOGÍSTICA & ESTOQUE", nome_arquivo: Optional[str] = None) -> str:
    """
    Gera uma imagem / card visual elegante (1080x720) com tema escuro e dados destacados.
    Retorna o caminho absoluto do arquivo .png gerado.
    """
    from PIL import Image, ImageDraw, ImageFont

    if not nome_arquivo:
        data_str = datetime.now().strftime("%Y%m%d_%H%M%S")
        nome_arquivo = f"Card_{data_str}.png"
    if not nome_arquivo.endswith(".png"):
        nome_arquivo += ".png"

    caminho = OUTPUT_DIR / nome_arquivo
    width, height = 1080, 720
    img = Image.new("RGB", (width, height), color="#0f172a")
    draw = ImageDraw.Draw(img)

    # Borda sutil interna
    draw.rectangle([20, 20, width - 20, height - 20], outline="#334155", width=2)

    # Faixa superior
    draw.rectangle([40, 40, width - 40, 110], fill="#1e293b")
    draw.text((60, 55), subtitulo.upper(), fill="#38bdf8")
    draw.text((60, 80), f"Emitido em: {datetime.now().strftime('%d/%m/%Y %H:%M')}", fill="#94a3b8")

    # Título Principal
    draw.text((60, 140), titulo, fill="#f8fafc")

    # Linhas de destaque
    y = 220
    for linha in linhas_destaque:
        # Caixa de item
        draw.rectangle([60, y, width - 60, y + 55], fill="#1e293b", outline="#475569", width=1)
        draw.text((80, y + 16), f"•  {linha}", fill="#e2e8f0")
        y += 70
        if y > height - 100:
            break

    # Rodapé
    draw.text((60, height - 60), "Hermes Copilot • MVP Logística TechClima", fill="#64748b")

    img.save(str(caminho), format="PNG")
    return str(caminho)
