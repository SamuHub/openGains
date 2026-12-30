"""Qué movimiento es cada ejercicio y cómo se carga. Las reglas miran el nombre original (alias en inglés), por orden;
las excepciones van por identificador, porque el nombre engaña."""
import re

R = re.compile
MAT = {"Barra": "bar", "Barra Z": "bar", "Barra hexagonal": "hex", "Mancuernas": "db", "Kettlebell": "db", "Polea": "pol",
       "Máquina": "maq", "Prensa": "disc", "Multipower": "sm", "Lastre": "plato", "Otro": "plato", "Balón medicinal": "plato"}

# Medidas de verdad: el mismo ejercicio que en la fuente, sin factor.
MEDIDAS = {"f-0025": "bench_press", "f-0047": "incline_bench_press", "f-0043": "back_squat", "f-0042": "front_squat", "f-0032": "deadlift",
           "f-0117": "sumo_deadlift", "t-barbell-overhead-press": "overhead_press", "f-3017": "pendlay_row", "f-0648": "power_clean",
           "f-0652": "pullup", "f-1326": "chinup", "f-0251": "dip"}

# Una sola mancuerna o kettlebell con una mano, aunque no estuviera marcado como unilateral (visto en sus instrucciones).
UNA_MANO = set("""f-0297 f-1437 f-0863 f-1735 f-1673 f-0402 f-0403 f-0407 f-0418 f-0430 f-1742 f-0517 f-0524 f-0525 f-0530 f-0532 f-0535
f-0543 f-0551 f-0554 f-0777 f-3635 f-1732 f-0341 f-0347 f-2705 f-0349 f-2706 f-0372 f-0428 f-2803 t-seated-calf-raise f-0365 f-0397 f-0523 f-1651""".split())
# Una sola con las dos manos, o apoyada en el cuerpo.
UNA_DOS = set("""f-0288 f-0291 f-1760 f-0337 f-0339 f-1284 f-0373 f-0375 f-1294 f-1295 f-0389 f-1379 f-2188 f-2189 f-0433 f-2808 f-1746 f-0533 f-0534
f-0536 f-0548 f-0549 f-0550 f-0552 t-dumbbell-back-extension t-dumbbell-cossack-squat t-dumbbell-decline-crunch-behind-head t-dumbbell-feet-elevated-glute-bridge
t-dumbbell-goblet-alternating-curtsy-lunge t-dumbbell-goblet-forward-lunge t-dumbbell-goblet-reverse-lunge t-dumbbell-goblet-split-squat
t-dumbbell-goblet-bulgarian-split-squat t-dumbbell-good-morning t-dumbbell-halo t-dumbbell-heels-elevated-hip-thrust t-dumbbell-russian-twist t-dumbbell-situp
t-dumbbell-sumo-squat t-dumbbell-tibialis-raise t-kettlebell-alternating-curtsy-lunge t-kettlebell-front-raise t-kettlebell-goblet-curl t-kettlebell-halo
t-kettlebell-hip-thrust t-kettlebell-spinal-jefferson-curl t-kettlebell-sumo-deadlift t-dumbbell-superman t-dead-bug-weighted f-1733 f-5201
t-kettlebell-assisted-bulgarian-split-squat t-dumbbell-single-leg-hip-thrust t-dumbbell-figure-four-heels-elevated-hip-thrust f-0371""".split())
# Unilaterales de verdad (pierna o lado) que llevan una mancuerna en cada mano.
DOS_Y_UNI = set("""f-0410 f-0411 t-dumbbell-step-up-low t-front-foot-elevated-split-squat t-kickstand-dumbbell-romanian-deadlift f-1684""".split())
# Poleas con un asa en cada mano.
DOS_POLEAS = set("""f-0151 t-cable-chest-press f-2144 f-1268 f-1261 f-0169 f-0148 f-0219 f-0154 f-0215 f-0225 f-0240 f-0153 f-1269 f-1270 f-0227 f-0179 f-0185
f-0188 f-0158 f-0171 f-0170 f-0155 f-0178 f-1728 f-1645 f-1636 f-1643 f-1637 f-1320 t-cable-supinating-row t-cross-body-cable-tricep-extension""".split())
# Una mano o un lado en polea, sin marcar.
UNA_POLEA = set("""f-0149 f-0860 f-0202 f-0152 f-1631 f-0244 f-2464 f-0168 f-0228 f-0235 f-0216 f-0211 f-0222 f-0221 f-0223 f-2399 f-0243 f-0862 f-0230 f-0174""".split())
UNA_MAQ = {"f-2287", "f-2286"}
DISCOS = {"f-0606", "f-3200", "f-1349", "f-1351", "t-chest-supported-t-bar-row", "t-hammer-strength-iso-lateral-row", "t-hammer-strength-single-arm-iso-lateral-row",
          "t-reverse-hack-squat", "t-pendulum-squat-v-squat", "t-belt-squat"}
