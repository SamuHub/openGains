import type { Deporte } from "@opengains/core";
import { useId, type ReactNode } from "react";

/**
 * Ilustración de cada deporte para la cabecera del detalle y la miniatura de la lista, en lugar del mapa.
 * Mismas reglas en todas para que parezcan una serie: lienzo de 200×150, objeto sin personas sobre la banda,
 * trazo de tinta de 5 con puntas redondas, cuerpos en el color de las tarjetas y un solo detalle en rojo.
 * Los colores salen de los tokens, así que cambian solos con el tema.
 */
export function IlustracionDeporte({ deporte, className = "" }: { deporte: Deporte; className?: string }) {
  const id = `il${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg className={`il ${className}`} viewBox="0 0 200 150" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
      {DIBUJOS[deporte](id)}
    </svg>
  );
}

const sombra = (rx = 56, cy = 134) => <ellipse className="il-sombra" cx={100} cy={cy} rx={rx} ry={6} />;

/** Huella de pie descalzo que apunta hacia arriba con el centro en el origen: el dibujo es el pie izquierdo y se refleja para el derecho. */
const huella = (x: number, y: number, giro: number, izquierda: boolean, rojo = false) => (
  <g transform={`translate(${x} ${y}) rotate(${giro}) scale(${izquierda ? 1 : -1} 1)`} className={rojo ? "il-rojo" : "il-tinta"} stroke="none">
    <path d="M1 -12C9 -12 12 -5 11 4C10 11 8 15 8 20C8 26 4 29 0 29C-5 29-8 25-7 19C-6 12-9 7-9 0C-9 -8-5 -12 1 -12Z" />
    <circle cx={6} cy={-19} r={4.6} />
    <circle cx={-1.5} cy={-21} r={3.3} />
    <circle cx={-7} cy={-18.5} r={2.8} />
    <circle cx={-11} cy={-14} r={2.4} />
  </g>
);

const pasos = () => (
  <>
    {huella(48, 116, 38, true)}
    {huella(87, 103, 38, false)}
    {huella(90, 63, 38, true)}
    {huella(128, 49, 38, false, true)}
  </>
);

const DIBUJOS: Record<Deporte, (id: string) => ReactNode> = {
  carrera: () => (
    <>
      {sombra(70)}
      <path className="il-papel" d="M48 58C40 72 38 88 40 104H164C172 104 174 94 166 89C152 81 134 76 120 69L104 60C96 70 80 74 66 69C58 66 53 62 48 58Z" />
      <path className="il-rojo" stroke="none" d="M58 98L96 74L108 79L72 100Z" />
      <path strokeWidth={3.5} d="M106 70L112 63M117 75L123 68M128 80L134 73" />
      <path className="il-tinta" d="M38 102H168C174 102 175 108 171 112C167 116 161 118 153 118H52C43 118 37 112 38 102Z" />
    </>
  ),
  caminata: pasos,
  caminar: pasos,
  futbol: (id) => (
    <>
      {sombra(46)}
      <clipPath id={id}><circle cx={100} cy={72} r={44} /></clipPath>
      <circle className="il-papel" cx={100} cy={72} r={44} />
      <g clipPath={`url(#${id})`}>
        <g className="il-tinta" strokeWidth={3}>
          <polygon points="100,46 86.7,36.3 91.8,20.7 108.2,20.7 113.3,36.3" />
          <polygon points="124.7,63.9 129.8,48.3 146.2,48.3 151.3,63.9 138,73.6" />
          <polygon points="115.3,93.1 131.7,93.1 136.8,108.7 123.5,118.4 110.2,108.7" />
          <polygon points="84.7,93.1 89.8,108.7 76.5,118.4 63.2,108.7 68.3,93.1" />
          <polygon points="75.3,63.9 62,73.6 48.7,63.9 53.8,48.3 70.2,48.3" />
        </g>
        <path strokeWidth={3} d="M100 58V46M113.3 67.7L124.7 64M108.2 83.3L115.3 93M91.8 83.3L84.7 93M86.7 67.7L75.3 64M113.3 36.3L129.8 48.3M138 73.6L131.7 93.1M110.2 108.7H89.8M68.3 93.1L62 73.6M70.2 48.3L86.7 36.3" />
      </g>
      <polygon className="il-rojo" strokeWidth={3} points="100,58 113.3,67.7 108.2,83.3 91.8,83.3 86.7,67.7" />
      <circle cx={100} cy={72} r={44} />
    </>
  ),
  padel: () => (
    <>
      {sombra(60)}
      <g transform="rotate(-28 90 76)">
        <rect className="il-tinta" x={84} y={108} width={12} height={34} rx={4} />
        <path d="M84 104L88 110H92L96 104" />
        <path className="il-papel" d="M90 18C120 18 128 42 128 60C128 82 112 98 98 104H82C68 98 52 82 52 60C52 42 60 18 90 18Z" />
        <g className="il-tinta" stroke="none">
          {[[78, 40], [90, 36], [102, 40], [72, 54], [84, 52], [96, 52], [108, 54], [72, 68], [84, 66], [96, 66], [108, 68], [78, 82], [90, 80], [102, 82]]
            .map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={2.6} />)}
        </g>
      </g>
      <circle className="il-rojo" cx={150} cy={108} r={13} />
      <path className="il-linea-papel" strokeWidth={3} d="M140 100C146 104 146 112 140 116M160 100C154 104 154 112 160 116" />
    </>
  ),
  tenis: (id) => (
    <>
      {sombra(60)}
      <g transform="rotate(26 96 76)">
        <clipPath id={id}><ellipse cx={92} cy={52} rx={28} ry={36} /></clipPath>
        <rect className="il-tinta" x={87} y={112} width={10} height={32} rx={4} />
        <path d="M72 82Q88 100 92 114Q96 100 112 82" />
        <ellipse className="il-papel" cx={92} cy={52} rx={30} ry={38} />
        <path clipPath={`url(#${id})`} strokeWidth={2} d="M68 10V100M76 10V100M84 10V100M92 10V100M100 10V100M108 10V100M116 10V100M50 24H134M50 32H134M50 40H134M50 48H134M50 56H134M50 64H134M50 72H134M50 80H134" />
        <ellipse cx={92} cy={52} rx={30} ry={38} />
      </g>
      <circle className="il-rojo" cx={52} cy={108} r={13} />
      <path className="il-linea-papel" strokeWidth={3} d="M42 100C48 104 48 112 42 116M62 100C56 104 56 112 62 116" />
    </>
  ),
  baloncesto: () => (
    <>
      <rect className="il-papel" x={46} y={18} width={108} height={70} rx={8} />
      <rect strokeWidth={4} x={80} y={48} width={40} height={30} rx={2} />
      <path strokeWidth={3} d="M78 92L86 130M122 92L114 130M90 92L97 130M110 92L103 130M100 92V130M81 106H119M84 118H116M86 130H114" />
      <path className="il-linea-rojo" strokeWidth={7} d="M74 92H126" />
    </>
  ),
  voleibol: () => (
    <>
      <path d="M26 82V136M174 82V136" />
      <path strokeWidth={2} d="M26 98H174M26 108H174M26 118H174M36 90V126M50 90V126M64 90V126M78 90V126M92 90V126M106 90V126M120 90V126M134 90V126M148 90V126M162 90V126" />
      <path className="il-linea-rojo" strokeWidth={7} d="M26 88H174" />
      <circle className="il-papel" cx={100} cy={46} r={30} />
      <path strokeWidth={3.5} d="M100 46C98 34 90 22 78 18M100 46C112 42 126 46 130 56M100 46C94 56 94 68 98 76" />
      <circle cx={100} cy={46} r={30} />
    </>
  ),
  // Pared desplomada vista de lado: presas bajo el desplome, agujeros de tuerca en el lateral, colchoneta y
  // el saco de magnesio (el detalle rojo) con su cepillo.
  bloque: () => (
    <>
      {sombra(74, 139)}
      <rect className="il-papel" x={66} y={118} width={110} height={18} rx={5} />
      <path strokeWidth={2.5} d="M121 120V134" />
      <g className="il-tinta" strokeWidth={3}>
        <path d="M60 110C69 107 75 111 74 117C73 123 66 125 60 123Z" />
        <ellipse cx={84} cy={92} rx={10} ry={6} transform="rotate(-38 84 92)" />
        <ellipse cx={106} cy={74.5} rx={7} ry={5} transform="rotate(-38 106 74.5)" />
        <ellipse cx={129} cy={57} rx={11} ry={6.5} transform="rotate(-38 129 57)" />
        <ellipse cx={149} cy={40.5} rx={7} ry={5} transform="rotate(-38 149 40.5)" />
      </g>
      <path className="il-papel" d="M26 138V70L126 10L158 26L62 100V138Z" />
      <g className="il-tinta" stroke="none">
        {[[114, 30], [127, 30], [88, 43], [101, 43], [114, 43], [75, 56], [88, 56], [101, 56], [49, 69], [62, 69], [75, 69], [88, 69], [36, 82], [49, 82], [62, 82], [36, 95], [49, 95], [36, 108], [49, 108], [36, 121], [49, 121]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={2} />)}
      </g>
      <path strokeWidth={3} d="M161 96L170 78" />
      <path className="il-tinta" strokeWidth={3} d="M168 82L176 76L172 70L165 76Z" />
      <path className="il-rojo" d="M139 98C136 108 137 115 141 118C146 121 156 121 161 118C165 115 166 108 163 98Z" />
      <rect className="il-tinta" x={134} y={90} width={34} height={10} rx={5} />
    </>
  ),
  bici: () => (
    <>
      {sombra(76, 130)}
      <circle cx={56} cy={98} r={26} />
      <circle cx={144} cy={98} r={26} />
      <path className="il-linea-rojo" strokeWidth={6} d="M56 98L94 100L84 60L56 98M84 60L130 58L94 100" />
      <path d="M130 58L144 98M128 50L131 60M122 46H138M84 60L82 50M72 48H92" />
      <circle className="il-papel" cx={94} cy={100} r={6} />
      <path strokeWidth={4} d="M94 100L100 112M96 112H106" />
    </>
  ),
  natacion: () => (
    <>
      <path d="M52 66C36 66 30 78 34 90M148 66C164 66 170 78 166 90" />
      <ellipse className="il-rojo" cx={74} cy={66} rx={22} ry={15} />
      <ellipse className="il-rojo" cx={126} cy={66} rx={22} ry={15} />
      <path d="M96 66Q100 59 104 66" />
      <path className="il-linea-papel" strokeWidth={3} d="M64 60Q68 56 74 56M116 60Q120 56 126 56" />
      <path d="M36 110Q46 102 56 110T76 110T96 110T116 110T136 110T156 110T166 106M50 128Q60 120 70 128T90 128T110 128T130 128T150 128" />
    </>
  ),
  // Otra actividad: un cronómetro con la aguja en rojo.
  otro: () => (
    <>
      {sombra(44, 138)}
      <rect className="il-tinta" x={90} y={10} width={20} height={10} rx={3} />
      <path d="M100 20V32M136 40L144 32" />
      <circle className="il-papel" cx={100} cy={82} r={48} />
      <circle cx={100} cy={82} r={48} />
      <path strokeWidth={3} d="M100 42V50M100 114V122M60 82H68M132 82H140" />
      <path className="il-linea-rojo" strokeWidth={6} d="M100 82L124 60" />
      <circle className="il-tinta" stroke="none" cx={100} cy={82} r={6} />
    </>
  ),
};
