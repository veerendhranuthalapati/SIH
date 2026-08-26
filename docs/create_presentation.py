"""Generate KISANLINK AI SIH 2026 presentation."""
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
import os

# ─── Design Constants ─────────────────────────────────────────────
SLIDE_W, SLIDE_H = Inches(13.333), Inches(7.5)
# Colors
GREEN_DARK   = RGBColor(0x0B, 0x2E, 0x15)
GREEN_MID    = RGBColor(0x14, 0x5A, 0x32)
GREEN_LIGHT  = RGBColor(0x1E, 0x7A, 0x46)
GREEN_ACCENT = RGBColor(0x27, 0xAE, 0x60)
GOLD         = RGBColor(0xD4, 0xA8, 0x43)
GOLD_LIGHT   = RGBColor(0xF0, 0xD7, 0x8C)
WHITE        = RGBColor(0xFF, 0xFF, 0xFF)
OFFWHITE     = RGBColor(0xF5, 0xF5, 0xF0)
LIGHT_GRAY   = RGBColor(0xEC, 0xEC, 0xEC)
DARK_TEXT     = RGBColor(0x1A, 0x1A, 0x1A)
MID_TEXT      = RGBColor(0x4A, 0x4A, 0x4A)
RED_ACCENT    = RGBColor(0xC0, 0x39, 0x2B)
BLUE_ACCENT   = RGBColor(0x29, 0x80, 0xB9)

FONT = "Calibri"
FONT_BOLD = "Calibri"

prs = Presentation()
prs.slide_width = SLIDE_W
prs.slide_height = SLIDE_H

# ─── Helper Functions ─────────────────────────────────────────────

def add_bg(slide, color):
    """Set solid background color."""
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color

def add_rect(slide, left, top, width, height, fill_color, line_color=None, line_width=None):
    """Add a rectangle shape."""
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if line_color:
        shape.line.color.rgb = line_color
        shape.line.width = line_width or Pt(1)
    else:
        shape.line.fill.background()
    return shape

def add_rounded_rect(slide, left, top, width, height, fill_color, line_color=None):
    """Add a rounded rectangle."""
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if line_color:
        shape.line.color.rgb = line_color
        shape.line.width = Pt(1)
    else:
        shape.line.fill.background()
    return shape

def add_text_box(slide, left, top, width, height, text, font_size=18, color=DARK_TEXT,
                 bold=False, align=PP_ALIGN.LEFT, font_name=FONT, anchor=MSO_ANCHOR.TOP,
                 line_spacing=1.2):
    """Add a text box with specified formatting."""
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    tf.auto_size = None
    p = tf.paragraphs[0]
    p.text = text
    p.font.size = Pt(font_size)
    p.font.color.rgb = color
    p.font.bold = bold
    p.font.name = font_name
    p.alignment = align
    p.space_before = Pt(0)
    p.space_after = Pt(0)
    if line_spacing:
        p.line_spacing = Pt(font_size * line_spacing)
    txBox.anchor = anchor
    return txBox

def add_multiline_box(slide, left, top, width, height, lines, font_size=16, color=DARK_TEXT,
                      bold=False, align=PP_ALIGN.LEFT, line_spacing=1.3, bullet=False):
    """Add text box with multiple paragraphs."""
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    tf.auto_size = None
    for i, line in enumerate(lines):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        prefix = "\u2022  " if bullet else ""
        p.text = prefix + line
        p.font.size = Pt(font_size)
        p.font.color.rgb = color
        p.font.bold = bold
        p.font.name = FONT
        p.alignment = align
        p.space_before = Pt(4)
        p.space_after = Pt(4)
        p.line_spacing = Pt(font_size * line_spacing)
    return txBox

def add_card(slide, left, top, width, height, title, body_lines,
             title_color=GREEN_DARK, body_color=MID_TEXT, bg_color=WHITE,
             title_size=14, body_size=12, icon_text=None, icon_color=GREEN_ACCENT):
    """Add a card with title and body."""
    card = add_rounded_rect(slide, left, top, width, height, bg_color, LIGHT_GRAY)

    y_off = top + Inches(0.2)
    if icon_text:
        add_text_box(slide, left + Inches(0.2), y_off, Inches(0.5), Inches(0.4),
                     icon_text, font_size=20, color=icon_color, bold=True, align=PP_ALIGN.LEFT)
        add_text_box(slide, left + Inches(0.6), y_off + Inches(0.02), width - Inches(0.8), Inches(0.35),
                     title, font_size=title_size, color=title_color, bold=True)
    else:
        add_text_box(slide, left + Inches(0.25), y_off, width - Inches(0.5), Inches(0.35),
                     title, font_size=title_size, color=title_color, bold=True)

    y_off += Inches(0.45)
    add_multiline_box(slide, left + Inches(0.25), y_off, width - Inches(0.5), height - Inches(0.7),
                      body_lines, font_size=body_size, color=body_color, bullet=True, line_spacing=1.35)
    return card

def add_slide_number(slide, num, total=12):
    """Add slide number at bottom right."""
    add_text_box(slide, Inches(11.8), Inches(7.05), Inches(1.2), Inches(0.35),
                 f"{num} / {total}", font_size=10, color=RGBColor(0x99,0x99,0x99),
                 align=PP_ALIGN.RIGHT)

def add_green_bar_top(slide, height=Inches(0.06)):
    """Add thin green accent bar at top."""
    add_rect(slide, Inches(0), Inches(0), SLIDE_W, height, GREEN_ACCENT)

def add_green_bar_bottom(slide, height=Inches(0.06)):
    """Add thin green accent bar at bottom."""
    add_rect(slide, Inches(0), SLIDE_H - height, SLIDE_W, height, GREEN_ACCENT)

def add_header_area(slide, headline, subtitle=None, light_bg=True):
    """Add standard header area for content slides."""
    if light_bg:
        add_bg(slide, OFFWHITE)
    add_green_bar_top(slide)
    add_green_bar_bottom(slide)
    # Dark green header band
    add_rect(slide, Inches(0), Inches(0.06), SLIDE_W, Inches(1.3), GREEN_DARK)
    add_text_box(slide, Inches(0.8), Inches(0.2), Inches(11.5), Inches(0.8),
                 headline, font_size=30, color=WHITE, bold=True, font_name=FONT_BOLD)
    if subtitle:
        add_text_box(slide, Inches(0.8), Inches(0.9), Inches(11.5), Inches(0.4),
                     subtitle, font_size=14, color=GOLD_LIGHT)

