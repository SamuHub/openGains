"""Genera los ejemplos de los tests de cardio: recorridos inventados alrededor del Retiro (Madrid) con el formato de
exportación de Garmin. Son sintéticos a propósito (ruido del GPS, un salto, un semáforo y una cuesta conocidos);
los trazados reales llegan con la prueba en la calle.

Uso: python3 generar.py  (escribe retiro.gpx y paseo.tcx en esta carpeta)
"""
import math
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

random.seed(11)
AQUI = Path(__file__).parent
R = 6371008.8
VUELTA = [(40.41990, -3.68870), (40.42050, -3.68280), (40.41010, -3.67650), (40.40720, -3.68210), (40.40960, -3.69200), (40.41990, -3.68870)]


def dist(a, b):
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dl, dp = math.radians(b[1] - a[1]), p2 - p1
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def recorrido(vertices, metros):
    """Posición a `metros` a lo largo de la poligonal (da vueltas)."""
    tramos = [(a, b, dist(a, b)) for a, b in zip(vertices, vertices[1:])]
    total = sum(t[2] for t in tramos)
    m = metros % total
    for a, b, d in tramos:
        if m <= d:
            f = m / d
            return a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f
        m -= d
    return vertices[-1]


def ruido(lat, lon, metros):
    return lat + random.gauss(0, metros) / 111_320, lon + random.gauss(0, metros) / (111_320 * math.cos(math.radians(lat)))


def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


# Carrera: 5.200 m a 5:00/km, un punto cada 2 s, semáforo de 60 s en el metro 2.000, un salto de 400 m y una cuesta
# de 12 m que sube en los primeros 1.000 m de cada vuelta y baja en los siguientes 1.000.
inicio = datetime(2026, 11, 22, 8, 30, tzinfo=timezone.utc)
vuelta = sum(dist(a, b) for a, b in zip(VUELTA, VUELTA[1:]))
puntos, m, t = [], 0.0, 0
while m < 5200:
    lat, lon = ruido(*recorrido(VUELTA, m), 2.5)
    fase = m % vuelta
    ele = 655 + (12 * min(fase, 1000) / 1000 if fase < 1000 else max(0, 12 - 12 * (fase - 1000) / 1000)) + random.gauss(0, 0.6)
    if len(puntos) == 300:
        lat += 400 / 111_320  # salto del GPS
    puntos.append((inicio + timedelta(seconds=t), lat, lon, ele))
    t += 2
    if 2000 <= m < 2000 + 3.333 * 2:
        for _ in range(30):  # semáforo: 60 s quieto, con deriva
            la, lo = ruido(*recorrido(VUELTA, m), 2.5)
            puntos.append((inicio + timedelta(seconds=t), la, lo, ele))
            t += 2
    m += 3.333 * 2
pts = "\n".join(f'      <trkpt lat="{la:.7f}" lon="{lo:.7f}">\n        <ele>{e:.1f}</ele>\n        <time>{iso(ti)}</time>\n        <extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>{150 + i % 20}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>\n      </trkpt>' for i, (ti, la, lo, e) in enumerate(puntos))
(AQUI / "retiro.gpx").write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<gpx creator="Garmin Connect" version="1.1" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <metadata><time>{iso(inicio)}</time></metadata>
  <trk>
    <name>Madrid Carrera &amp; Retiro</name>
    <type>running</type>
    <trkseg>
{pts}
    </trkseg>
  </trk>
</gpx>
''')

# Caminata: 1.200 m a 1,3 m/s, un punto cada 5 s, en dos vueltas (Lap) con 2 minutos parados entre ellas.
inicio = datetime(2026, 11, 23, 17, 0, tzinfo=timezone.utc)
laps, m, t = [], 0.0, 0
for n in range(2):
    tps = []
    for _ in range(int(600 / 1.3 / 5) + 1):
        la, lo = ruido(*recorrido(VUELTA, m), 2)
        tps.append(f'''          <Trackpoint>
            <Time>{iso(inicio + timedelta(seconds=t))}</Time>
            <Position><LatitudeDegrees>{la:.7f}</LatitudeDegrees><LongitudeDegrees>{lo:.7f}</LongitudeDegrees></Position>
            <AltitudeMeters>660.0</AltitudeMeters>
            <DistanceMeters>{m:.1f}</DistanceMeters>
          </Trackpoint>''')
        t += 5
        m += 1.3 * 5
    m -= 1.3 * 5
    laps.append(f'''      <Lap StartTime="{iso(inicio)}">
        <TotalTimeSeconds>460</TotalTimeSeconds>
        <Track>
{chr(10).join(tps)}
        </Track>
      </Lap>''')
    t += 120
(AQUI / "paseo.tcx").write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities>
    <Activity Sport="Walking">
      <Id>{iso(inicio)}</Id>
{chr(10).join(laps)}
      <Notes>Paseo por el Retiro</Notes>
    </Activity>
  </Activities>
</TrainingCenterDatabase>
''')
print(len(puntos), "puntos en retiro.gpx; vuelta de", round(vuelta), "m")
