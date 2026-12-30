"""Taxonomía común: músculos canónicos, regiones del mapa corporal y articulaciones.

Las regiones son los ids de `body-muscles` (Apache-2.0) sin el sufijo -left/-right;
el frontend los expande a los dos lados (o a uno solo en ejercicios unilaterales).
"""

# id canónico -> (nombre en español, regiones del mapa, zona, patrón)
# zona: torso_sup | brazos | core | tren_inf | cuello ; patrón: empuje | tirón | pierna | core | None
MUSCULOS = {
    "pecho":              ("Pecho",                     ["chest-upper", "chest-lower"],              "torso_sup", "empuje"),
    "deltoide_anterior":  ("Deltoides anterior",        ["shoulder-front"],                          "torso_sup", "empuje"),
    "deltoide_lateral":   ("Deltoides lateral",         ["shoulder-side"],                           "torso_sup", "empuje"),
    "deltoide_posterior": ("Deltoides posterior",       ["deltoid-rear"],                            "torso_sup", "tirón"),
    "manguito_rotador":   ("Manguito rotador",          ["deltoid-rear"],                            "torso_sup", "tirón"),  # sin región propia: aproximación
    "trapecio":           ("Trapecio superior",         ["traps-upper"],                             "torso_sup", "tirón"),
    "espalda_alta":       ("Espalda alta (romboides, trapecio medio/inferior)", ["traps-mid", "traps-lower"], "torso_sup", "tirón"),
    "dorsal":             ("Dorsal ancho",              ["lats-upper", "lats-mid", "lats-lower"],    "torso_sup", "tirón"),
    "lumbar":             ("Lumbar (erectores, cuadrado lumbar)", ["lower-back-erectors", "lower-back-ql", "spine"], "core", "pierna"),
    "biceps":             ("Bíceps y braquial",         ["biceps"],                                  "brazos", "tirón"),
    "triceps":            ("Tríceps",                   ["triceps-long", "triceps-lateral"],         "brazos", "empuje"),
    "antebrazo":          ("Antebrazo y agarre",        ["forearm", "forearm-flexors", "forearm-extensors"], "brazos", "tirón"),
    "abdomen":            ("Abdomen",                   ["abs-upper", "abs-lower"],                  "core", "core"),
    "oblicuos":           ("Oblicuos",                  ["obliques"],                                "core", "core"),
    "serrato":            ("Serrato anterior",          ["serratus-anterior"],                       "torso_sup", "empuje"),
    "gluteo":             ("Glúteo mayor",              ["gluteus-maximus"],                         "tren_inf", "pierna"),
    "gluteo_medio":       ("Glúteo medio y abductores", ["gluteus-medius"],                          "tren_inf", "pierna"),
    "flexores_cadera":    ("Flexores de cadera",        ["hip-flexor"],                              "tren_inf", "pierna"),
    "aductores":          ("Aductores",                 ["adductors"],                               "tren_inf", "pierna"),
    "cuadriceps":         ("Cuádriceps",                ["quads"],                                   "tren_inf", "pierna"),
    "isquiotibiales":     ("Isquiotibiales",            ["hamstrings-medial", "hamstrings-lateral"], "tren_inf", "pierna"),
    "gemelos":            ("Gemelos",                   ["calves-gastroc-medial", "calves-gastroc-lateral"], "tren_inf", "pierna"),
    "soleo":              ("Sóleo",                     ["calves-soleus"],                           "tren_inf", "pierna"),
    "tibial":             ("Tibial anterior",           ["tibialis-anterior"],                       "tren_inf", "pierna"),
    "cuello":             ("Cuello",                    ["neck", "nape"],                            "cuello", None),
}