def add_flow_arrow(slide, left, top, width=Inches(0.4), height=Inches(0.3), color=GREEN_ACCENT):
    """Add a down arrow."""
    shape = slide.shapes.add_shape(MSO_SHAPE.DOWN_ARROW, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    return shape

def add_right_arrow(slide, left, top, width=Inches(0.5), height=Inches(0.3), color=GREEN_ACCENT):
    """Add a right arrow."""
    shape = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    return shape


# ═══════════════════════════════════════════════════════════════════
# SLIDE 1 — TEAM INTRODUCTION
# ═══════════════════════════════════════════════════════════════════
slide1 = prs.slides.add_slide(prs.slide_layouts[6])  # Blank
add_bg(slide1, GREEN_DARK)

# Decorative diagonal accent
add_rect(slide1, Inches(0), Inches(0), Inches(13.333), Inches(0.08), GREEN_ACCENT)

# Left side — branding
add_text_box(slide1, Inches(1.0), Inches(1.2), Inches(6), Inches(1.0),
             "KISANLINK AI", font_size=52, color=WHITE, bold=True, font_name=FONT_BOLD)

add_text_box(slide1, Inches(1.0), Inches(2.2), Inches(7), Inches(0.6),
             "Intelligent Farm-to-Market Decision & Fulfilment Platform",
             font_size=20, color=GOLD_LIGHT)

# Divider line
add_rect(slide1, Inches(1.0), Inches(3.0), Inches(3.0), Inches(0.04), GOLD)

# Team info cards
info_items = [
    ("Team Name", "DOOM CODERS"),
    ("Problem Statement", "IHSIH009"),
    ("Solution Type", "SOFTWARE"),
    ("Event", "SIH 2026 Internal Hackathon"),
]
y = Inches(3.3)
for label, value in info_items:
    add_text_box(slide1, Inches(1.0), y, Inches(2.5), Inches(0.3),
                 label, font_size=11, color=RGBColor(0x80,0xB0,0x90))
    add_text_box(slide1, Inches(3.5), y, Inches(4.0), Inches(0.3),
                 value, font_size=14, color=WHITE, bold=True)
    y += Inches(0.4)

# Right side — visual element (stylized map/network concept using shapes)
# Circle cluster representing connected nodes
cx, cy = Inches(10.2), Inches(3.8)
for r, clr, sz in [(0.15, GREEN_ACCENT, 2.2), (0.12, GOLD, 1.8), (0.18, GREEN_LIGHT, 2.6)]:
    shape = slide1.shapes.add_shape(MSO_SHAPE.OVAL, cx - Inches(sz/2), cy - Inches(sz/2),
                                     Inches(sz), Inches(sz))
    shape.fill.solid()
    shape.fill.fore_color.rgb = clr
    shape.fill.fore_color.brightness = 0.7
    shape.line.fill.background()

# Central node
shape = slide1.shapes.add_shape(MSO_SHAPE.OVAL, cx - Inches(0.35), cy - Inches(0.35),
                                 Inches(0.7), Inches(0.7))
shape.fill.solid()
shape.fill.fore_color.rgb = GOLD
shape.line.fill.background()
add_text_box(slide1, cx - Inches(0.3), cy - Inches(0.18), Inches(0.6), Inches(0.4),
             "K", font_size=22, color=GREEN_DARK, bold=True, align=PP_ALIGN.CENTER)

# Satellite nodes
nodes = [
    (cx - Inches(1.8), cy - Inches(1.2), "FARM", GREEN_ACCENT),
    (cx + Inches(1.5), cy - Inches(1.0), "BUY", BLUE_ACCENT),
    (cx + Inches(1.8), cy + Inches(1.0), "SHIP", GREEN_LIGHT),
    (cx - Inches(1.5), cy + Inches(1.2), "MKT", GOLD),
]
for nx, ny, label, clr in nodes:
    s = slide1.shapes.add_shape(MSO_SHAPE.OVAL, nx, ny, Inches(0.55), Inches(0.55))
    s.fill.solid()
    s.fill.fore_color.rgb = clr
    s.line.fill.background()
    add_text_box(slide1, nx + Inches(0.05), ny + Inches(0.12), Inches(0.45), Inches(0.3),
                 label, font_size=9, color=WHITE, bold=True, align=PP_ALIGN.CENTER)

# Connecting lines (thin rectangles as pseudo-lines)
for nx, ny, _, _ in nodes:
    lx = min(cx, nx + Inches(0.275))
    ly = min(cy, ny + Inches(0.275))
    w = abs(cx - nx - Inches(0.275))
    h = abs(cy - ny - Inches(0.275))
    if w > Inches(0.3):
        add_rect(slide1, lx, ly, max(w, Inches(0.02)), Inches(0.02), RGBColor(0x40,0x80,0x60))
    if h > Inches(0.3):
        add_rect(slide1, lx, ly, Inches(0.02), max(h, Inches(0.02)), RGBColor(0x40,0x80,0x60))

# Bottom bar
add_rect(slide1, Inches(0), Inches(7.0), SLIDE_W, Inches(0.5), GREEN_MID)
add_text_box(slide1, Inches(1.0), Inches(7.05), Inches(11.3), Inches(0.35),
             "Team DOOM CODERS  |  IHSIH009  |  SIH 2026",
             font_size=12, color=RGBColor(0xA0,0xD0,0xB0), align=PP_ALIGN.CENTER)

add_slide_number(slide1, 1)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 2 — THE PROBLEM
# ═══════════════════════════════════════════════════════════════════
slide2 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide2, '"Farmers don\'t just need a price."',
                "They need the best selling decision.")

# Visual comparison — two market cards
# Market A
card_a = add_rounded_rect(slide2, Inches(1.0), Inches(2.0), Inches(5.0), Inches(2.8), WHITE, GREEN_ACCENT)
add_text_box(slide2, Inches(1.3), Inches(2.15), Inches(4.4), Inches(0.35),
             "MARKET A — Bengaluru", font_size=14, color=GREEN_DARK, bold=True)
add_rect(slide2, Inches(1.3), Inches(2.55), Inches(4.4), Inches(0.02), GREEN_ACCENT)
add_text_box(slide2, Inches(1.3), Inches(2.7), Inches(4.4), Inches(0.5),
             "\u20B925 / kg", font_size=32, color=GREEN_DARK, bold=True)
