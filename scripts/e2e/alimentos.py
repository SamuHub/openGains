"""Catálogo de comida inventado para los recorridos: escribe el SQL que lo carga.

Los nombres y las marcas no existen y los valores son redondos. Hay más de 20 yogures para probar la paginación.
"""
CODIGO = "2012345678903"  # EAN de uso interno: no es de ningún producto a la venta
BASICOS = {  # kcal, proteína, hidratos, grasa, fibra, azúcares por 100 g
    "Avena en copos": (372, 13.5, 58.7, 7, 10, 1), "Plátano": (89, 1.1, 20, .3, 2.6, 15), "Arroz blanco cocido": (130, 2.7, 28, .3, .4, .1),
    "Pechuga de pollo": (110, 23, 0, 1.5, 0, 0), "Aceite de oliva": (884, 0, 0, 100, 0, 0), "Pan integral": (247, 10, 41, 3.4, 7, 4),
    "Queso fresco": (174, 12, 3, 13, 0, 3), "Merluza": (80, 17, 0, 1.3, 0, 0), "Patata cocida": (86, 1.7, 18, .1, 1.8, .9),
    "Yogur natural": (61, 3.5, 4.7, 3.3, 0, 4.7),
}


def norma(s):
    return s.lower().translate(str.maketrans("áéíóúñ", "aeioun"))


def sql():
    filas = [(n, None, None, "generic", 95, v) for n, v in BASICOS.items()]
    filas.append(("Yogur al estilo griego de prueba", "Granja Inventada", CODIGO, "product", 90, (120, 3.5, 13, 6, 0, 13)))
    sabores = ("fresa", "limón", "coco", "vainilla", "melocotón", "piña", "frambuesa", "mango", "café", "avellana", "miel", "cereza")
    for i, s in enumerate(sabores):
        filas.append((f"Yogur de {s}", "Granja Inventada", None, "product", 80, (80 + i, 3.2, 12 + i / 4, 2.1, 0, 12)))
        filas.append((f"Yogur desnatado de {s}", "La Vaca de Papel", None, "product", 75, (40 + i, 4.1, 6 + i / 4, .1, 0, 6)))
    filas += [(f"Postre de {s}", "La Vaca de Papel", None, "product", 70, (130 + i, 3, 20 + i / 4, 4, 0, 18)) for i, s in enumerate(sabores[:8])]
    t = lambda x: "null" if x is None else "'" + x + "'"
    return "insert into nutricion.food_catalog_items (id, source, source_id, display_name, normalized_name, brand, normalized_brand, barcode, catalogue_type, " \
        "quality_score, is_active, calories_per_100g, protein_per_100g, carbohydrates_per_100g, fat_per_100g, fiber_per_100g, sugars_per_100g) values " + ",".join(
            f"(gen_random_uuid(), 'prueba', '{i}', {t(n)}, {t(norma(n))}, {t(m)}, {t(m and norma(m))}, {t(c)}, '{tipo}', {q}, true, {', '.join(map(str, v))})"
            for i, (n, m, c, tipo, q, v) in enumerate(filas))