# término de origen (las tres fuentes, normalizado a minúsculas con espacios) -> músculos canónicos.
# Lista vacía = no es un músculo (no cuenta series); puede aportar región o articulación abajo.
MAPEO = {
    # pecho
    "pectorals": ["pecho"], "pectoralis major": ["pecho"], "chest": ["pecho"], "upper chest": ["pecho"],
    # hombro (los genéricos se resuelven por nombre del ejercicio en resolver_hombro)
    "anterior deltoid": ["deltoide_anterior"], "lateral deltoid": ["deltoide_lateral"],
    "posterior deltoid": ["deltoide_posterior"], "rear deltoids": ["deltoide_posterior"],
    "delts": ["*hombro"], "deltoids": ["*hombro"], "shoulders": ["*hombro"],
    "rotator cuff": ["manguito_rotador"],
    # espalda
    "trapezius": ["trapecio"], "traps": ["trapecio"],
    "upper back": ["espalda_alta"], "middle back": ["espalda_alta"], "rhomboids": ["espalda_alta"],
    "lats": ["dorsal"], "latissimus dorsi": ["dorsal"],
    "back": ["dorsal", "espalda_alta"],
    "lower back": ["lumbar"], "erector spinae": ["lumbar"], "spine": ["lumbar"], "quadratus lumborum": ["lumbar"],
    # brazos
    "biceps": ["biceps"], "brachialis": ["biceps"],
    "triceps": ["triceps"], "triceps brachii": ["triceps"],
    "forearms": ["antebrazo"], "forearm flexors": ["antebrazo"], "wrist flexors": ["antebrazo"],
    "wrist extensors": ["antebrazo"], "grip muscles": ["antebrazo"], "wrists": ["antebrazo"], "hands": ["antebrazo"],
    # core
    "abs": ["abdomen"], "abdominals": ["abdomen"], "rectus abdominis": ["abdomen"],
    "transverse abdominis": ["abdomen"], "lower abs": ["abdomen"],
    "core": ["abdomen", "oblicuos"], "obliques": ["oblicuos"],
    "serratus anterior": ["serrato"],
    # cadera y pierna
    "glutes": ["gluteo"], "gluteus maximus": ["gluteo"],
    "gluteus medius": ["gluteo_medio"], "abductors": ["gluteo_medio"],
    "hip flexors": ["flexores_cadera"],
    "adductors": ["aductores"], "groin": ["aductores"], "inner thighs": ["aductores"],
    "quadriceps": ["cuadriceps"], "quads": ["cuadriceps"],
    "hamstrings": ["isquiotibiales"],
    "calves": ["*gemelo"], "gastrocnemius": ["gemelos"], "soleus": ["soleo"],
    "shins": ["tibial"],
    # cuello
    "neck": ["cuello"], "sternocleidomastoid": ["cuello"], "levator scapulae": ["cuello"],
    # no musculares
    "cardiovascular system": [], "ankles": [], "ankle stabilizers": [], "feet": [],
}

# Términos no musculares que sí pintan una región o etiquetan una articulación.
REGION_EXTRA = {"ankles": ["foot"], "ankle stabilizers": ["foot"], "feet": ["foot"]}

def resolver_hombro(nombre_en: str) -> list[str]:
    """Resuelve 'shoulders/delts/deltoids' a cabezas concretas según el nombre del ejercicio.
    Lo que no encaja queda en anterior+lateral y se lista en la revisión."""
    n = nombre_en.lower()
    if any(k in n for k in ("rear delt", "reverse fly", "reverse flye", "face pull", "rear lateral", "bent over lateral")):
        return ["deltoide_posterior"]
    if any(k in n for k in ("lateral raise", "side raise", "upright row", "y raise", "lateral")):
        return ["deltoide_lateral"]
    if any(k in n for k in ("front raise", "press", "push", "dip", "arnold")):
        return ["deltoide_anterior"]
    return ["deltoide_anterior", "deltoide_lateral"]


def resolver_gemelo(nombre_en: str) -> list[str]:
    """'calves' genérico: con rodilla flexionada (sentado) trabaja sobre todo el sóleo."""
    return ["soleo"] if "seated" in nombre_en.lower() else ["gemelos"]


def norm_termino(t) -> str:
    return str(t).strip().lower().replace("_", " ")