add_text_box(slide2, Inches(1.3), Inches(3.3), Inches(2.0), Inches(0.3),
             "Logistics:", font_size=12, color=MID_TEXT)
add_text_box(slide2, Inches(2.5), Inches(3.3), Inches(2.0), Inches(0.3),
             "\u20B91.50 / kg (15 km)", font_size=12, color=GREEN_ACCENT, bold=True)
add_text_box(slide2, Inches(1.3), Inches(3.7), Inches(2.0), Inches(0.3),
             "Platform fee:", font_size=12, color=MID_TEXT)
add_text_box(slide2, Inches(2.8), Inches(3.7), Inches(2.0), Inches(0.3),
             "\u20B90.50 / kg", font_size=12, color=MID_TEXT)
add_rect(slide2, Inches(1.3), Inches(4.15), Inches(4.4), Inches(0.02), LIGHT_GRAY)
add_text_box(slide2, Inches(1.3), Inches(4.25), Inches(2.0), Inches(0.35),
             "NET REALIZATION", font_size=11, color=MID_TEXT, bold=True)
add_text_box(slide2, Inches(3.3), Inches(4.2), Inches(2.0), Inches(0.4),
             "\u20B923.00 / kg", font_size=22, color=GREEN_ACCENT, bold=True)

# VS
add_text_box(slide2, Inches(6.0), Inches(3.0), Inches(1.3), Inches(0.6),
             "vs", font_size=20, color=MID_TEXT, align=PP_ALIGN.CENTER, bold=True)

# Market B
card_b = add_rounded_rect(slide2, Inches(7.3), Inches(2.0), Inches(5.0), Inches(2.8), WHITE, RED_ACCENT)
add_text_box(slide2, Inches(7.6), Inches(2.15), Inches(4.4), Inches(0.35),
             "MARKET B — Hyderabad", font_size=14, color=RED_ACCENT, bold=True)
add_rect(slide2, Inches(7.6), Inches(2.55), Inches(4.4), Inches(0.02), RED_ACCENT)
add_text_box(slide2, Inches(7.6), Inches(2.7), Inches(4.4), Inches(0.5),
             "\u20B930 / kg", font_size=32, color=RED_ACCENT, bold=True)
add_text_box(slide2, Inches(7.6), Inches(3.3), Inches(2.0), Inches(0.3),
             "Logistics:", font_size=12, color=MID_TEXT)
add_text_box(slide2, Inches(8.8), Inches(3.3), Inches(2.5), Inches(0.3),
             "\u20B96.00 / kg (280 km)", font_size=12, color=RED_ACCENT, bold=True)
add_text_box(slide2, Inches(7.6), Inches(3.7), Inches(2.0), Inches(0.3),
             "Platform fee:", font_size=12, color=MID_TEXT)
add_text_box(slide2, Inches(9.1), Inches(3.7), Inches(2.0), Inches(0.3),
             "\u20B90.60 / kg", font_size=12, color=MID_TEXT)
add_rect(slide2, Inches(7.6), Inches(4.15), Inches(4.4), Inches(0.02), LIGHT_GRAY)
add_text_box(slide2, Inches(7.6), Inches(4.25), Inches(2.0), Inches(0.35),
             "NET REALIZATION", font_size=11, color=MID_TEXT, bold=True)
add_text_box(slide2, Inches(9.6), Inches(4.2), Inches(2.0), Inches(0.4),
             "\u20B923.40 / kg", font_size=22, color=RED_ACCENT, bold=True)

# Problem bullets
problems = [
    "Prices vary across markets, regions and time",
    "Highest advertised price \u2260 highest actual return",
    "Transport & fulfilment costs erode margins",
    "Small farmers can't satisfy large B2B orders alone",
    "Language barriers limit digital marketplace access",
]
add_multiline_box(slide2, Inches(1.0), Inches(5.2), Inches(11.3), Inches(1.8),
                  problems, font_size=14, color=MID_TEXT, bullet=True, line_spacing=1.5)

add_slide_number(slide2, 2)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 3 — OUR SOLUTION
# ═══════════════════════════════════════════════════════════════════
slide3 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide3, '"KISANLINK turns fragmented information into action."')

# Flow diagram — vertical pipeline
pipeline_items = [
    ("FARMER DATA", "Farm, crop, harvest, location", GREEN_DARK),
    ("MARKET + DEMAND + LOGISTICS", "Regional prices, forecasts, routes", GREEN_MID),
    ("KISANLINK INTELLIGENCE", "Net realization, matching, scoring", GREEN_LIGHT),
    ("RECOMMENDATION", "Best opportunity with reasoning", GOLD),
    ("BUYER MATCHING", "B2C and B2B connections", GREEN_ACCENT),
    ("AGGREGATION", "Multi-farmer supply consolidation", BLUE_ACCENT),
    ("OPTIMISED FULFILMENT", "Route planning, shipment tracking", GREEN_DARK),
]

x_start = Inches(0.8)
pipe_w = Inches(7.5)
item_h = Inches(0.58)
y = Inches(1.75)
gap = Inches(0.08)

for i, (title, desc, clr) in enumerate(pipeline_items):
    rect = add_rounded_rect(slide3, x_start, y, pipe_w, item_h, clr)
    add_text_box(slide3, x_start + Inches(0.25), y + Inches(0.04), Inches(3.5), Inches(0.3),
                 title, font_size=13, color=WHITE, bold=True)
    add_text_box(slide3, x_start + Inches(3.8), y + Inches(0.08), Inches(3.5), Inches(0.3),
                 desc, font_size=11, color=RGBColor(0xE0,0xF0,0xE0))
    if i < len(pipeline_items) - 1:
        add_flow_arrow(slide3, x_start + Inches(3.5), y + item_h, Inches(0.35), gap, GREEN_ACCENT)
    y += item_h + gap

# Right side — 5 questions
questions = [
    ("\u2753", "WHAT should I sell?"),
    ("\u2757", "WHERE should I sell?"),
    ("\u23F0", "WHEN should I sell?"),
    ("\u260E", "WHO should I sell to?"),
    ("\u2699", "HOW should I fulfil it?"),
]
qx = Inches(8.8)
qy = Inches(1.8)
add_text_box(slide3, qx, qy, Inches(4.0), Inches(0.4),
             "5 Key Questions", font_size=18, color=GREEN_DARK, bold=True)
