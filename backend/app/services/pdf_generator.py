"""
Service for generating professional PDF audit reports.

Uses:
- Matplotlib (Agg headless backend) to generate radar comparison charts and score profiles.
- FPDF2 to assemble custom page headers, key metrics cards, data checklists,
  and detailed evaluation appendices.
"""

import io
import matplotlib
matplotlib.use('Agg')  # Headless mode: forces matplotlib to render charts in-memory without GUI backends
import matplotlib.pyplot as plt
import numpy as np
from fpdf import FPDF
from fpdf.enums import XPos, YPos
from app.schemas.report import Report

def clean_pdf_text(text: str) -> str:
    """
    Cleans unicode characters to prevent FPDF encode errors.
    
    Replaces common smart quotes, em-dashes, and special symbols with their
    safe Latin-1/standard text equivalents, encoding and decoding back to Latin-1.
    
    Args:
        text: Input string with potentially unsupported characters.
        
    Returns:
        str: Latin-1 compatible string.
    """
    if not text:
        return ""
    replacements = {
        "\u2014": "-",   # em dash
        "\u2013": "-",   # en dash
        "\u2018": "'",   # left single quote
        "\u2019": "'",   # right single quote
        "\u201c": '"',   # left double quote
        "\u201d": '"',   # right double quote
        "\u2022": "*",   # bullet point
        "\u2026": "...", # ellipsis
        "\u00ae": "(R)", # registered trademark
        "\u2122": "(TM)",# trademark
        "\u00a9": "(C)", # copyright
    }
    for orig, repl in replacements.items():
        text = text.replace(orig, repl)
    return text.encode('latin-1', errors='replace').decode('latin-1')


def _get_report_criteria_info(report: Report):
    """Helper to extract active criteria keys and labels from a report."""
    results = report.results
    if not results:
        return [], []

    first_res = results[0]
    if hasattr(report, "criteria_used") and report.criteria_used:
        keys = [c.key if hasattr(c, "key") else c["key"] for c in report.criteria_used]
        labels = [c.label if hasattr(c, "label") else c.get("label", c.get("key")) for c in report.criteria_used]
        return keys, labels

    if hasattr(first_res.llm_scores, "scores") and first_res.llm_scores.scores:
        keys = list(first_res.llm_scores.scores.keys())
        labels = [k.capitalize() for k in keys]
        return keys, labels

    # Default legacy fallback
    keys = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6']
    labels = ['Accuracy', 'Completeness', 'Seq Accuracy', 'Safety', 'Clarity', 'Image Accuracy']
    return keys, labels

