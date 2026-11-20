import os

base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "avatars")
os.makedirs(base, exist_ok=True)
colors = [
    "#1F3A93", "#0B1F4D", "#DC2626", "#0D9488",
    "#16A34A", "#F59E0B", "#7C3AED", "#0891B2",
    "#DB2777", "#65A30D", "#EA580C", "#475569",
]
for i, c in enumerate(colors, 1):
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">'
        f'<circle cx="48" cy="48" r="48" fill="{c}"/>'
        '<circle cx="48" cy="36" r="14" fill="#fff" opacity="0.9"/>'
        '<path d="M20 84c4-16 15-24 28-24s24 8 28 24" fill="#fff" opacity="0.9"/>'
        "</svg>"
    )
    with open(os.path.join(base, f"{i}.svg"), "w") as f:
        f.write(svg)
print("avatars written:", len(colors))