qy += Inches(0.5)
for icon, q in questions:
    add_rounded_rect(slide3, qx, qy, Inches(4.0), Inches(0.6), WHITE, LIGHT_GRAY)
    add_text_box(slide3, qx + Inches(0.15), qy + Inches(0.12), Inches(0.4), Inches(0.35),
                 icon, font_size=18, color=GREEN_ACCENT)
    add_text_box(slide3, qx + Inches(0.55), qy + Inches(0.13), Inches(3.3), Inches(0.35),
                 q, font_size=14, color=DARK_TEXT, bold=True)
    qy += Inches(0.7)

add_slide_number(slide3, 3)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 4 — WHY KISANLINK IS DIFFERENT
# ═══════════════════════════════════════════════════════════════════
slide4 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide4, '"From marketplace to decision intelligence."')

# Two-column comparison
col_w = Inches(5.5)
col_h = Inches(4.6)
left_x = Inches(0.8)
right_x = Inches(7.0)
top_y = Inches(1.8)

# Traditional
add_rounded_rect(slide4, left_x, top_y, col_w, col_h, RGBColor(0xF8,0xF0,0xF0), RED_ACCENT)
add_text_box(slide4, left_x + Inches(0.3), top_y + Inches(0.2), col_w - Inches(0.6), Inches(0.4),
             "TRADITIONAL MARKETPLACE", font_size=15, color=RED_ACCENT, bold=True)
add_rect(slide4, left_x + Inches(0.3), top_y + Inches(0.65), col_w - Inches(0.6), Inches(0.02), RED_ACCENT)

trad_items = [
    "Lists available products",
    "Displays advertised prices",
    "Farmer searches manually",
    "Buyer searches manually",
    "Fragmented individual supply",
    "Separate logistics process",
]
add_multiline_box(slide4, left_x + Inches(0.3), top_y + Inches(0.8), col_w - Inches(0.6), Inches(3.5),
                  trad_items, font_size=14, color=MID_TEXT, bullet=True, line_spacing=1.7)

# KISANLINK
add_rounded_rect(slide4, right_x, top_y, col_w, col_h, RGBColor(0xF0,0xF8,0xF0), GREEN_ACCENT)
add_text_box(slide4, right_x + Inches(0.3), top_y + Inches(0.2), col_w - Inches(0.6), Inches(0.4),
             "KISANLINK AI", font_size=15, color=GREEN_ACCENT, bold=True)
add_rect(slide4, right_x + Inches(0.3), top_y + Inches(0.65), col_w - Inches(0.6), Inches(0.02), GREEN_ACCENT)

kl_items = [
    "Compares regional opportunities",
    "Calculates expected net realization",
    "Recommends where to sell & why",
    "Ranks suitable buyers by match",
    "Aggregates multi-farmer supply",
    "Connects decision to logistics",
]
add_multiline_box(slide4, right_x + Inches(0.3), top_y + Inches(0.8), col_w - Inches(0.6), Inches(3.5),
                  kl_items, font_size=14, color=GREEN_DARK, bullet=True, line_spacing=1.7)

# Highlight box
add_rounded_rect(slide4, Inches(3.5), Inches(6.6), Inches(6.3), Inches(0.6), GREEN_DARK)
add_text_box(slide4, Inches(3.7), Inches(6.65), Inches(5.9), Inches(0.5),
             "KEY DIFFERENTIATOR:  Expected Net Realization \u2014 not just advertised price",
             font_size=14, color=GOLD, bold=True, align=PP_ALIGN.CENTER)

add_slide_number(slide4, 4)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 5 — HOW THE INTELLIGENCE WORKS
# ═══════════════════════════════════════════════════════════════════
slide5 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide5, '"AI where prediction is needed."',
                "Optimization where mathematics is better.")

# Three columns
col_positions = [Inches(0.6), Inches(4.6), Inches(8.8)]
col_widths = [Inches(3.8), Inches(3.8), Inches(3.8)]
col_headers = ["PREDICTION", "CALCULATION", "ROUTING"]
col_colors = [BLUE_ACCENT, GREEN_MID, GOLD]
col_subheads = ["AI / ML Models", "Deterministic Logic", "Optimization"]

components = [
    # Prediction
    [
        ("Regional Price Forecasting", "Moving average + trend + seasonal"),
        ("Demand Forecasting", "Arrivals-ratio heuristic"),
        ("Selling-Window Rec.", "Optimal timing analysis"),
    ],
    # Calculation
    [
        ("Net Realization Engine", "Price - logistics - fees"),
        ("Buyer Matching", "Score-based compatibility"),
        ("Explainability Layer", "Factor-based reasoning"),
    ],
    # Routing
    [
        ("Logistics Optimization", "OR-Tools Capacitated VRP"),
        ("Supply Aggregation", "Multi-farmer consolidation"),
        ("Route Planning", "Deadline-constrained routing"),
    ],
]

for ci, (col_x, cw, header, clr, subhead) in enumerate(
        zip(col_positions, col_widths, col_headers, col_colors, col_subheads)):
    # Column header
    add_rounded_rect(slide5, col_x, Inches(1.85), cw, Inches(0.55), clr)
    add_text_box(slide5, col_x + Inches(0.15), Inches(1.88), cw - Inches(0.3), Inches(0.25),
                 header, font_size=14, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    add_text_box(slide5, col_x + Inches(0.15), Inches(2.13), cw - Inches(0.3), Inches(0.2),
                 subhead, font_size=10, color=RGBColor(0xE0,0xF0,0xFF), align=PP_ALIGN.CENTER)

    # Component cards
    cy = Inches(2.55)
    for comp_title, comp_desc in components[ci]:
        add_rounded_rect(slide5, col_x, cy, cw, Inches(0.75), WHITE, LIGHT_GRAY)
        add_text_box(slide5, col_x + Inches(0.2), cy + Inches(0.08), cw - Inches(0.4), Inches(0.3),
                     comp_title, font_size=12, color=GREEN_DARK, bold=True)
        add_text_box(slide5, col_x + Inches(0.2), cy + Inches(0.38), cw - Inches(0.4), Inches(0.3),
                     comp_desc, font_size=10, color=MID_TEXT)
        cy += Inches(0.85)

# Formula box
add_rounded_rect(slide5, Inches(2.5), Inches(5.8), Inches(8.3), Inches(0.85), GREEN_DARK)
add_text_box(slide5, Inches(2.7), Inches(5.85), Inches(7.9), Inches(0.3),
             "EXPECTED NET REALIZATION", font_size=11, color=GOLD, bold=True, align=PP_ALIGN.CENTER)
add_text_box(slide5, Inches(2.7), Inches(6.2), Inches(7.9), Inches(0.4),
             "= Expected Gross Selling Value  \u2212  Logistics Cost  \u2212  Transaction / Fulfilment Costs",
             font_size=14, color=WHITE, bold=True, align=PP_ALIGN.CENTER)

add_slide_number(slide5, 5)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 6 — GOLDEN FARMER JOURNEY
# ═══════════════════════════════════════════════════════════════════
slide6 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide6, '"One farmer. One harvest. One intelligent decision."')

