import os
import sys
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
import pypdf

if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

output_dir = Path("data/documentos_gerados")
output_dir.mkdir(parents=True, exist_ok=True)

# =========================================================================
# LISTA INTELIGENTE DE FERRAMENTAL E EQUIPAMENTOS (BIMER & REGIONAL SC)
# =========================================================================
# 1. As 43 Ferramentas Padrão do Levantamento
# 2. Equipamentos Nobres de Refrigeração e Campo do Almoxarifado SC
# 3. Equipamentos de Segurança em Altura (NR35), Elétrica e Içamento (Corda, Cinto, etc.)
itens_inteligentes = [
    # --- GRUPO 1: ALICATES & FERRAMENTAS MANUAIS ---
    "Alicate Amperímetro Digital",
    "Alicate de Corte",
    "Alicate Universal",
    "Alicate de Bico Reto",
    "Alicate de Crimpar e Prensar Terminais",
    "Alicate de Pressão Amassador de Tubo",
    "Chave Canhão 1/4 x 10",
    "Chave Canhão 10 mm",
    "Chave Canhão 7 mm",
    "Chave Canhão 11/32\"",
    "Chave Canhão 5/16\"",
    "Chave Canhão 9 mm",
    "Chave Canhão 1/4 x 125 mm",
    "Chave Phillips Cotoco 1 1/2",
    "Chave Phillips 4 x 1/8\"",
    "Chave Phillips 6 x 1/4\"",
    "Chave Phillips Longa 14 x 1/4\" (Desmonte)",
    "Chave Phillips 3/16 x 5\"",
    "Chave Phillips 1/16 x 8\"",
    "Chave Phillips 1/4 x 5\"",
    "Chave Phillips 1/8 x 2\"",
    "Chave de Fenda Média 6 x 1/4\"",
    "Chave de Fenda Pequena 4 x 1/8\"",
    "Chave de Fenda 1/4 x 4\"",
    "Chave Inglesa 8\"",
    "Chave Inglesa 10\"",
    "Chave Inglesa 12\"",
    "Chave Inglesa 15\"",
    "Jogo de Chave Allen 1/16\" a 3/8\"",
    "Jogo de Chave Allen de 1,5 mm a 10 mm",
    "Jogo de Chave Combinada (Boca/Estrela) 6 a 15 mm",
    "Jogo de Chave Torque (Torx) T9 a T40",
    "Jogo de Bits Duplos Phillips/Fenda (DeWalt)",
    "Chave Catraca Especial p/ Válvula de Ar",
    "Arco de Serra 12\" p/ Metal (Starrett)",
    "Martelo Unha Cabo Madeira 27mm",
    "Marreta Oitavada c/ Cabo",
    "Estilete Lâmina 18mm Emborrachado",
    "Trena de Aço 5 Metros",

    # --- GRUPO 2: REFRIGERAÇÃO, VÁCUO & TESTES ---
    "Bomba de Vácuo 12 CFM Bivolt",
    "Bomba de Vácuo 7 CFM Duplo Estágio",
    "Multímetro Digital ET-2082 Minipa",
    "Caneta Detector de Tensão c/ Alarme/LED",
    "Conjunto de Manifold (R-22)",
    "Conjunto de Manifold (R-410)",
    "Vacuômetro Digital",
    "Termômetro Digital (Espeto)",
    "Balança Digital p/ Fluído Refrigerante",
    "Recolhedora de Gás Refrigerante",
    "Pente de Aleta de Aço",
    "Maçarico Portátil Bernzomatic TS8000",
    "Regulador de Pressão p/ Nitrogênio",
    "Flangeador Excêntrico c/ Catraca 1/4-3/4",
    "Kit Curvador de Tubo de Cobre (Molas)",
    "Cortador de Tubo Pequeno",
    "Cortador de Tubo 1/8 a 1.1/8",

    # --- GRUPO 3: MÁQUINAS, LIMPEZA & HIGIENIZAÇÃO ---
    "Kit Parafusadeira / Furadeira",
    "Parafusadeira a Bateria Bosch 18V",
    "Soquete Magnético 1/4\" p/ Parafusadeira",
    "Lavadora Alta Pressão 1400W 110V",
    "Pistola de Limpeza p/ Ar Condicionado",
    "Pulverizador de Pressão Manual (Limpeza)",
    "Borrifador Manual 500ml",
    "Pincel 2 Polegadas (Limpeza)",
    "Serra Copo p/ Madeira",
    "Bolsa Coletora 9.000 a 18.000 BTUs",
    "Bolsa Coletora até 30.000 BTUs",
    "Bolsa Coletora até 60.000 BTUs",
    "Mala de Ferramentas 16 Irwin Standard",

    # --- GRUPO 4: TRABALHO EM ALTURA, IÇAMENTO & SEGURANÇA ---
    "Corda Trançada Polipropileno 12mm x 20m",
    "Cinto de Segurança Tipo PQD (NR35)",
    "Talabarte Duplo c/ Absorvedor Energia",
    "Trava-Quedas p/ Corda 12mm",
    "Escada 4 Degraus - Fibra",
    "Escada de Fibra 7 Degraus",
    "Escada Extensível Alumínio/Fibra (6m)",
    "Nível em Alumínio c/ Base Magnética 35cm",
    "Extensão Elétrica Reforçada 15m (Cabo PP)",
    "Lanterna de Cabeça Recarregável USB (LED)",
    "Capacete de Segurança c/ Jugular",
    "Óculos de Proteção Especial p/ Solda",
    "Corrente Plástica de Sinalização (10m)",
    "Cones p/ Sinalização (Kit c/ 04 unid)"
]