LANDMINE = {"t-landmine-t-bar-rows", "t-meadows-row", "t-single-arm-landmine-row", "t-landmine-press", "t-single-arm-landmine-press", "f-3237", "f-0562", "f-0574", "f-0589"}
# Prensa a 45°: el carro también pesa.
TRINEO = {"f-0739", "f-1464", "f-1463", "f-0740", "f-1425", "f-0738", "f-1391", "f-1392"}
AYUDA = {"f-0015", "f-0017", "f-1431", "f-1432", "f-0572", "f-0009", "f-2364", "f-0019"}

FUERA = [
  ("cardio", R(r"stationary bike|elliptical|stepmill|cross trainer|treadmill|^run|push to run|short stride|high knees|wheel run|jump rope|bear crawl|burpee|high knee against|jack jump|mountain climber|skater|ski step|star jump|scissor jumps|astride|back and forth|half knee bends|swing 360|quick feet|battling|boxing|hands bike|ski ergometer|wind sprints|squat thrusts|sprinter start|man maker|devil press|spider crawl|left hook")),
  ("salto", R(r"jump|pogo|hop\b|plyo|clap push|drop push|speed squat|tire flip|sledge hammer|bowling|multiple response|depth jump")),
  ("balon", R(r"medicine ball (catch|overhead slam|chest|throw|supine)|slam|wall ball|^medicine ball")),
  ("movil", R(r"toe touch|twist \(male\)|bird dog|pelvic tilt|spine twist|swimmer|overhead reach|balance board|roller seated|standing archer|upward|stretch|seated leg raise$|potty squat|inchworm|cobra|kick out sit|exercise ball hug|lower back curl|crab twist|outside leg kick|inside leg kick|around world|round arm|step with swing|lunge with swing|bodyweight spinal|two toe|quads$|arm slingers|monster walk|leg concentration|side lying biceps|body-up|elbow lift|ball alternating arm|bodyweight deadlift|single legged romanian|hip hinge|leg hinge|flutter|lunge with twist|step to overhead|stalder|iron cross|dumbbell raise$|push and pull bodyweight|london bridge|\bflag\b(?<!dragon flag)|elevator")),
  ("peso", R(r"carry|farmers|overhead hold|plate pinch|sled p|weighted front plank|dumbbell side plank|towel isometric|isometric chest|isometric wipers")),
  ("raro", R(r"rollerout|ab rollerout|assisted lying leg raise|assisted hanging|assisted sit|assisted prone|assisted standing triceps|pirate|backpack|figure 8|side plank with rear|muscle.?up on|wrist rollerer|hand squeeze|speed|push-up medicine|knees\)$ 0")),
]
FUERA_ID = {"f-1701": "raro", "f-0663": "raro", "f-0545": "salto", "f-1310": "salto", "f-0660": "raro", "f-1274": "raro", "f-3643": None, "f-3301": None,
  "f-0624": None, "f-3303": None, "f-0609": "raro", "f-3291": "raro", "f-3239": None, "f-1421": "movil", "f-0664": None, "f-0709": "movil", "f-0014": "raro", "f-3642": "movil", "f-0130": None,
  "f-0232": "raro", "f-0100": "raro", "f-0050": "raro", "f-0328": "raro", "f-0759": "raro", "f-0458": "raro", "f-0040": "raro", "f-0071": "raro", "f-3235": "raro",
  "t-suspension-power-pull": "movil", "t-suspension-crossing-balance-lunge": "movil", "t-suspension-burpee": "cardio", "f-1354": "balon", "f-1656": "raro",
  "f-0467": None, "t-dumbbell-superman": "raro", "f-3222": "salto", "f-0777": None, "f-1201": "cardio", "f-1420": "salto", "f-2798": "salto",
  "f-0053": "salto", "f-0371": "salto", "f-0101": "salto", "f-0020": "movil", "f-0689": None, "f-3533": "movil", "f-1688": "movil", "f-2612": "cardio",
  "t-dead-bug-weighted": "raro", "f-1295": None, "f-0466": None, "f-0678": None, "f-1758": "raro", "f-3543": "salto", "f-0628": "movil", "f-0730": None, "f-3667": None,
  "t-suspension-resisted-rotation": "movil", "t-suspension-clock-press": None, "f-0720": None, "f-3304": None, "f-3215": "movil", "f-3218": "movil", "f-3214": "movil",
  "f-3639": "movil", "f-3561": None, "f-1417": "movil", "f-1416": "movil", "f-3297": None}

