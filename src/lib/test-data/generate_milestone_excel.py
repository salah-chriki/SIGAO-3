import openpyxl
from openpyxl.styles import PatternFill, Font, Alignment
from openpyxl.comments import Comment

# Data for the table
rows = [
    [
        "Date d'ouverture",
        "Date de lancement prévue + 21j (si budget < 2M) ou + 40j (si budget ≥ 2M)",
        "Date de l'action 'Ouverture des plis' enregistrée automatiquement lors de l'ouverture effective",
        "Bouton 'Clôturer et Passer à l'Attribution'",
        "Dépend du budget total du DAO"
    ],
    [
        "Date d'achèvement",
        "Date d'ouverture + 15j",
        "Date de l'action 'Jugement définitif' enregistrée lors de la validation du jugement",
        "Bouton 'Passer à la Contractualisation'",
        ""
    ],
    [
        "Date d'approbation",
        "Date d'ouverture + 60j",
        "Date de l'action 'Approbation marché' enregistrée lors de l'approbation effective",
        "Bouton 'Approuver le Marché'",
        ""
    ],
    [
        "Date de visa (≥ 1M MAD)",
        "Date d'approbation + 20j (si montant marché ≥ 1M MAD)",
        "Date de l'action 'Visa marché' enregistrée lors de la validation du visa",
        "Bouton 'Viser le Marché'",
        "Jalons non requis si montant < 1M MAD"
    ],
    [
        "Date de notification d'approbation",
        "Date de visa (si requis) ou date d'approbation",
        "Date de l'action 'Notification d'approbation' enregistrée lors de la notification au titulaire",
        "Bouton 'Notifier l'Approbation'",
        "Si visa non requis, notification = approbation"
    ],
    [
        "Date d'enregistrement du marché",
        "Date de notification + 10j",
        "Date de l'action 'Enregistrement du marché' enregistrée lors de la remise/enregistrement",
        "Bouton 'Confirmer Remise Marché'",
        ""
    ],
    [
        "Date de commencement des travaux",
        "Date d'enregistrement + 10j",
        "Date de l'action 'Commencement des travaux' enregistrée lors de l'ordre de service",
        "Bouton 'Émettre Ordre Service'",
        ""
    ]
]

# Notes for each row (by index)
notes = [
    "La date réelle dépend du budget total du DAO.",
    "La date réelle dépend de la validation du jugement.",
    "La date réelle dépend de l'approbation effective.",
    "Ce jalon n'est requis que si le montant du marché est supérieur ou égal à 1M MAD.",
    "Si le visa n'est pas requis, la notification correspond à l'approbation.",
    "La date réelle dépend de la remise effective du marché.",
    "La date réelle dépend de l'ordre de service."
]

# Colors for rows (alternating for readability)
row_fills = [
    PatternFill(start_color="FFF2CC", end_color="FFF2CC", fill_type="solid"),
    PatternFill(start_color="E2EFDA", end_color="E2EFDA", fill_type="solid"),
]

# Create workbook and worksheet
wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Milestone Calculation"

# Header style
header_fill = PatternFill(start_color="BDD7EE", end_color="BDD7EE", fill_type="solid")
header_font = Font(bold=True)
header_alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

# Write header
for col, value in enumerate([
    "Jalon",
    "Règle de calcul (prévisionnel)",
    "Source de la date réelle",
    "Bouton cliqué (UI)",
    "Notes / Conditions"
], 1):
    cell = ws.cell(row=1, column=col, value=value)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = header_alignment

# Write data rows
for i, row in enumerate(rows):
    for j, value in enumerate(row, 1):
        cell = ws.cell(row=i+2, column=j, value=value)
        cell.alignment = Alignment(wrap_text=True, vertical="top")
        cell.fill = row_fills[i % 2]
    # Add notes as cell comment in last column
    note_cell = ws.cell(row=i+2, column=5)
    note_cell.value = row[4]
    note_cell.comment = Comment(notes[i], "Copilot")
    note_cell.fill = row_fills[i % 2]

# Adjust column widths
col_widths = [32, 45, 55, 32, 38]
for i, width in enumerate(col_widths, 1):
    ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = width

# Add important notes at the bottom of the sheet
notes_start_row = len(rows) + 4
ws.cell(row=notes_start_row, column=1, value="Notes importantes :").font = Font(bold=True, color="C00000")
ws.merge_cells(start_row=notes_start_row, start_column=1, end_row=notes_start_row, end_column=5)

important_notes = [
    "Principe clé : Si une date réelle est présente pour un jalon, l'estimation des dates prévisionnelles des jalons suivants est recalculée à partir de cette date réelle (et non plus à partir de la date prévisionnelle initiale). Cela permet de refléter la réalité du déroulement du projet dans le planning estimé.",
    "Les dates réelles sont récupérées automatiquement à partir de l'historique des actions réalisées par les utilisateurs (ex : validation, notification, ordre de service, etc.).",
    "Si un jalon est en retard, ce retard est reporté sur les jalons suivants (effet cascade).",
    "Certains jalons (ex : Visa) ne sont présents que si le montant du marché dépasse un seuil (≥ 1 000 000 MAD).",
    "La Date de lancement prévue est saisie par l'utilisateur lors de la création du DAO (Appel d'Offres) dans l'application, dans le formulaire de création du DAO."
]
for idx, note in enumerate(important_notes):
    cell = ws.cell(row=notes_start_row + 1 + idx, column=1, value=f"- {note}")
    cell.alignment = Alignment(wrap_text=True, vertical="top")
    ws.merge_cells(start_row=notes_start_row + 1 + idx, start_column=1, end_row=notes_start_row + 1 + idx, end_column=5)

# Remove old example sheet if it exists
if 'Exemple Chronologie' in wb.sheetnames:
    idx = wb.sheetnames.index('Exemple Chronologie')
    wb.remove(wb.worksheets[idx])

# Save as .xlsx
wb.save("/home/hamza-jb/Projects/ONSSA/SIGAO-3/src/lib/test-data/explication-calcul-dates-pour-le-rapport-ao-marche.xlsx")