# Farmer profile card
add_rounded_rect(slide6, Inches(0.8), Inches(1.8), Inches(3.2), Inches(2.0), WHITE, GREEN_ACCENT)
add_text_box(slide6, Inches(1.0), Inches(1.9), Inches(2.8), Inches(0.3),
             "FARMER RAVI", font_size=16, color=GREEN_DARK, bold=True)
add_rect(slide6, Inches(1.0), Inches(2.25), Inches(2.8), Inches(0.02), GREEN_ACCENT)
ravi_details = [
    "1,500 kg Grade-A Tomatoes",
    "Harvest in 5 days",
    "Chikkaballapur, Karnataka",
    "Farm GPS: 13.44\u00B0N, 77.74\u00B0E",
]
add_multiline_box(slide6, Inches(1.0), Inches(2.4), Inches(2.8), Inches(1.3),
                  ravi_details, font_size=12, color=MID_TEXT, bullet=True, line_spacing=1.6)

# Decision flow — horizontal
steps = [
    ("1", "COMPARE", "4 markets", GREEN_DARK),
    ("2", "EVALUATE", "Price + demand\n+ logistics", GREEN_MID),
    ("3", "RECOMMEND", "Best opportunity\n+ reasoning", GREEN_LIGHT),
    ("4", "CHOOSE", "B2C or B2B", GOLD),
]
sx = Inches(4.3)
sy = Inches(1.8)
sw = Inches(2.0)
sh = Inches(1.3)
sg = Inches(0.15)

for i, (num, label, desc, clr) in enumerate(steps):
    add_rounded_rect(slide6, sx, sy, sw, sh, clr)
    add_text_box(slide6, sx + Inches(0.1), sy + Inches(0.08), Inches(0.3), Inches(0.25),
                 num, font_size=12, color=GOLD, bold=True)
    add_text_box(slide6, sx + Inches(0.35), sy + Inches(0.08), sw - Inches(0.5), Inches(0.25),
                 label, font_size=13, color=WHITE, bold=True)
    add_text_box(slide6, sx + Inches(0.15), sy + Inches(0.4), sw - Inches(0.3), Inches(0.8),
                 desc, font_size=11, color=RGBColor(0xE0,0xF0,0xE0))
    if i < len(steps) - 1:
        add_right_arrow(slide6, sx + sw, sy + Inches(0.4), sg, Inches(0.3), GREEN_ACCENT)
    sx += sw + sg + Inches(0.15)

# Market comparison cards
markets = [
    ("Bengaluru", "\u20B925/kg", "Net \u20B923.00", GREEN_ACCENT),
    ("Mysuru", "\u20B924/kg", "Net \u20B922.50", MID_TEXT),
    ("Hubballi", "\u20B926/kg", "Net \u20B921.80", MID_TEXT),
    ("Hyderabad", "\u20B930/kg", "Net \u20B923.40", MID_TEXT),
]
mx = Inches(0.8)
my = Inches(4.2)
mw = Inches(2.8)
mh = Inches(1.1)
mg = Inches(0.15)

add_text_box(slide6, Inches(0.8), Inches(4.0), Inches(5.0), Inches(0.3),
             "MARKET COMPARISON", font_size=12, color=GREEN_DARK, bold=True)

for city, price, net, clr in markets:
    bg = RGBColor(0xF0,0xFA,0xF0) if clr == GREEN_ACCENT else WHITE
    bd = GREEN_ACCENT if clr == GREEN_ACCENT else LIGHT_GRAY
    add_rounded_rect(slide6, mx, my, mw, mh, bg, bd)
    add_text_box(slide6, mx + Inches(0.15), my + Inches(0.08), mw - Inches(0.3), Inches(0.25),
                 city, font_size=13, color=DARK_TEXT, bold=True)
    add_text_box(slide6, mx + Inches(0.15), my + Inches(0.38), Inches(1.2), Inches(0.3),
                 price, font_size=16, color=clr if clr != MID_TEXT else DARK_TEXT, bold=True)
    add_text_box(slide6, mx + Inches(1.5), my + Inches(0.42), Inches(1.2), Inches(0.3),
                 net, font_size=11, color=clr if clr == GREEN_ACCENT else MID_TEXT, bold=True)
    mx += mw + mg

# Winner highlight
add_rounded_rect(slide6, Inches(7.0), Inches(4.1), Inches(5.5), Inches(2.2), GREEN_DARK)
add_text_box(slide6, Inches(7.3), Inches(4.2), Inches(5.0), Inches(0.35),
             "KISANLINK RECOMMENDATION", font_size=13, color=GOLD, bold=True)
add_rect(slide6, Inches(7.3), Inches(4.55), Inches(5.0), Inches(0.02), GOLD)
rec_lines = [
    "Best net realization: Bengaluru (\u20B923.00/kg)",
    "Why: Low logistics (15 km), strong demand index",
    "Confidence: 72% based on 30-day trend",
    "Channel: B2C open market",
    "\"Sell within 2 days for best freshness premium\"",
]
add_multiline_box(slide6, Inches(7.3), Inches(4.7), Inches(5.0), Inches(1.5),
                  rec_lines, font_size=12, color=RGBColor(0xD0,0xE8,0xD0), bullet=True, line_spacing=1.5)

add_slide_number(slide6, 6)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 7 — B2B AGGREGATION
# ═══════════════════════════════════════════════════════════════════
slide7 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide7, '"One large order. Multiple small farms. One fulfilment plan."')

# B2B buyer card (top)
add_rounded_rect(slide7, Inches(4.5), Inches(1.75), Inches(4.3), Inches(1.0), BLUE_ACCENT)
add_text_box(slide7, Inches(4.7), Inches(1.8), Inches(3.9), Inches(0.3),
             "B2B BUYER REQUEST", font_size=12, color=WHITE, bold=True)