# (patrón, movimiento, k, matiz). Con kilos. k corrige el factor por postura.
KG = [
  # combinados y olímpicos
  (r"leg wide press", "prensa", 1, ""), (r"twisting bench", "press_banca", .95, "con giro"), (r"bent over (one|two|triceps).*|bent over triceps", "triceps_patada", 1, "tronco inclinado"),
  (r"with bicep$", "curl", .9, "limita el curl"), (r"hanging leg-hip raise", "piernas_peso", 1, ""), (r"(single leg|figure four).*hip thrust", "hip_thrust", .72, "a una pierna"),
  (r"dumbbell standing triceps ext", "triceps_nuca", 1, ""),
  (r"clean and jerk|clean and press", "cargada_press", 1, ""), (r"squat jerk", "empuje_piernas", 1, ""),
  (r"thruster", "thruster", 1, ""), (r"split jerk|push jerk|push press|jerk", "empuje_piernas", 1, ""),
  (r"curl to shoulder press|hammer curl and press", "curl", .92, "limita el curl, que va en medio"),
  (r"muscle snatch", "cargada", .55, "arrancada sin caída"), (r"hang snatch", "cargada", .82, "arrancada desde colgado"), (r"power snatch", "cargada", .76, "arrancada de potencia"),
  (r"snatch.grip deadlift", "peso_muerto", .85, "agarre muy ancho"), (r"snatch.grip high pull", "cargada", .95, "tirón alto"), (r"snatch pull", "cargada", 1.15, "sin recibir la barra"),
  (r"barbell one arm snatch", "cargada", .45, "con una mano"), (r"barbell snatch", "cargada", .90, "algo menos que la cargada"),
  (r"snatch", "arrancada_kb", 1, ""), (r"hang power clean", "cargada", .97, "desde colgado"), (r"barbell.*clean(?!.*squat)|^hang clean|power clean", "cargada", 1.05, "recibiendo abajo"),
  (r"bottoms up", "cargada_kb", .55, "la kettlebell boca abajo: manda el agarre"), (r"clean(?!.*(grip|squat))", "cargada_kb", 1, ""),
  (r"turkish|bent press", "molino", 1.1, "se sostiene el peso por encima de la cabeza"), (r"windmill|spell caster", "molino", 1, ""), (r"halo", "halo", 1, ""),
  # cuello y antebrazo
  (r"neck (curl|ext)", "cuello", 1, ""),
  (r"pronation|supination|one arm rotate", "pronacion", 1, ""), (r"finger curl|gripper", "muneca", 1.2, "solo los dedos"),
  (r"revers\w* wrist curl|wrist extensor", "muneca_ext", 1, ""), (r"palms down wrist", "muneca_ext", 1, ""), (r"wrist (curl|flexor)", "muneca", 1, ""), (r"wrist", "muneca", 1, ""),
  # pierna: gemelo antes que prensa
  (r"pullover hip extension", "pullover", .9, "con la cadera en alto"),
  (r"tibialis|toe raise|reverse calf", "tibial", 1, ""), (r"calf (press|raise).*(leg press)|calf press|hack.*calf|angled calf|lying calf", "gemelo_prensa", 1, ""),
  (r"seated.*calf|calf.*seated", "gemelo_sentado", 1, ""), (r"calf|rotary calf", "gemelo_pie", 1, ""),
  (r"calf raise machine shrug", "encogimiento", 1, ""),
  (r"hip adduction", "aduccion", 1, ""), (r"hip abduction", "abduccion", 1, ""), (r"kickback machine|straight leg kickback|hip extension", "patada_gluteo", 1, ""),
  (r"hip thrust|glute bridge|lying lifting|hip raise$", "hip_thrust", 1, ""),
  (r"leg extension", "ext_cuadriceps", 1, ""), (r"leg curl|hamstring curl|femoral", "curl_femoral", 1, ""),
  (r"closer hack|sled.*hack squat|reverse hack|lying squat", "sentadilla_hack", 1, ""), (r"leg press", "prensa", 1, ""),
  (r"pendulum", "sentadilla_hack", .85, "sin tanto apoyo"), (r"belt squat", "sentadilla", 1.0, "la carga cuelga de la cadera"),
  (r"sissy", "sentadilla_sissy", 1, ""), (r"overhead squat", "sentadilla_cabeza", 1, ""), (r"zercher", "sentadilla", .80, "barra en los codos"),
  (r"jefferson squat", "sentadilla", .95, "barra entre las piernas"), (r"on knees", "sentadilla", 1.05, "de rodillas, recorrido corto"), (r"frankenstein", "sentadilla_frontal", .85, "sin sujetar la barra"),
  (r"pistol|one leg squat|single.leg barbell squat|single leg squat", "una_pierna", 1, ""),
  (r"bulgarian|single leg split squat|front.foot.elevated", "bulgara", 1, ""), (r"step.?up", "cajon", 1, ""),
  (r"curtsy|lateral lunge|side split|cossack", "zancada", .80, "zancada lateral o cruzada"), (r"overhead|triceps ext.*0", None, 1, ""),
  (r"forward lunge triceps", "triceps_nuca", 1, "limita el tríceps"), (r"lunge.*(bicep|curl)|curl.*lunge", "curl", .92, "limita el curl"), (r"biceps curl squat", "curl", .92, "limita el curl"),
  (r"lunge|split squat", "zancada", 1, ""),
  (r"front.*squat|clean.grip front", "sentadilla_frontal", 1, ""), (r"goblet squat", "sentadilla", 1, ""),
  (r"pause squat", "sentadilla", .90, "con pausa abajo"), (r"banded back", "sentadilla", .82, "la goma suma peso arriba"), (r"bench squat", "sentadilla", .98, "hasta el banco"),
  (r"hack squat", "sentadilla", .85, "barra por detrás"), (r"chair squat", "sentadilla", .85, "pies adelantados"), (r"narrow stance", "sentadilla", .93, "pies juntos"),
  (r"low bar", "sentadilla", 1.03, "barra baja"), (r"squat row", "remo_polea", .9, "con sentadilla"), (r"squatting curl", "curl", .9, "en cuclillas"), (r"squat", "sentadilla", 1, ""),
  # bisagras
  (r"jefferson curl", "jefferson_curl", 1, ""), (r"good morning", "buenos_dias", 1, ""), (r"swing", "swing", 1, ""), (r"pull through", "pull_through", 1, ""),
  (r"back extension|hyperext", "ext_lumbar", 1, ""), (r"single leg.*(deadlift)|kickstand|cross body romanian|single.leg dumbbell romanian", "rumano_una", 1, ""),
  (r"deficit.*romanian", "rumano", .94, "con más recorrido"), (r"romanian|stiff leg dead|straight leg dead", "rumano", 1, ""), (r"one arm side deadlift", "peso_muerto", .42, "con una mano"),
  (r"rack pull", "peso_muerto", 1.15, "recorrido corto"), (r"deficit", "peso_muerto", .92, "con más recorrido"), (r"deadlift", "peso_muerto", 1, ""),
  # hombro y trapecio
  (r"(incline|decline) shrug", "encog_inclinado", 1, ""), (r"shrug", "encogimiento", 1, ""),
  (r"upright row|sumo high pull", "remo_menton", 1, ""), (r"cuban|w-press", "press_cubano", 1, ""),
  (r"external (shoulder )?rotation|shoulder external", "rot_externa", 1, ""), (r"internal rotation", "rot_interna", 1, ""),
  (r"face pull", "face_pull", 1, ""), (r"y-raise|t-raise", "pajaros", .75, "brazos en Y o en T"),
  (r"rear delt row|rear delt row", "remo_hombro", 1, ""), (r"rear (delt|lateral|fly)|revers\w* fly|deltoid rear", "pajaros", 1, ""), (r"lateral bent.over", "pajaros", 1, ""),
  (r"lateral to front", "elev_lateral", .85, "lateral y frontal seguidas"), (r"lateral raise|side lying one hand raise", "elev_lateral", 1, ""),
  (r"front raise|forward raise|front shoulder raise|incline raise|alternate raise", "elev_frontal", 1, ""),
  (r"landmine press", "press_landmine", 1, ""), (r"arnold", "press_arnold", 1, ""), (r"z press", "press_z", 1, ""), (r"bradford|behind.*(neck|head).*(press|military)", "press_tras_nuca", 1, ""),
  (r"scott press", "press_hombros", .8, "delante de la cara"), (r"anti gravity", "press_cubano", .7, "tumbado boca abajo"),
  (r"shoulder press|military|overhead press$|overhead press machine|alternate shoulder|seesaw|alternate side press|bench seated press|seated alternate press|palms? in press|kettlebell alternating press$|kettlebell seated press", "press_hombros", 1, ""),
  # pecho
  (r"straight arm pullover|decline pullover$", "pullover_recto", 1, ""), (r"pullover", "pullover", 1, ""), (r"svend", "svend", 1, ""),
  (r"jm bench", "press_jm", 1, ""),
  (r"upper chest cross|low fly|incline.*(fl[yi]|breeding)", "aperturas_baja", 1, ""), (r"decline.*fly", "aperturas", 1.0, "declinado"), (r"\bfl(y|ies|yes)\b|cross-?overs?( variation|s)?$|crossovers", "aperturas", 1, ""),
  (r"high incline", "press_inclinado_alto", 1, ""), (r"incline.*close.?grip.*press", "press_inclinado", .92, "agarre cerrado"), (r"incline.*reverse.grip.*press", "press_inclinado", .88, "agarre supino"),
  (r"decline.*close grip (bench|to)|decline.*close grip", "press_cerrado", 1, ""), (r"decline.*reverse.?grip|reverse.*decline", "press_invertido", 1.05, "declinado"),
  (r"(incline).*(press)|alternate press 0|palms in incline", "press_inclinado", 1, ""), (r"decline.*press", "press_declinado", 1, ""),
  (r"reverse.*(bench press|grip press)|reverse.?grip press", "press_invertido", 1, ""), (r"close.?grip.*(bench|press)|narrow.*press|elbow press", "press_cerrado", 1, ""),
  (r"floor press|press on floor", "press_suelo", 1, ""), (r"pin press", "press_banca", .97, "desde los topes"), (r"guillotine", "press_banca", .85, "barra al cuello"),
  (r"tate press", "triceps_frances", 1, ""),
  # tríceps
  (r"kickback|rear drive", "triceps_patada", 1, ""), (r"(rope).*(pushdown)|pushdown \(with rope", "triceps_cuerda", 1, ""), (r"incline pushdown|pushdown \(straight arm", "jalon_brazos", 1, ""), (r"reverse.?grip (pushdown|triceps pushdown)", "triceps_polea", .78, "agarre supino"),
  (r"pushdown|cross body cable tricep|cable standing one arm triceps|concentration extension|alternate triceps extension|one arm lateral triceps", "triceps_polea", 1, ""),
  (r"overhead.*tric|seated.*(tric|bench) ext|standing.*(tric|one arm) ext|french press on|standing french|high pulley overhead|behind neck triceps|pronate-grip|seated triceps|two arm extension 0|one arm french|overhead tricep|on bench\) 0|bent over (one|two) arm", "triceps_nuca", 1, ""),
  (r"lever triceps ext", "triceps_polea", 1, ""), (r"skull|triceps ext|tricep ext|lying ext|french|face press|lying alternate ext|lying single ext|two arm ext|back of the head|supine triceps", "triceps_frances", 1, ""),
  (r"seated dip|overhand triceps dip", "fondos_maquina", 1, ""),
  # curl
  (r"zottman", "curl_zottman", 1, ""), (r"(revers\w*).*(preacher|spider).*curl", "curl_invertido", .9, "en banco"), (r"revers\w*.*curl|curl reverse", "curl_invertido", 1, ""),
  (r"cross body hammer", "curl_martillo", 1, ""), (r"hammer.*(preacher|peacher)|(preacher|peacher).*hammer|hammer grip preacher", "curl_scott", 1.05, "agarre martillo"), (r"preacher|spider|over exercise ball", "curl_scott", 1, ""),
  (r"prone.*curl|incline.*curl|lying.*curl|bayesian|overhead curl|pulldown bicep|high curl|curl on incline|over incline", "curl_estirado", 1, ""), (r"concentration", "curl_concentrado", 1, ""),
  (r"hammer curl", "curl_martillo", 1, ""), (r"drag curl", "curl", .87, "codos hacia atrás"), (r"curl", "curl", 1, ""),
  # espalda
  (r"straight arm pull", "jalon_brazos", 1, ""), (r"rear pull|behind neck|rear pulldown", "jalon_nuca", 1, ""), (r"assisted", None, 1, ""),
  (r"pulldown|pull ?down", "jalon", 1, ""), (r"renegade", "remo_mancuerna", .7, "en plancha"),
  (r"incline.*row|lying row|seal row|chest.supported|bench supported|lying rear 0|incline bench row", "remo_apoyado", 1, ""),
  (r"yates", "remo_barra", 1.08, "tronco más erguido"), (r"meadows", "remo_barra", 1, ""),
  (r"cable.*row|bench mid row|twisting pull|kayak", "remo_polea", 1, ""), (r"(lever|machine|hammer strength|t-bar|t bar).*row", "remo_maquina", 1, ""), (r"(barbell|ez bar|cambered|smith|landmine).*row", "remo_barra", 1, ""), (r"row", "remo_mancuerna", 1, ""),
  # abdomen
  (r"pallof", "pallof", 1, ""), (r"side ben[dt]|side crunch", "inclin_lateral", 1, ""), (r"twist|chopper|rotation|judo|standing lift|180", "giro_peso", 1, ""),
  (r"leg.*raise|hip raise|reverse crunch|leg raise crunch", "piernas_peso", 1, ""), (r"(cable|lever).*crunch", "crunch_polea", 1, ""), (r"crunch|sit-?up|otis", "crunch_peso", 1, ""),
  # lo que quede de empuje
  (r"wide.*(bench|press)", "press_banca", .98, "agarre muy ancho"), (r"chest press|bench press|hammer press|press on exercise|one arm press|twisting bench|inner chest|standing chest", "press_banca", 1, ""),
  (r"alternate overhead|overhead", "press_hombros", 1, ""),
]
KG = [(R(p), m, k, n) for p, m, k, n in KG]