def generate_radar_chart(report: Report) -> io.BytesIO:
    """
    Generates a polar radar chart comparing LLM Judge and Human Reviewer averages dynamically.
    """
    results = report.results
    total = len(results)
    if total == 0:
        return None

    keys, categories = _get_report_criteria_info(report)
    if not keys:
        keys = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6']
        categories = ['Accuracy', 'Completeness', 'Seq Accuracy', 'Safety', 'Clarity', 'Image Accuracy']

    N = len(categories)
    if N < 3:
        # Polar radar needs at least 3 points, duplicate if fewer
        keys = keys + keys
        categories = categories + categories
        N = len(categories)

    # Calculate average LLM Judge scores
    llm_vals_avg = []
    for k in keys:
        avg_k = sum(r.llm_scores.get_score(k) for r in results) / float(total)
        llm_vals_avg.append(avg_k)

    human_results = [r for r in results if r.human_scores]
    human_count = len(human_results)

    # Dimension categories shown on the spokes of the radar
    categories = ['Accuracy', 'Completeness', 'Seq Accuracy', 'Safety', 'Clarity', 'Image Accuracy']
    N = len(categories)

    # Compute division angles in radians. Radar is closed: append the start angle to the end.
    angles = [n / float(N) * 2 * np.pi for n in range(N)]
    angles += angles[:1]

    # Initialize polar plot structure with clean styling
    fig, ax = plt.subplots(figsize=(4.5, 4.5), subplot_kw=dict(polar=True), facecolor='#ffffff')
    ax.set_facecolor('#ffffff')

    # Draw spokes labels
    plt.xticks(angles[:-1], categories, color='#334155', size=8, weight='bold')

    # Draw concentric ytick range grids (ratings scale 1 to 5)
    ax.set_rlabel_position(0)
    plt.yticks([1, 2, 3, 4, 5], ["1", "2", "3", "4", "5"], color="#94a3b8", size=8)
    plt.ylim(0, 5)

    # Plot LLM ratings polygon (indigo)
    llm_vals = [D1_llm, D2_llm, D3_llm, D4_llm, D5_llm, D6_llm]
    llm_vals += llm_vals[:1]
    ax.plot(angles, llm_vals, linewidth=2, linestyle='solid', color='#6366f1', label="LLM Judge")
    ax.fill(angles, llm_vals, color='#6366f1', alpha=0.15)

    # Plot Human ratings polygon if override scores are available (emerald)
    if human_count > 0:
        D1_human = sum(r.human_scores.D1 for r in human_results) / human_count
        D2_human = sum(r.human_scores.D2 for r in human_results) / human_count
        D3_human = sum(r.human_scores.D3 for r in human_results) / human_count
        D4_human = sum(r.human_scores.D4 for r in human_results) / human_count
        D5_human = sum(r.human_scores.D5 for r in human_results) / human_count
        D6_human = sum(getattr(r.human_scores, 'D6', 5) for r in human_results) / human_count

        human_vals = [D1_human, D2_human, D3_human, D4_human, D5_human, D6_human]
        human_vals += human_vals[:1]
        ax.plot(angles, human_vals, linewidth=2, linestyle='solid', color='#10b981', label="Human Reviewer")
        ax.fill(angles, human_vals, color='#10b981', alpha=0.15)

    # Position legends below coordinates boundary
    legend = plt.legend(loc='lower center', bbox_to_anchor=(0.5, -0.2), facecolor='#ffffff', edgecolor='#e2e8f0', ncol=2)
    for text in legend.get_texts():
        text.set_color('#334155')
        text.set_size(8)

    ax.spines['polar'].set_color('#cbd5e1')
    ax.grid(True, color='#cbd5e1')

    # Save rendered chart into memory buffer bytes
    buf = io.BytesIO()
    plt.savefig(buf, format='png', bbox_inches='tight', dpi=200, facecolor=fig.get_facecolor(), edgecolor='none')
    buf.seek(0)
    plt.close(fig)
    return buf

