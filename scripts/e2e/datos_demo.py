"""Genera una exportación de OpenGains con ~9 semanas de entrenos de ejemplo (para probar estadísticas).

Uso: python3 scripts/e2e/datos_demo.py salida.json
Empuje (lunes), tirón (miércoles), pierna (viernes) con progresión de cargas.
Los datos son inventados a propósito: solo sirven para pruebas y capturas.
"""
import json
import random
import sys
import uuid
from datetime import datetime, timedelta

random.seed(7)
ahora = datetime.now()
lunes = (ahora - timedelta(days=ahora.weekday())).replace(hour=18, minute=30, second=0, microsecond=0)
perfil = str(uuid.uuid4())
ms = lambda d: int(d.timestamp() * 1000)
datos = {"perfiles": [{"id": perfil, "nombre": "Demo", "creado": ms(ahora), "actualizado": ms(ahora)}],
         "ajustes": [], "sesiones": [], "bloques": [], "series": [], "prefs": []}

RUTINAS = {
    "Empuje": [("f-0025", 60, 2.5, 8), ("f-0405", 20, 1, 10), ("f-0334", 8, 0.5, 12), ("f-0201", 25, 1.25, 12)],
    "Tirón": [("f-0652", 0, 1.25, 8), ("f-0027", 50, 2.5, 10), ("f-0294", 12, 0.5, 10), ("t-cable-bar-face-pull", 15, 1.25, 15)],
    "Pierna": [("f-0043", 80, 2.5, 6), ("f-0085", 70, 2.5, 8), ("f-0739", 120, 5, 12), ("f-0605", 40, 2.5, 12)],
}
DIAS = {"Empuje": 0, "Tirón": 2, "Pierna": 4}


def sesion(nombre, inicio, semana):
    sid = str(uuid.uuid4())
    dur = timedelta(minutes=random.randint(48, 70))
    datos["sesiones"].append({"id": sid, "perfilId": perfil, "nombre": nombre, "inicio": ms(inicio), "fin": ms(inicio + dur),
                              "estado": "terminada", "valoracion": random.choice([3, 4, 4, 5]), "actualizado": ms(inicio + dur)})
    for orden, (ej, base, inc, reps) in enumerate(RUTINAS[nombre]):
        bid = str(uuid.uuid4())
        datos["bloques"].append({"id": bid, "sesionId": sid, "perfilId": perfil, "ejercicioId": ej, "orden": orden,
                                 "fecha": ms(inicio), "descanso": None, "actualizado": ms(inicio)})
        series = []
        kg = base + inc * (semana // 2)  # doble progresión: sube cada dos semanas
        if orden == 0 and base:
            series.append(dict(tipo="calentamiento", kg=round(kg * 0.5 / 2.5) * 2.5, reps=10, segundos=None))
        for i in range(3):
            r = reps + (semana % 2) * 2 - i
            series.append(dict(tipo="normal", kg=kg, reps=max(1, r), segundos=None))
        for j, s in enumerate(series):
            datos["series"].append({"id": str(uuid.uuid4()), "sesionId": sid, "bloqueId": bid, "orden": j, "metros": None,
                                    "hecha": 1, "hechaEn": ms(inicio), "actualizado": ms(inicio), **s})


for semana in range(9):
    ini = lunes - timedelta(weeks=8 - semana)
    for nombre, dia in DIAS.items():
        cuando = ini + timedelta(days=dia, minutes=random.randint(-40, 60))
        if cuando > ahora:
            continue
        if semana == 5 and nombre == "Pierna":
            continue  # una semana floja: rompe la racha de 3 días
        sesion(nombre, cuando, semana)

json.dump({"formato": "opengains-export", "version": 1, "exportado": ahora.isoformat(), "datos": datos}, open(sys.argv[1], "w"))
print(len(datos["sesiones"]), "sesiones,", len(datos["series"]), "series")