# Solo repeticiones o segundos
REPS = [
  (r"handstand push", "flexion_vertical", 1, None), (r"pike push|inverted shoulder press", "flexion_vertical", None, (.60, 1.15)),
  (r"planche push", "planche_flex", 1, None), (r"scapula", "escapular", 1, None), (r"skin the cat", "circulos_brazos", 1, None),
  (r"front lever reps", "palanca_reps", 1, None), (r"rope climb", "cuerda", 1, None),
  (r"archer pull", "dominada", 1.35, None), (r"foot assisted pull", "dominada", None, (.60, 1)), (r"pull up", "dominada", 1, None),
  (r"push-up on lower arms|triceps press|bodyweight kneeling triceps|suspension.*triceps", "triceps_cuerpo", 1, None),
  (r"scarecrow", "trx_hombro", 1, None), (r"seated side crunch|side bridge v", "core_alterno", 1, None), (r"side bridge hip", "gluteo_suelo", 1, None), (r"^supermans", "lumbar", 1, None),
  (r"standing.*\brow|squatting row|doorframe|towel row|squat row", "remo_pie", 1, None),
  (r"elevated.*\brow|\brow on bench", "remo_invertido", None, (.70, .95)), (r"\brow bent knees", "remo_invertido", None, (.50, .95)), (r"single arm row|one arm.*\brow", "remo_invertido", None, (.55, .60)), (r"\brow", "remo_invertido", 1, None),
  (r"face pull|scarecrow|[tw] fly|[yi] raise|y t raise", "trx_hombro", 1, None), (r"suspension.*curl(?<!hamstring curl)", "trx_brazos", 1, None), (r"chest fly|split fly", "trx_brazos", 1, None),
  (r"suspension single arm chest", "flexion", None, (.50, .55)), (r"suspension.*chest press|clock press|suspended push", "flexion", None, (.60, 1)),
  # flexiones: parte del cuerpo y dureza
  (r"atomic", "core_trx", 1, None), (r"wall", "flexion", None, (.25, 1)), (r"single arm push", "flexion", None, (.64, .56)), (r"archer push", "flexion", None, (.64, .72)),
  (r"kneeling push|on knees|knees\)", "flexion", None, (.49, 1)), (r"exercise ball pike", "flexion_vertical", None, (.60, 1.15)),
  (r"suspension feet elevated", "flexion", None, (.70, 1)), (r"decline push", "flexion", None, (.70, 1)), (r"incline close|incline reverse|incline push|elevated push|wide incline", "flexion", None, (.55, 1)),
  (r"diamond|close.?grip push|narrow push", "flexion", None, (.64, .92)), (r"superman", "flexion", None, (.80, 1)), (r"push-up to side", "flexion", None, (.64, 1)), (r"push.?up", "flexion", 1, None),
  (r"exercise ball dip", "fondos_banco", 1, None),
  # pierna
  (r"assisted pistol|assisted single leg squat", "pistol", None, (.60, .46)), (r"pistol|one leg squat|single.leg step.down", "pistol", 1, None),
  (r"bulgarian|suspended split", "zancada_cuerpo", None, (.85, .60)), (r"assisted (reverse|lateral) lunge", "zancada_cuerpo", None, (.65, .67)), (r"lunge|split squat|step.?up|curtsey|cossack", "zancada_cuerpo", 1, None),
  (r"sissy", "sentadilla_cuerpo", None, (.88, .62)), (r"suspension squat", "sentadilla_cuerpo", None, (.70, 1)), (r"squat", "sentadilla_cuerpo", 1, None),
  (r"one leg.*calf|one leg floor calf", "gemelo_una", 1, None), (r"calf|calves|soleus", "gemelo_dos", 1, None), (r"tibialis", "tibial_reps", 1, None),
  (r"nordic|inverse leg curl", None, 1, None), (r"slider leg curl|slide leg curl|ball leg curl|suspension hamstring|platform slide", "femoral_desliza", 1, None),
  (r"single.leg (hip thrust|bridge)", "puente_una", 1, None), (r"bridge|hip lift|frog pump|bench hip extension|hip press", "puente", 1, None),
  (r"hydrant|abduct|adduct|bent knee hip ext|single leg curl", "gluteo_suelo", 1, None), (r"back ext|hyper|superman|prone leg raise", "lumbar", 1, None),
  # abdomen
  (r"dragon", "dragon", 1, None), (r"toes-to-bar|hanging pike", "pies_barra", 1, None), (r"standing wheel", "rueda_pie", 1, None), (r"wheel|fallout|rollout|body saw", "rueda", 1, None),
  (r"hanging.*(straight|leg raise|leg hip)|captains chair straight|vertical leg", "piernas_colgado", 1, None), (r"knee raise", "rodillas_colgado", 1, None),
  (r"suspen.*(knee tuck|pike|reverse crunch)|pull-in", "core_trx", 1, None),
  (r"air bike|heel touch|dead bug|shoulder tap|russian|elbow.to.knee|cross body|side bridge|45. side|ball twist|prone twist", "core_alterno", 1, None),
  (r"leg.*raise|leg.hip|hip raise|bottoms|jackknife|v-up|leg pull|tuck crunch|butt|reverse crunch|cocoon", "piernas_tumbado", 1, None),
  (r"sit.?up|janda", "situp", 1, None), (r"crunch|curl-up", "crunch", 1, None),
]
REPS = [(R(p), m, k, n) for p, m, k, n in REPS]
REPS_ID = {"f-3193": "nordico", "t-eccentric-nordic-assisted": "nordico_ayuda", "f-0496": "nordico", "f-2400": "nordico", "f-0697": "nordico_ayuda", "f-1766": "nordico_ayuda", "f-0696": "nordico_ayuda",
           "t-slider-adductor-slide": "gluteo_suelo", "f-0689": "piernas_tumbado", "f-0776": None, "f-0137": "triceps_cuerpo", "f-0870": "piernas_tumbado", "t-b-stance-back-extension": "lumbar", 
  # Los excluía el nombre, pero sus repeticiones sí miden algo. Con (movimiento, (parte del cuerpo, factor)) cuando cambia la dureza.
  "f-2355": "rodillas_colgado", "f-2333": "piernas_colgado", "f-0011": "rodillas_colgado", "f-0010": "rodillas_colgado", "f-0012": "piernas_tumbado", "f-0013": "piernas_tumbado",
  "f-1758": "situp", "f-0084": "rueda", "f-0083": "rueda", "f-0857": "rueda", "f-0103": "rueda_pie", "f-0796": "rueda_pie", "f-3235": "nordico_ayuda",
  "f-1274": ("flexion", (.64, .92)), "f-0660": ("flexion", (.64, .92)), "f-1701": ("flexion", (.64, .92)), "f-0663": ("flexion", (.64, .95)), "f-1421": "flexion", "f-0642": "flexion",
  "f-0661": "flexion", "f-3662": "flexion", "f-1689": "flexion", "f-1417": "femoral_desliza", "f-0459": "core_alterno", "f-1352": "lumbar", "f-3645": "puente_una", "f-0709": "piernas_colgado",
  "f-1688": "zancada_cuerpo", "f-1687": "zancada_cuerpo", "f-3119": "sentadilla_cuerpo", "f-3533": "sentadilla_cuerpo", "f-1685": "sentadilla_cuerpo", "f-1686": "sentadilla_cuerpo",
  "f-3132": ("sentadilla_cuerpo", (.70, 1)), "t-suspension-crossing-balance-lunge": ("zancada_cuerpo", (.65, .67)), "t-suspension-power-pull": ("remo_invertido", (.55, .60)),
  "t-suspension-resisted-rotation": "core_trx"}