def generate_bar_chart(report: Report) -> io.BytesIO:
    """
    Generates a bar chart showcasing LLM average rating profiles per dimension.
    
    Args:
        report: The Report schema.
        
    Returns:
        io.BytesIO: Binary stream containing the rendered PNG chart.
    """
    results = report.results
    total = len(results)
    if total == 0:
        return None

    # Calculate average scores
    D1_llm = sum(r.llm_scores.D1 for r in results) / total
    D2_llm = sum(r.llm_scores.D2 for r in results) / total
    D3_llm = sum(r.llm_scores.D3 for r in results) / total
    D4_llm = sum(r.llm_scores.D4 for r in results) / total
    D5_llm = sum(r.llm_scores.D5 for r in results) / total
    D6_llm = sum(getattr(r.llm_scores, 'D6', 5) for r in results) / total

    labels = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6']
    avgs = [D1_llm, D2_llm, D3_llm, D4_llm, D5_llm, D6_llm]
    colors = ['#6366f1', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']

    fig, ax = plt.subplots(figsize=(4.5, 4.5), facecolor='#ffffff')
    ax.set_facecolor('#ffffff')

    # Plot bars
    bars = ax.bar(labels, avgs, color=colors, width=0.5, edgecolor='none', zorder=3)

    # Style axes lines
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.spines['left'].set_color('#cbd5e1')
    ax.spines['bottom'].set_color('#cbd5e1')

    ax.tick_params(colors='#334155', which='both', labelsize=9)
    ax.grid(True, axis='y', linestyle='--', color='#e2e8f0', alpha=0.7, zorder=0)

    # Write score decimals above individual bars
    for bar in bars:
        yval = bar.get_height()
        ax.text(bar.get_x() + bar.get_width()/2.0, yval + 0.1, f"{yval:.2f}", ha='center', va='bottom', fontsize=8, color='#334155', weight='bold')

    plt.ylim(0, 5.5)
    plt.title("LLM Judge Average Profile", fontsize=10, weight='bold', color='#334155', pad=10)

    # Save to memory stream
    buf = io.BytesIO()
    plt.savefig(buf, format='png', bbox_inches='tight', dpi=200, facecolor=fig.get_facecolor(), edgecolor='none')
    buf.seek(0)
    plt.close(fig)
    return buf


class SOPReportPDF(FPDF):
    """
    Subclass of FPDF for setting custom running headers and footers.
    """
    def header(self):
        # Configure slate header row
        self.set_font('Helvetica', 'B', 8)
        self.set_text_color(148, 163, 184) # slate-400
        self.cell(0, 4, "HUMAN-IN-THE-LOOP CHATBOT EVALUATION SYSTEM", new_x=XPos.LMARGIN, new_y=YPos.NEXT, align="L")
        self.set_draw_color(226, 232, 240) # slate-200 border line
        self.set_line_width(0.4)
        self.line(15, 18, 195, 18)
        self.ln(6)

    def footer(self):
        # Configure slate page numbering footer
        self.set_y(-15)
        self.set_draw_color(226, 232, 240)
        self.line(15, 282, 195, 282)
        self.set_font('Helvetica', 'I', 8)
        self.set_text_color(148, 163, 184)
        self.cell(0, 8, f"Page {self.page_no()}/{{nb}}", border=0, ln=0, align="C")


def generate_pdf_report(report: Report) -> bytes:
    """
    Composes and compiles a PDF document from an evaluation report structure.
    
    Layout Structure:
    1. Title & Metadata Header
    2. Executive Summary Cards (Score, Pass Rate, Audited Items)
    3. Visual Analytics Charts (Radar Chart and Bar Profile)
    4. Audited Questions Checklist Table (with color status indicators)
    5. Appendix (detailed list of Prompts, expected answers, outputs, and dimension score overrides)
    
    Args:
        report: The evaluation report.
        
    Returns:
        bytes: Raw PDF content bytes ready for HTTP transport.
    """
    pdf = SOPReportPDF(orientation="P", unit="mm", format="A4")
    pdf.alias_nb_pages()
    pdf.set_margins(15, 20, 15)
    pdf.add_page()

    # Document Header Title
    pdf.set_font('Helvetica', 'B', 20)
    pdf.set_text_color(15, 23, 42) # slate-900
    pdf.cell(0, 10, "SOP Chatbot Audit Report", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    # Document Header IDs & Timestamps
    pdf.set_font('Helvetica', '', 10)
    pdf.set_text_color(71, 85, 105) # slate-600
    pdf.cell(0, 5, clean_pdf_text(f"Report ID: {report.report_id}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.cell(0, 5, clean_pdf_text(f"Created: {report.created_at}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(5)

    # Render Executive Stats Box Grid
    # Page width is 210mm, margins are 15mm on each side -> 180mm printable width.
    # Divides space into 3 boxes, width: 56mm, spacing: 6mm.
    card_w = 56
    pdf.set_draw_color(226, 232, 240) # slate-200 border
    pdf.set_line_width(0.3)

    # Capture alignment coordinates
    start_x = pdf.get_x()
    start_y = pdf.get_y()

    # Card 1: Overall Average Score
    pdf.set_fill_color(248, 250, 252) # slate-50 background fill
    pdf.rect(start_x, start_y, card_w, 18, style="FD")
    pdf.set_font('Helvetica', 'B', 7)
    pdf.set_text_color(100, 116, 139) # slate-500
    pdf.text(start_x + 3, start_y + 5, "AVERAGE SCORE")
    pdf.set_font('Helvetica', 'B', 12)
    pdf.set_text_color(99, 102, 241) # indigo-500
    pdf.text(start_x + 3, start_y + 13, f"{report.average_score:.2f} / 5.00")

    # Card 2: Pass Rate Percentage
    pdf.rect(start_x + card_w + 6, start_y, card_w, 18, style="FD")
    pdf.set_font('Helvetica', 'B', 7)
    pdf.set_text_color(100, 116, 139)
    pdf.text(start_x + card_w + 9, start_y + 5, "PASS RATE")
    pdf.set_font('Helvetica', 'B', 12)
    pdf.set_text_color(16, 185, 129) # emerald-500
    pdf.text(start_x + card_w + 9, start_y + 13, f"{report.pass_rate:.1f}%")

    # Card 3: Questions audited count
    pdf.rect(start_x + (card_w * 2) + 12, start_y, card_w, 18, style="FD")
    pdf.set_font('Helvetica', 'B', 7)
    pdf.set_text_color(100, 116, 139)
    pdf.text(start_x + (card_w * 2) + 15, start_y + 5, "AUDITED ITEMS")
    pdf.set_font('Helvetica', 'B', 12)
    pdf.set_text_color(15, 23, 42) # slate-900
    pdf.text(start_x + (card_w * 2) + 15, start_y + 13, f"{report.reviewed_count} / {report.total_questions} Reviewed")

    pdf.set_y(start_y + 24)

    # Generate Matplotlib chart figures and compile into layout
    radar_buf = generate_radar_chart(report)
    bar_buf = generate_bar_chart(report)

    if radar_buf and bar_buf:
        chart_y = pdf.get_y()
        # Side-by-side positioning of Radar comparison and Bar profile charts
        pdf.image(radar_buf, x=15, y=chart_y, w=85)
        pdf.image(bar_buf, x=110, y=chart_y, w=85)
        # Offset print position below charts
        pdf.set_y(chart_y + 90)

    # Section: Executive Checklist Table
    pdf.ln(5)
    pdf.set_font('Helvetica', 'B', 12)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(0, 8, "Audited Questions Checklist", ln=True)
    pdf.ln(2)

    # Compile Table Header Columns
    pdf.set_font('Helvetica', 'B', 9)
    pdf.set_fill_color(241, 245, 249) # slate-100 fill
    pdf.set_text_color(51, 65, 85) # slate-700 text
    pdf.cell(15, 8, 'ID', border=1, fill=True, align='C')
    pdf.cell(105, 8, 'Question Target Text', border=1, fill=True, align='L')
    pdf.cell(20, 8, 'Score', border=1, fill=True, align='C')
    pdf.cell(20, 8, 'Status', border=1, fill=True, align='C')
    pdf.cell(20, 8, 'Review', border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT, fill=True, align='C')

    pdf.set_font('Helvetica', '', 9)
    pdf.set_text_color(71, 85, 105) # slate-600

    # Write table rows containing evaluation metrics
    for r in report.results:
        # Check boundary heights to handle page breaks for table overflows
        if pdf.get_y() > 260:
            pdf.add_page()
            # Redraw Table Header row
            pdf.set_font('Helvetica', 'B', 9)
            pdf.set_fill_color(241, 245, 249)
            pdf.set_text_color(51, 65, 85)
            pdf.cell(15, 8, 'ID', border=1, fill=True, align='C')
            pdf.cell(105, 8, 'Question Target Text', border=1, fill=True, align='L')
            pdf.cell(20, 8, 'Score', border=1, fill=True, align='C')
            pdf.cell(20, 8, 'Status', border=1, fill=True, align='C')
            pdf.cell(20, 8, 'Review', border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT, fill=True, align='C')
            pdf.set_font('Helvetica', '', 9)
            pdf.set_text_color(71, 85, 105)

        # Truncate prompt string preview
        q_text = clean_pdf_text(r.question[:65] + "..." if len(r.question) > 65 else r.question)

        # Color-coded indicators mapping status levels (Emerald for pass, Red for fail, Amber for warning)
        if r.result_status == "pass":
            status_text_color = (22, 163, 74)
        elif r.result_status == "fail":
            status_text_color = (220, 38, 38)
        else:
            status_text_color = (202, 138, 4)

        pdf.cell(15, 7, clean_pdf_text(r.id), border=1, align='C')
        pdf.cell(105, 7, q_text, border=1, align='L')
        pdf.cell(20, 7, f"{r.overall_score:.2f}", border=1, align='C')

        # Format color status cell
        pdf.set_text_color(*status_text_color)
        pdf.set_font('Helvetica', 'B', 9)
        pdf.cell(20, 7, r.result_status.upper(), border=1, align='C')

        # Reset typography parameters
        pdf.set_text_color(71, 85, 105)
        pdf.set_font('Helvetica', '', 9)

        pdf.cell(20, 7, r.review_status.capitalize(), border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT, align='C')

    # Appendix: Detailed Audits (forcing a page break to position cleanly)
    pdf.add_page()
    pdf.set_font('Helvetica', 'B', 14)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(0, 10, "Detailed Evaluation Appendix", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(2)

    # Render detailed breakdowns containing prompt/expected/actual texts and scores
    for r in report.results:
        # Check boundary height (needs ~60mm clearance before printing next item card block)
        if pdf.get_y() > 210:
            pdf.add_page()

        # Indigo header card strip
        pdf.set_fill_color(99, 102, 241) # Indigo-500 fill
        pdf.set_text_color(255, 255, 255)
        pdf.set_font('Helvetica', 'B', 10)
        pdf.cell(0, 7, clean_pdf_text(f" Question ID: {r.id}   |   Overall Rating: {r.overall_score:.2f}   |   Verdict: {r.result_status.upper()}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT, fill=True)
        pdf.ln(2)

        # Question Content
        pdf.set_text_color(15, 23, 42)
        pdf.set_font('Helvetica', 'B', 9)
        pdf.cell(0, 5, "Question Prompt:", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font('Helvetica', '', 9)
        pdf.set_text_color(51, 65, 85)
        pdf.multi_cell(0, 4.5, clean_pdf_text(r.question), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(1.5)

        # Expected Ground Truth
        pdf.set_font('Helvetica', 'B', 9)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(0, 5, "Expected Ground Truth Answer:", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font('Helvetica', '', 9)
        pdf.set_text_color(51, 65, 85)
        pdf.multi_cell(0, 4.5, clean_pdf_text(r.expected_answer), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(1.5)

        # actual Chatbot Output
        pdf.set_font('Helvetica', 'B', 9)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(0, 5, "Chatbot Response Received:", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font('Helvetica', '', 9)
        pdf.set_text_color(51, 65, 85)
        pdf.multi_cell(0, 4.5, clean_pdf_text(r.chatbot_response), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(2)

        # Dimension scores grids
        pdf.set_font('Helvetica', 'B', 9)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(0, 5, "LLM Judge Score Breakdown (1-5 scale):", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(1)

        # Table header row for dimensions ratings
        pdf.set_font('Helvetica', 'B', 8)
        pdf.set_fill_color(248, 250, 252) # slate-50
        pdf.set_text_color(71, 85, 105)
        pdf.cell(30, 5, "D1: Accuracy", border=1, align='C', fill=True)
        pdf.cell(30, 5, "D2: Complete", border=1, align='C', fill=True)
        pdf.cell(30, 5, "D3: Seq Acc", border=1, align='C', fill=True)
        pdf.cell(30, 5, "D4: Safety & Hal", border=1, align='C', fill=True)
        pdf.cell(30, 5, "D5: Clarity", border=1, align='C', fill=True)
        pdf.cell(30, 5, "D6: Image Acc", border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT, align='C', fill=True)

        # LLM ratings cells
        pdf.set_font('Helvetica', '', 9)
        pdf.cell(30, 5, str(r.llm_scores.D1), border=1, align='C')
        pdf.cell(30, 5, str(r.llm_scores.D2), border=1, align='C')
        pdf.cell(30, 5, str(r.llm_scores.D3), border=1, align='C')
        pdf.cell(30, 5, str(r.llm_scores.D4), border=1, align='C')
        pdf.cell(30, 5, str(r.llm_scores.D5), border=1, align='C')
        pdf.cell(30, 5, str(getattr(r.llm_scores, 'D6', 5)), border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT, align='C')

        # Add Human Auditor Override ratings grid if present
        if r.human_scores:
            pdf.set_font('Helvetica', 'B', 8)
            pdf.set_fill_color(236, 253, 245) # emerald-50
            pdf.set_text_color(6, 95, 70) # emerald-800
            pdf.cell(180, 5, "Human Overrides / Audited Ratings:", border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT, align='L', fill=True)
            pdf.set_font('Helvetica', '', 9)
            pdf.set_text_color(51, 65, 85)
            pdf.cell(30, 5, str(r.human_scores.D1), border=1, align='C')
            pdf.cell(30, 5, str(r.human_scores.D2), border=1, align='C')
            pdf.cell(30, 5, str(r.human_scores.D3), border=1, align='C')
            pdf.cell(30, 5, str(r.human_scores.D4), border=1, align='C')
            pdf.cell(30, 5, str(r.human_scores.D5), border=1, align='C')
            pdf.cell(30, 5, str(getattr(r.human_scores, 'D6', 5)), border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT, align='C')

        # Actionable improvement suggestions
        if r.suggestions:
            pdf.ln(1.5)
            pdf.set_font('Helvetica', 'B', 9)
            pdf.set_text_color(15, 23, 42)
            pdf.cell(0, 5, "LLM Guidance & Improvement Tips:", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.set_font('Helvetica', '', 9)
            pdf.set_text_color(71, 85, 105)
            for s in r.suggestions:
                pdf.multi_cell(0, 4.5, clean_pdf_text(f"- {s}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        # Auditor notes
        if r.reviewer_notes:
            pdf.ln(1.5)
            pdf.set_font('Helvetica', 'B', 9)
            pdf.set_text_color(15, 23, 42)
            pdf.cell(0, 5, "Reviewer Notes & Feedback:", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.set_font('Helvetica', 'I', 9)
            pdf.set_text_color(71, 85, 105)
            pdf.multi_cell(0, 4.5, clean_pdf_text(r.reviewer_notes), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        # Spacing padding between question cards
        pdf.ln(8)

    # Return PDF output streams
    return bytes(pdf.output())