add_text_box(slide7, Inches(4.7), Inches(2.1), Inches(3.9), Inches(0.5),
             "5,000 kg Grade-A Tomatoes  \u2022  Delivery: 7 days  \u2022  Mangalore",
             font_size=13, color=RGBColor(0xD0,0xE8,0xFF), bold=True)

# Arrow down
add_flow_arrow(slide7, Inches(6.3), Inches(2.8), Inches(0.35), Inches(0.35), GREEN_ACCENT)

# Three farmers
farmers = [
    ("Farmer A", "1,500 kg", "Chikkaballapur", "\u20B924/kg"),
    ("Farmer B", "2,000 kg", "Kolar", "\u20B923/kg"),
    ("Farmer C", "1,500 kg", "Davangere", "\u20B925/kg"),
]
fx = Inches(1.5)
fy = Inches(3.5)
fw = Inches(3.2)
fh = Inches(1.0)
fg = Inches(0.2)

add_text_box(slide7, Inches(1.5), Inches(3.25), Inches(4.0), Inches(0.3),
             "FRAGMENTED SUPPLY", font_size=11, color=MID_TEXT, bold=True)

for name, qty, loc, price in farmers:
    add_rounded_rect(slide7, fx, fy, fw, fh, WHITE, GREEN_ACCENT)
    add_text_box(slide7, fx + Inches(0.15), fy + Inches(0.08), fw - Inches(0.3), Inches(0.25),
                 name, font_size=13, color=GREEN_DARK, bold=True)
    add_text_box(slide7, fx + Inches(0.15), fy + Inches(0.38), Inches(1.2), Inches(0.25),
                 qty, font_size=14, color=GREEN_ACCENT, bold=True)
    add_text_box(slide7, fx + Inches(1.5), fy + Inches(0.38), Inches(1.5), Inches(0.25),
                 f"{loc}  \u2022  {price}", font_size=10, color=MID_TEXT)
    fx += fw + fg

# Arrow down
add_flow_arrow(slide7, Inches(6.3), Inches(4.6), Inches(0.35), Inches(0.35), GREEN_ACCENT)

# Aggregated
add_rounded_rect(slide7, Inches(3.0), Inches(5.1), Inches(7.3), Inches(0.7), GREEN_MID)
add_text_box(slide7, Inches(3.2), Inches(5.15), Inches(6.9), Inches(0.25),
             "5,000 KG AGGREGATED SUPPLY", font_size=15, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
add_text_box(slide7, Inches(3.2), Inches(5.45), Inches(6.9), Inches(0.25),
             "Avg \u20B924/kg  \u2022  3 farmers  \u2022  1 fulfilment plan  \u2022  Optimised pickup route",
             font_size=11, color=RGBColor(0xC0,0xE8,0xC0), align=PP_ALIGN.CENTER)

# Arrow down
add_flow_arrow(slide7, Inches(6.3), Inches(5.85), Inches(0.35), Inches(0.35), GOLD)

# Route optimization
add_rounded_rect(slide7, Inches(2.5), Inches(6.3), Inches(8.3), Inches(0.8), GREEN_DARK)
add_text_box(slide7, Inches(2.7), Inches(6.35), Inches(7.9), Inches(0.3),
             "OPTIMISED PICKUP + DELIVERY ROUTE", font_size=13, color=GOLD, bold=True, align=PP_ALIGN.CENTER)
add_text_box(slide7, Inches(2.7), Inches(6.65), Inches(7.9), Inches(0.3),
             "OR-Tools VRP  \u2022  3 pickups  \u2022  1 delivery  \u2022  Minimised total cost & distance",
             font_size=11, color=RGBColor(0xA0,0xD0,0xA0), align=PP_ALIGN.CENTER)

# Side note
add_rounded_rect(slide7, Inches(10.0), Inches(5.1), Inches(2.8), Inches(2.0), WHITE, GOLD)
add_text_box(slide7, Inches(10.2), Inches(5.2), Inches(2.4), Inches(0.3),
             "WHY IT MATTERS", font_size=11, color=GOLD, bold=True)
note_lines = [
    "Small farmers access B2B",
    "Buyers get reliable supply",
    "Shared logistics = lower cost",
]
add_multiline_box(slide7, Inches(10.2), Inches(5.55), Inches(2.4), Inches(1.3),
                  note_lines, font_size=11, color=MID_TEXT, bullet=True, line_spacing=1.5)

add_slide_number(slide7, 7)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 8 — HIGH-IMPACT FEATURES
# ═══════════════════════════════════════════════════════════════════
slide8 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide8, "High-Impact Features")

features = [
    ("MARKET OPPORTUNITY MAP", "Compare markets using price, distance,\nlogistics cost, expected net realization\nand confidence score.",
     GREEN_DARK, "\U0001F5FA"),
    ("WHAT-IF SIMULATOR", "Adjust quantity, market, selling window\nor logistics assumptions. See how\nnet realization changes in real time.",
     GREEN_MID, "\U0001F4CA"),
    ("WEATHER-RISK AWARENESS", "Surface weather risks affecting\nfarms, destinations or logistics\nroutes before decisions are made.",
     GREEN_LIGHT, "\u26C5"),
    ("VOICE + MULTILINGUAL", "English, Hindi, Kannada and Telugu\nwith voice interaction and\ntext fallback for low-literacy users.",
     GREEN_ACCENT, "\U0001F3A4"),
]

fx = Inches(0.6)
fy = Inches(1.9)
fw = Inches(5.9)
fh = Inches(2.3)
fg = Inches(0.15)

for i, (title, desc, clr, icon) in enumerate(features):
    row = i // 2
    col = i % 2
    cx = Inches(0.6) + col * (Inches(6.05))
    cy = Inches(1.9) + row * (Inches(2.5))

    add_rounded_rect(slide8, cx, cy, Inches(5.9), Inches(2.2), WHITE, clr)
    # Icon circle
    icon_shape = slide8.shapes.add_shape(MSO_SHAPE.OVAL, cx + Inches(0.25), cy + Inches(0.3),
                                          Inches(0.7), Inches(0.7))
    icon_shape.fill.solid()
    icon_shape.fill.fore_color.rgb = clr
    icon_shape.line.fill.background()
    add_text_box(slide8, cx + Inches(0.3), cy + Inches(0.38), Inches(0.6), Inches(0.5),
                 icon, font_size=22, color=WHITE, align=PP_ALIGN.CENTER)

    add_text_box(slide8, cx + Inches(1.15), cy + Inches(0.3), Inches(4.5), Inches(0.35),
                 title, font_size=16, color=clr, bold=True)
    add_multiline_box(slide8, cx + Inches(1.15), cy + Inches(0.7), Inches(4.5), Inches(1.3),
                      desc.split("\n"), font_size=13, color=MID_TEXT, line_spacing=1.4)