# Con kilos, pero el nombre no dice bien qué son.
FIJOS = {"f-0014": ("giro_peso", 1, ""), "f-0040": ("elev_frontal", 1, "sigue por encima de la cabeza"), "f-0050": ("press_inclinado", .70, "solo el final del recorrido"),
  "f-0328": ("press_inclinado", .70, "solo el final del recorrido"), "f-0759": ("press_inclinado", .70, "solo el final del recorrido"), "f-0071": ("crunch_peso", 1, "con la barra en el pecho"),
  "f-0232": ("jalon", 1, "de pie"), "f-1656": ("curl", .85, "sentado sobre bosu"), "f-0332": ("elev_lateral", 1, ""), "f-0376": ("elev_lateral", 1, ""), "f-2143": ("elev_lateral", .85, "círculo completo"),
  "f-0543": ("cargada_press", 1, ""), "t-walking-lunge-with-twist": ("zancada", .9, "con giro"), "f-3642": ("zancada", 1, ""), "f-3641": ("elev_frontal", 1, "limita el balanceo de los brazos"),
  "f-3644": ("elev_frontal", 1, "limita el balanceo de los brazos"), "t-backpack-curls": ("curl", 1, "con mochila"), "t-backpack-row": ("remo_mancuerna", 1.3, "con mochila"), "f-0532": ("swing", .8, "pasando la pesa entre las piernas")}