import unicodedata

def normalizar_para_ordenacao(texto):
    """Remove acentos e converte para minúsculas para garantir ordenação alfabética A-Z perfeita"""
    return unicodedata.normalize('NFKD', texto).encode('ASCII', 'ignore').decode('ASCII').casefold()

# ORDENAÇÃO ALFABÉTICA OBRIGATÓRIA (A-Z) DE TODOS OS ITENS REAIS:
itens_inteligentes = sorted(itens_inteligentes, key=normalizar_para_ordenacao)

# Total de 83 itens pré-impressos reais e úteis!
# Preencher até 100 posições (50 por lado) com linhas pontilhadas para adições livres!
total_linhas_por_lado = 50
total_posicoes = total_linhas_por_lado * 2

lista_completa = itens_inteligentes.copy()
while len(lista_completa) < total_posicoes:
    lista_completa.append("___________________________________")

def gerar_arquivos_finais(nome_tec, mat_tec, cargo_tec, sufixo):
    # =========================================================================
    # 1. GERAÇÃO EM PDF (ReportLab) - ESTRITAMENTE 2 PÁGINAS
    # =========================================================================
    pdf_path = output_dir / f"Termo_Cautela_Patrimonial_{sufixo}.pdf"
    doc_pdf = SimpleDocTemplate(
        str(pdf_path),
        pagesize=A4,
        leftMargin=20,
        rightMargin=20,
        topMargin=15,
        bottomMargin=15
    )

    styles = getSampleStyleSheet()
    
    # Estilos Página 1
    style_empresa = ParagraphStyle('Empresa', parent=styles['Normal'], fontSize=8.5, leading=11, textColor=colors.HexColor('#64748B'), alignment=1, fontName="Helvetica-Bold")
    style_titulo = ParagraphStyle('Titulo', parent=styles['Heading1'], fontSize=12, leading=14, textColor=colors.HexColor('#1B365D'), alignment=1, fontName="Helvetica-Bold")
    style_info = ParagraphStyle('Info', parent=styles['Normal'], fontSize=8.5, leading=11, fontName="Helvetica")
    style_preambulo = ParagraphStyle('Preambulo', parent=styles['Normal'], fontSize=8.2, leading=10.5, fontName="Helvetica-Oblique", alignment=4)
    style_clausula_tit = ParagraphStyle('ClausulaTit', parent=styles['Normal'], fontSize=8.2, leading=10.2, fontName="Helvetica-Bold", textColor=colors.HexColor('#1B365D'), spaceBefore=2)
    style_clausula_txt = ParagraphStyle('ClausulaTxt', parent=styles['Normal'], fontSize=7.8, leading=9.6, fontName="Helvetica", alignment=4)
    style_decl = ParagraphStyle('Decl', parent=styles['Normal'], fontSize=8.2, leading=10.2, fontName="Helvetica-Bold", alignment=1)

    # Estilos Página 2
    style_p2_tit = ParagraphStyle('P2Tit', parent=styles['Heading2'], fontSize=11, leading=13, textColor=colors.HexColor('#1B365D'), alignment=1, fontName="Helvetica-Bold")
    style_p2_sub = ParagraphStyle('P2Sub', parent=styles['Normal'], fontSize=8.2, leading=10, textColor=colors.HexColor('#475569'), alignment=1)
    style_num = ParagraphStyle('Num', parent=styles['Normal'], fontSize=8, leading=9.5, alignment=1, fontName="Helvetica-Bold")
    style_item = ParagraphStyle('Item', parent=styles['Normal'], fontSize=7.6, leading=9.0, fontName="Helvetica")
    style_check = ParagraphStyle('Check', parent=styles['Normal'], fontSize=7.6, leading=9.0, alignment=1, fontName="Helvetica-Bold")
    style_th = ParagraphStyle('TH', parent=styles['Normal'], fontSize=8.2, leading=10, alignment=1, fontName="Helvetica-Bold", textColor=colors.HexColor('#0F172A'))

    story = []

    # ==========================
    # PÁGINA 1: CONTRATO & ASSINATURA
    # ==========================
    story.append(Paragraph("TECHCLIMA / TECHCLIMA • REGIONAL SUL (FILIAL SUL/SC)", style_empresa))
    story.append(Spacer(1, 2))
    story.append(Paragraph("TERMO DE CAUTELA, RESPONSABILIDADE PATRIMONIAL E CESSÃO DE FERRAMENTAL", style_titulo))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor('#94A3B8'), spaceAfter=4, spaceBefore=2))

    t_dados_data = [
        [
            Paragraph(f"<b>Colaborador:</b> {nome_tec}", style_info),
            Paragraph(f"<b>Matrícula:</b> {mat_tec}", style_info),
            Paragraph(f"<b>Cargo / Função:</b> {cargo_tec}", style_info),
            Paragraph("<b>Filial:</b> Filial Sul / SC", style_info)
        ]
    ]
    t_dados = Table(t_dados_data, colWidths=[205, 80, 170, 100])
    t_dados.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F1F5F9')),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t_dados)
    story.append(Spacer(1, 4))

    preambulo_texto = (
        "<b>OBJETO E FINALIDADE:</b> O presente termo formaliza a cessão, entrega, guarda provisória e responsabilidade patrimonial "
        "pelo uso das ferramentas, maquinários, instrumentos e equipamentos de propriedade da <b>TECHCLIMA / TECHCLIMA</b>, "
        "especificados nominalmente no <b>ANEXO I</b> deste documento. Os itens são disponibilizados ao colaborador em perfeito estado "
        "de conservação e funcionamento, estritamente como ferramentas de trabalho indispensáveis à execução de suas atividades profissionais."
    )
    story.append(Paragraph(preambulo_texto, style_preambulo))
    story.append(Spacer(1, 3))

    clausulas = [
        ("CLÁUSULA 1ª – DO USO EXCLUSIVO EM SERVIÇO:",
         "As ferramentas e equipamentos disponibilizados destinam-se única e exclusivamente aos serviços prestados à TECHCLIMA / TECHCLIMA, "
         "sendo expressamente vedada sua utilização para fins particulares, bem como seu empréstimo, cessão, transferência ou locação "
         "a qualquer terceiro sem prévia e formal autorização do Almoxarifado / Liderança Operacional."),

        ("CLÁUSULA 2ª – DA RESPONSABILIDADE CIVIL E TRABALHISTA (ART. 462, § 1º DA CLT):",
         "O colaborador assume total responsabilidade patrimonial pela guarda, zelo e correta conservação dos itens sob sua posse. "
         "Fica expressamente convencionado que, na ocorrência de dano decorrente de dolo ou culpa (negligência, imprudência ou imperícia), "
         "bem como no caso de extravio, perda ou desaparecimento injustificado, a empresa fica desde já autorizada a descontar o valor "
         "integral de reposição do bem diretamente em folha de pagamento ou nas verbas rescisórias, nos termos do Art. 462, § 1º da CLT."),

        ("CLÁUSULA 3ª – DO FURTO OU ROUBO (OBRIGATORIEDADE DE BOLETIM DE OCORRÊNCIA):",
         "Na hipótese de furto, roubo ou sinistro envolvendo qualquer ferramenta sob sua custódia, o colaborador obriga-se a comunicar o "
         "fato imediatamente ao Almoxarifado e à sua liderança, e lavrar formalmente o respectivo Boletim de Ocorrência Policial (B.O.) "
         "em até 24 (vinte e quatro) horas, apresentando cópia ao setor de Materiais para providências."),

        ("CLÁUSULA 4ª – DO DESGASTE NATURAL E DA SUBSTITUIÇÃO NO BALCÃO (REGRA 1:1):",
         "O desgaste normal pelo uso regular é de responsabilidade da empresa. Para substituição de qualquer item danificado ou desgastado, "
         "é mandatório que o colaborador entregue fisicamente a ferramenta danificada no balcão do Almoxarifado (Regra 1:1), "
         "formalizando o respectivo Termo de Devolução de Peça Danificada."),

        ("CLÁUSULA 5ª – DA DEVOLUÇÃO INTEGRAL OBRIGATÓRIA (RESCISÃO OU REMANEJAMENTO):",
         "Na rescisão do contrato de trabalho (qualquer que seja o motivo), licença prolongada, transferência ou alteração de função, "
         "o colaborador obriga-se a devolver integralmente e de imediato todo o ferramental constante no ANEXO I ao Almoxarifado, "
         "no mesmo estado em que recebeu, sob pena de apropriação indébita."),

        ("CLÁUSULA 6ª – DAS AUDITORIAS E VISTORIAS PERIÓDICAS:",
         "O colaborador compromete-se a apresentar todos os itens sob sua cautela para conferências físicas ou validações fotográficas "
         "periódicas sempre que requisitado pelo setor de Materiais / Logística.")
    ]

    for tit, txt in clausulas:
        story.append(Paragraph(f"<b>{tit}</b>", style_clausula_tit))
        story.append(Paragraph(txt, style_clausula_txt))

    story.append(Spacer(1, 6))
    story.append(Paragraph("E por estarem de pleno e mútuo acordo com todas as condições, firmam o presente termo.", style_decl))
    story.append(Spacer(1, 10))

    data_extenso = "Filial Sul, _____ de ____________________ de 2026."
    story.append(Paragraph(f"<b>{data_extenso}</b>", ParagraphStyle('DataC', parent=styles['Normal'], fontSize=8.5, alignment=1)))
    story.append(Spacer(1, 14))

    sig_data = [
        [
            Paragraph(f"____________________________________________________<br/><b>Assinatura do Colaborador / Técnico</b><br/>{nome_tec}", ParagraphStyle('S1', parent=styles['Normal'], fontSize=8, leading=10, alignment=1)),
            Paragraph("____________________________________________________<br/><b>Tony Costa • Almoxarifado / Logística SC</b><br/>TechClima Logística", ParagraphStyle('S2', parent=styles['Normal'], fontSize=8, leading=10, alignment=1))
        ]
    ]
    t_sig = Table(sig_data, colWidths=[275, 280])
    t_sig.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('TOPPADDING', (0,0), (-1,-1), 0),
        ('BOTTOMPADDING', (0,0), (-1,-1), 0),
    ]))
    story.append(t_sig)

    # ==========================
    # PÁGINA 2: QUEBRA DE PÁGINA E TABELA INTELIGENTE (100 POSIÇÕES)
    # ==========================
    story.append(PageBreak())

    story.append(Paragraph("<b>ANEXO I – INVENTÁRIO FÍSICO DE FERRAMENTAS & COMPROVANTE DE RECEBIMENTO</b>", style_p2_tit))
    story.append(Paragraph(f"<b>Colaborador:</b> {nome_tec} &nbsp;|&nbsp; <b>Matrícula:</b> {mat_tec} &nbsp;|&nbsp; <b>Base:</b> Regional SC &nbsp;|&nbsp; <b>Data:</b> ____/____/2026", style_p2_sub))
    story.append(Paragraph("<i>Marque [X] na coluna 'Recebido?' para confirmar a posse. Linhas suplementares destinam-se a acréscimos futuros de ferramentas.</i>", ParagraphStyle('ObsP2', parent=styles['Normal'], fontSize=7.2, leading=8.5, alignment=1, textColor=colors.HexColor('#64748B'))))
    story.append(Spacer(1, 2))

    col_widths = [26, 188, 63, 26, 188, 64] # Total = 555 pt

    table_data = [
        [
            Paragraph("Nº", style_th),
            Paragraph("Ferramenta / Equipamento (Lado A)", style_th),
            Paragraph("Recebido?", style_th),
            Paragraph("Nº", style_th),
            Paragraph("Ferramenta / Equipamento (Lado B)", style_th),
            Paragraph("Recebido?", style_th)
        ]
    ]

    lado_a = lista_completa[:total_linhas_por_lado]
    lado_b = lista_completa[total_linhas_por_lado:]

    for i in range(total_linhas_por_lado):
        num_a = str(i + 1)
        item_a = lado_a[i]
        num_b = str(i + 1 + total_linhas_por_lado)
        item_b = lado_b[i]

        table_data.append([
            Paragraph(num_a, style_num),
            Paragraph(item_a, style_item),
            Paragraph("[  ] SIM", style_check),
            Paragraph(num_b, style_num),
            Paragraph(item_b, style_item),
            Paragraph("[  ] SIM", style_check)
        ])

    t_grid = Table(table_data, colWidths=col_widths, repeatRows=1)
    t_grid.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#E2E8F0')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 1.1),
        ('BOTTOMPADDING', (0,0), (-1,-1), 1.1),
        ('LEFTPADDING', (0,0), (-1,-1), 2),
        ('RIGHTPADDING', (0,0), (-1,-1), 2),
    ]))
    story.append(t_grid)
    story.append(Spacer(1, 3))

    rubrica_data = [
        [
            Paragraph("<b>Rubrica do Colaborador:</b> ___________________________", ParagraphStyle('R1', parent=styles['Normal'], fontSize=7.5, alignment=0)),
            Paragraph("<b>Visto do Almoxarifado:</b> ___________________________", ParagraphStyle('R2', parent=styles['Normal'], fontSize=7.5, alignment=2))
        ]
    ]
    t_rub = Table(rubrica_data, colWidths=[275, 280])
    t_rub.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 0),
        ('BOTTOMPADDING', (0,0), (-1,-1), 0),
    ]))
    story.append(t_rub)

    doc_pdf.build(story)
    
    # Validar contagem exata de páginas
    reader = pypdf.PdfReader(str(pdf_path))
    num_pags = len(reader.pages)
    print(f"PDF {sufixo}: {num_pags} página(s) gerada(s)")
    if num_pags != 2:
        print(f"ALERTA: PDF {sufixo} tem {num_pags} páginas, esperado 2!")

    # =========================================================================
    # 2. GERAÇÃO EM DOCX (Word)
    # =========================================================================
    docx_path = output_dir / f"Termo_Cautela_Patrimonial_{sufixo}.docx"
    doc_word = Document()
    for s in doc_word.sections:
        s.top_margin = Inches(0.4)
        s.bottom_margin = Inches(0.4)
        s.left_margin = Inches(0.4)
        s.right_margin = Inches(0.4)

    p_t = doc_word.add_paragraph()
    p_t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_sub = p_t.add_run("TECHCLIMA / TECHCLIMA • REGIONAL SUL (FILIAL SUL/SC)\n")
    r_sub.font.size = Pt(8.5)
    r_sub.font.color.rgb = RGBColor(100, 116, 139)
    r_sub.bold = True
    r_tit = p_t.add_run("TERMO DE CAUTELA, RESPONSABILIDADE PATRIMONIAL E CESSÃO DE FERRAMENTAL")
    r_tit.font.size = Pt(12)
    r_tit.font.color.rgb = RGBColor(27, 54, 93)
    r_tit.bold = True

    t_h = doc_word.add_table(rows=1, cols=4)
    t_h.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t_h.rows[0].cells
    c[0].text = f"Colaborador: {nome_tec}"
    c[1].text = f"Matrícula: {mat_tec}"
    c[2].text = f"Cargo: {cargo_tec}"
    c[3].text = "Filial: Filial Sul / SC"
    for cell in c:
        cell.paragraphs[0].runs[0].font.size = Pt(8.5)
        cell.paragraphs[0].runs[0].bold = True
        shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="F1F5F9"/>')
        cell._tc.get_or_add_tcPr().append(shd)

    p_pre = doc_word.add_paragraph()
    p_pre.paragraph_format.space_before = Pt(4)
    p_pre.paragraph_format.space_after = Pt(4)
    r_pre = p_pre.add_run(preambulo_texto.replace("<b>", "").replace("</b>", ""))
    r_pre.font.size = Pt(8.2)
    r_pre.font.italic = True

    for tit, txt in clausulas:
        p_c = doc_word.add_paragraph()
        p_c.paragraph_format.space_before = Pt(2)
        p_c.paragraph_format.space_after = Pt(1)
        r_ct = p_c.add_run(tit + " ")
        r_ct.bold = True
        r_ct.font.size = Pt(8.2)
        r_ct.font.color.rgb = RGBColor(27, 54, 93)
        r_ctx = p_c.add_run(txt)
        r_ctx.font.size = Pt(7.8)

    p_dec = doc_word.add_paragraph()
    p_dec.paragraph_format.space_before = Pt(4)
    p_dec.paragraph_format.space_after = Pt(6)
    p_dec.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_d = p_dec.add_run(f"{data_extenso}\nE por estarem de pleno acordo, firmam o presente termo.")
    r_d.font.size = Pt(8.2)
    r_d.bold = True

    t_s = doc_word.add_table(rows=1, cols=2)
    t_s.alignment = WD_TABLE_ALIGNMENT.CENTER
    s0 = t_s.rows[0].cells[0]
    s1 = t_s.rows[0].cells[1]
    s0.text = f"__________________________________________________\nAssinatura do Colaborador\n{nome_tec}"
    s1.text = "__________________________________________________\nTony Costa • Almoxarifado / Logística SC\nTechClima Logística"
    for cell in [s0, s1]:
        cell.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        cell.paragraphs[0].runs[0].font.size = Pt(8)

    # Quebra de Página
    doc_word.add_page_break()

    # Página 2 no Word
    p_a = doc_word.add_paragraph()
    p_a.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_at = p_a.add_run("ANEXO I – INVENTÁRIO FÍSICO DE FERRAMENTAS & COMPROVANTE DE RECEBIMENTO\n")
    r_at.bold = True
    r_at.font.size = Pt(11)
    r_at.font.color.rgb = RGBColor(27, 54, 93)
    r_as = p_a.add_run(f"Colaborador: {nome_tec} | Matrícula: {mat_tec} | Data da Conferência: ____/____/2026\n")
    r_as.font.size = Pt(8.2)
    r_ax = p_a.add_run("Marque [X] na coluna 'Recebido?' para confirmar a posse. Linhas suplementares destinam-se a acréscimos futuros de ferramentas.")
    r_ax.font.size = Pt(7.2)
    r_ax.font.italic = True

    t_w = doc_word.add_table(rows=1, cols=6)
    t_w.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = t_w.rows[0].cells
    hdr[0].text = "Nº"
    hdr[1].text = "Ferramenta / Equipamento (Lado A)"
    hdr[2].text = "Recebido?"
    hdr[3].text = "Nº"
    hdr[4].text = "Ferramenta / Equipamento (Lado B)"
    hdr[5].text = "Recebido?"

    for cell in hdr:
        cell.paragraphs[0].runs[0].font.size = Pt(7.5)
        cell.paragraphs[0].runs[0].font.bold = True
        shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="E2E8F0"/>')
        cell._tc.get_or_add_tcPr().append(shd)

    for i in range(total_linhas_por_lado):
        row_c = t_w.add_row().cells
        row_c[0].text = str(i + 1)
        row_c[1].text = lado_a[i]
        row_c[2].text = "[   ] SIM"
        row_c[3].text = str(i + 1 + total_linhas_por_lado)
        row_c[4].text = lado_b[i]
        row_c[5].text = "[   ] SIM"
        for idx_cell, cell in enumerate(row_c):
            cell.paragraphs[0].runs[0].font.size = Pt(7)
            if idx_cell in [0, 2, 3, 5]:
                cell.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc_word.add_paragraph()
    t_rub = doc_word.add_table(rows=1, cols=2)
    t_rub.alignment = WD_TABLE_ALIGNMENT.CENTER
    r0 = t_rub.rows[0].cells[0]
    r1 = t_rub.rows[0].cells[1]
    r0.text = "Rubrica do Colaborador: ___________________________"
    r1.text = "Visto do Almoxarifado: ___________________________"
    for cell in [r0, r1]:
        cell.paragraphs[0].runs[0].font.size = Pt(7.5)
    r1.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.RIGHT

    doc_word.save(str(docx_path))
    print(f"Gerado DOCX ({sufixo}): {docx_path}")

if __name__ == "__main__":
    # Executar gerações de exemplo se rodado diretamente
    gerar_arquivos_finais("Marcos da Silva Cardoso", "7263", "Operação / Técnico", "Marcos_Cardoso")
    gerar_arquivos_finais("________________________________________", "_________", "____________________", "MODELO_GERAL")