add_slide_number(slide8, 8)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 9 — SYSTEM ARCHITECTURE
# ═══════════════════════════════════════════════════════════════════
slide9 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide9, '"Built as a practical, scalable software platform."')

# Architecture layers
layers = [
    ("USERS", ["Farmer", "Consumer", "B2B Buyer", "Logistics", "Admin"], RGBColor(0x2C,0x3E,0x50)),
    ("FRONTEND", ["React / Next.js + TypeScript", "PWA, i18n (EN/HI/KN/TE)"], GREEN_DARK),
    ("API", ["FastAPI + Python", "JWT Auth, RBAC"], GREEN_MID),
    ("DATA", ["PostgreSQL + PostGIS", "SQLAlchemy ORM"], GREEN_LIGHT),
    ("INTELLIGENCE", ["Forecasting \u2022 Matching \u2022 Net Realization \u2022 Optimization"], GREEN_ACCENT),
    ("EXTERNAL", ["Market Data \u2022 Weather \u2022 Maps \u2022 Voice (Bhashini)"], BLUE_ACCENT),
]

ly = Inches(1.8)
lh = Inches(0.65)
lg = Inches(0.08)
full_w = Inches(11.7)

for label, items, clr in layers:
    add_rounded_rect(slide9, Inches(0.8), ly, full_w, lh, clr)
    add_text_box(slide9, Inches(1.0), ly + Inches(0.08), Inches(1.8), Inches(0.3),
                 label, font_size=12, color=WHITE, bold=True)
    add_rect(slide9, Inches(2.8), ly + Inches(0.1), Inches(0.02), lh - Inches(0.2),
             RGBColor(0xFF,0xFF,0xFF) if clr != RGBColor(0x2C,0x3E,0x50) else RGBColor(0x50,0x60,0x70))
    items_text = "  \u2022  ".join(items)
    add_text_box(slide9, Inches(3.0), ly + Inches(0.15), Inches(9.3), Inches(0.4),
                 items_text, font_size=12, color=RGBColor(0xE8,0xF0,0xE8))
    ly += lh + lg

# Bottom badges
badges = ["Docker", "Cloud-ready", "90 Tests Passing", "Modular AI Layer"]
bx = Inches(1.0)
for badge in badges:
    w = Inches(2.5)
    add_rounded_rect(slide9, bx, Inches(6.6), w, Inches(0.45), WHITE, GREEN_ACCENT)
    add_text_box(slide9, bx + Inches(0.1), Inches(6.63), w - Inches(0.2), Inches(0.35),
                 badge, font_size=11, color=GREEN_DARK, bold=True, align=PP_ALIGN.CENTER)
    bx += Inches(2.7)

add_slide_number(slide9, 9)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 10 — FEASIBILITY + MVP
# ═══════════════════════════════════════════════════════════════════
slide10 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide10, '"Start focused. Prove the workflow. Scale from there."')

# MVP scope — left side
add_rounded_rect(slide10, Inches(0.8), Inches(1.85), Inches(5.8), Inches(5.0), WHITE, GREEN_ACCENT)
add_text_box(slide10, Inches(1.0), Inches(1.95), Inches(5.4), Inches(0.35),
             "MVP SCOPE", font_size=16, color=GREEN_DARK, bold=True)
add_rect(slide10, Inches(1.0), Inches(2.35), Inches(5.4), Inches(0.02), GREEN_ACCENT)

mvp_items = [
    "Karnataka-focused pilot",
    "Limited crops: Tomato, Potato, Onion + others",
    "4 APMC markets + regional pricing",
    "Explainable forecasting baselines",
    "B2C marketplace + B2B procurement",
    "Multi-farmer supply aggregation",
    "OR-Tools route optimization",
    "4-language i18n (EN/HI/KN/TE)",
    "Voice-first interaction",
]
add_multiline_box(slide10, Inches(1.0), Inches(2.5), Inches(5.4), Inches(4.0),
                  mvp_items, font_size=14, color=DARK_TEXT, bullet=True, line_spacing=1.55)

# What's real vs planned — right side
add_rounded_rect(slide10, Inches(7.0), Inches(1.85), Inches(5.5), Inches(2.3), RGBColor(0xF0,0xFA,0xF0), GREEN_ACCENT)
add_text_box(slide10, Inches(7.2), Inches(1.95), Inches(5.1), Inches(0.3),
             "IMPLEMENTED", font_size=14, color=GREEN_ACCENT, bold=True)
real_items = [
    "Net Realization Engine \u2713",
    "OR-Tools VRP \u2713",
    "Buyer Matching \u2713",
    "Supply Aggregation \u2713",
    "Explainable Recommendations \u2713",
    "Voice STT/TTS Pipeline \u2713",
    "4-Language i18n \u2713",
]
add_multiline_box(slide10, Inches(7.2), Inches(2.3), Inches(5.1), Inches(1.7),
                  real_items, font_size=12, color=GREEN_DARK, bullet=False, line_spacing=1.35)

add_rounded_rect(slide10, Inches(7.0), Inches(4.35), Inches(5.5), Inches(2.5), RGBColor(0xFD,0xF5,0xE6), GOLD)
add_text_box(slide10, Inches(7.2), Inches(4.45), Inches(5.1), Inches(0.3),
             "PLANNED / NEXT PHASE", font_size=14, color=GOLD, bold=True)
planned_items = [
    "Live market data API integration",
    "Real weather data feeds",
    "Bhashini production STT/TTS",
    "Mobile app (React Native)",
    "Payment gateway integration",
    "Multi-region expansion",
    "ML model training on real data",
]
add_multiline_box(slide10, Inches(7.2), Inches(4.8), Inches(5.1), Inches(1.8),
                  planned_items, font_size=12, color=MID_TEXT, bullet=False, line_spacing=1.35)

add_slide_number(slide10, 10)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 11 — SIH PROBLEM STATEMENTS
# ═══════════════════════════════════════════════════════════════════
slide11 = prs.slides.add_slide(prs.slide_layouts[6])
add_header_area(slide11, "SIH 2026 \u2014 Problem Statement Alignment")