TIEMPO = [
  (r"straddle planche|full planche|maltese|front lever|back lever", "planche"), (r"frog planche|lean planche", "planche_facil"), (r"l-sit|v-sit", "l_sit"), (r"handstand", "pino"),
  (r"copenhagen|side plank hip add", "copenhague"), (r"side plank", "plancha_lateral"), (r"rkc", "plancha_rkc"), (r"with twist|tap shoulder|leg lift|power point|suspension high", "plancha_dificil"), (r"plank", "plancha"),
  (r"hollow", "hueco"), (r"wall sit|march sit", "sentadilla_pared"), (r"^flag", "planche"), (r"isometric hold", "zancada_isometrica"), (r"towel hang", "colgarse_toalla"), (r"dead hang", "colgarse"), (r"support hold", "soporte"),
]
TIEMPO = [(R(p), m) for p, m in TIEMPO]

LASTRE = [
  (r"scapula", "escapular", 1), (r"chin-up on dip cage", "dominada", 1.02), (r"one arm chin", "dominada_una", 1), (r"one arm dip", "fondos_una", 1), (r"kipping", "muscle_up", 1.10), (r"muscle.?up", "muscle_up", 1),
  (r"bench dip|between benches|bench leg|dips floor|reverse dip|dip on floor", "fondos_banco", 1), (r"ring dip", "fondos", .88), (r"korean", "fondos", .80), (r"impossible", "fondos", .70), (r"elbow dips", "fondos", .85),
  (r"straight bar", "fondos", .92), (r"wide.grip chest dip", "fondos", .95), (r"dip", "fondos", 1),
  (r"rear pull", "dominada", .88), (r"gironda|rocky", "dominada", .86), (r"l-pull", "dominada", .90), (r"side-to-side", "dominada", .82), (r"wide grip", "dominada", .95), (r"parallel|narrow|close grip", "dominada", 1.02), (r"", "dominada", 1),
]
LASTRE = [(R(p), m, k) for p, m, k in LASTRE]