# Main PS highlighted
add_rounded_rect(slide11, Inches(0.8), Inches(1.85), Inches(11.7), Inches(1.5), GREEN_DARK)
add_text_box(slide11, Inches(1.1), Inches(1.9), Inches(2.0), Inches(0.3),
             "PRIMARY", font_size=11, color=GOLD, bold=True)
add_text_box(slide11, Inches(1.1), Inches(2.2), Inches(3.0), Inches(0.35),
             "IHSIH009", font_size=22, color=WHITE, bold=True)
add_text_box(slide11, Inches(4.2), Inches(2.1), Inches(8.0), Inches(0.35),
             "AI-Driven Personalized Agricultural Advisory Service",
             font_size=16, color=GOLD_LIGHT, bold=True)
add_text_box(slide11, Inches(4.2), Inches(2.5), Inches(8.0), Inches(0.5),
             "Intelligent farm-to-market decision platform with regional price intelligence,\nnet realization calculation, buyer matching, aggregation and logistics optimization.",
             font_size=12, color=RGBColor(0xC0,0xE0,0xC0))

# Alternative PS
alts = [
    ("IIT2541", "Smart Health Monitoring", "IoT-based health monitoring with predictive diagnostics"),
    ("IIT2610", "Disaster Management", "AI-driven disaster prediction and response coordination"),
    ("CE25135", "Water Quality Monitoring", "Real-time water quality assessment and alerting"),
    ("ID25103", "Smart Education", "Adaptive learning platform for rural education access"),
]

ay = Inches(3.7)
for psid, title, desc in alts:
    add_rounded_rect(slide11, Inches(0.8), ay, Inches(11.7), Inches(0.7), WHITE, LIGHT_GRAY)
    add_text_box(slide11, Inches(1.1), ay + Inches(0.12), Inches(1.8), Inches(0.3),
                 psid, font_size=14, color=GREEN_DARK, bold=True)
    add_text_box(slide11, Inches(3.0), ay + Inches(0.12), Inches(3.5), Inches(0.3),
                 title, font_size=13, color=DARK_TEXT, bold=True)
    add_text_box(slide11, Inches(6.8), ay + Inches(0.15), Inches(5.5), Inches(0.35),
                 desc, font_size=11, color=MID_TEXT)
    ay += Inches(0.82)

add_slide_number(slide11, 11)


# ═══════════════════════════════════════════════════════════════════
# SLIDE 12 — CLOSING / WHY KISANLINK
# ═══════════════════════════════════════════════════════════════════
slide12 = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide12, GREEN_DARK)
add_rect(slide12, Inches(0), Inches(0), SLIDE_W, Inches(0.08), GREEN_ACCENT)

# Headline
add_text_box(slide12, Inches(1.0), Inches(0.6), Inches(11.3), Inches(0.8),
             "From farm to market \u2014 make the decision intelligent.",
             font_size=32, color=WHITE, bold=True, align=PP_ALIGN.CENTER)

# Value chain
chain = ["FARMER", "MARKET\nINTELLIGENCE", "BEST\nOPPORTUNITY", "BUYER\nMATCH", "SUPPLY\nAGGREGATION", "LOGISTICS", "FULFILMENT"]
chain_colors = [GREEN_DARK, GREEN_MID, GREEN_LIGHT, GOLD, GREEN_ACCENT, BLUE_ACCENT, GREEN_DARK]
cx = Inches(0.4)
cw = Inches(1.65)
ch = Inches(0.85)
cg = Inches(0.1)
cy_chain = Inches(1.8)

for i, (item, clr) in enumerate(zip(chain, chain_colors)):
    add_rounded_rect(slide12, cx, cy_chain, cw, ch, clr)
    add_text_box(slide12, cx + Inches(0.05), cy_chain + Inches(0.15), cw - Inches(0.1), Inches(0.6),
                 item, font_size=11, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    if i < len(chain) - 1:
        add_right_arrow(slide12, cx + cw, cy_chain + Inches(0.25), Inches(0.1), Inches(0.3), RGBColor(0x40,0x80,0x60))
    cx += cw + cg + Inches(0.1)

# Three takeaways
takeaways = [
    ("BETTER DECISIONS", "Net-realization engine compares\nregional opportunities holistically"),
    ("BETTER MARKET ACCESS", "Buyer matching + B2B aggregation\nfor fragmented supply"),
    ("SMARTER FULFILMENT", "OR-Tools VRP optimises\npickup and delivery routes"),
]
tx = Inches(0.8)
tw = Inches(3.7)
ty = Inches(3.1)
tg = Inches(0.3)

for title, desc in takeaways:
    add_rounded_rect(slide12, tx, ty, tw, Inches(1.5), GREEN_MID)
    add_text_box(slide12, tx + Inches(0.2), ty + Inches(0.15), tw - Inches(0.4), Inches(0.3),
                 title, font_size=14, color=GOLD, bold=True)
    add_multiline_box(slide12, tx + Inches(0.2), ty + Inches(0.5), tw - Inches(0.4), Inches(0.9),
                      desc.split("\n"), font_size=12, color=RGBColor(0xD0,0xE8,0xD0), line_spacing=1.4)
    tx += tw + tg

# Final statement
add_rounded_rect(slide12, Inches(1.5), Inches(4.9), Inches(10.3), Inches(1.0), RGBColor(0x08,0x20,0x10))
add_text_box(slide12, Inches(1.7), Inches(4.95), Inches(9.9), Inches(0.85),
             "\"KISANLINK AI is not just a marketplace.\n"
             "It is the intelligent decision and fulfilment layer around agricultural commerce.\"",
             font_size=16, color=GOLD_LIGHT, bold=True, align=PP_ALIGN.CENTER)

# Team info
add_rect(slide12, Inches(0), Inches(6.2), SLIDE_W, Inches(1.3), GREEN_MID)
add_text_box(slide12, Inches(1.0), Inches(6.3), Inches(11.3), Inches(0.5),
             "DOOM CODERS", font_size=28, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
add_text_box(slide12, Inches(1.0), Inches(6.75), Inches(11.3), Inches(0.35),
             "KISANLINK AI  |  IHSIH009  |  SIH 2026",
             font_size=14, color=GOLD_LIGHT, align=PP_ALIGN.CENTER)

add_slide_number(slide12, 12)


# ─── Save ─────────────────────────────────────────────────────────
output_path = os.path.join(os.path.dirname(__file__), "KISANLINK_AI_SIH2026.pptx")
prs.save(output_path)
print(f"Saved: {output_path}")
print(f"Slides: {len(prs.slides)}")