def material(x, a):
    i, m, u = x["id"], MAT.get(x["material"]), x["unilateral"]
    if i in AYUDA: return "ayuda"
    if i in LANDMINE: return "land1" if u else "land"
    if i in {"f-3641", "f-3644"}: return "db2"
    if m == "db": return "db2" if i in DOS_Y_UNI else "dbg" if i in UNA_DOS else "db1" if i in UNA_MANO or u else "db2"
    if m == "pol": return "pol2" if i in DOS_POLEAS else "pol1" if u or i in UNA_POLEA else "pol"
    if i in TRINEO: return "trin1" if u else "trin"
    if i in DISCOS or m == "disc": return "disc1" if u else "disc"
    if m == "maq": return "maq1" if u or i in UNA_MAQ else "maq"
    if m == "sm": return "sm1" if u else "sm"
    if i == "t-b-stance-hip-thrust": return "barl"
    if m == "bar": return "bar1" if u and R(r"one arm|b-stance").search(a) else "bar"
    return m


def inestable(a, mov):
    """Correcciones comunes por apoyo: balón, a una pierna, curl sentado."""
    k, n = 1.0, []
    if R(r"ball|bosu").search(a) and "medicine" not in a and "calf" not in a: k *= .92; n.append("sobre balón")
    if R(r"stork|one leg fly|single leg balance|leg raised").search(a): k *= .93; n.append("a una pierna")
    if R(r"arm blaster").search(a): k *= .95; n.append("con los codos fijos")
    if R(r"kettlebell").search(a) and mov.startswith("press"): k *= .93; n.append("kettlebell")
    if R(r"seated").search(a) and mov == "curl": k *= .97; n.append("sentado")
    if R(r"wide").search(a) and mov in ("jalon", "remo_polea"): k *= .97; n.append("agarre ancho")
    if R(r"underhand|reverse.grip").search(a) and mov in ("jalon", "remo_barra", "remo_polea"): k *= 1.02; n.append("agarre supino")
    if R(r"rope").search(a) and mov in ("jalon", "remo_polea"): k *= .92; n.append("con cuerda")
    if R(r"standing").search(a) and mov == "press_hombros" and "dumbbell" in a: k *= .95; n.append("de pie")
    if R(r"leaning").search(a) and mov == "elev_lateral": k *= .92; n.append("inclinado")
    if R(r"wide|sumo").search(a) and mov == "prensa": k *= .97; n.append("pies anchos")
    if R(r"closer").search(a) and mov == "sentadilla_hack": k *= .93; n.append("pies juntos")
    return round(k, 4), n
