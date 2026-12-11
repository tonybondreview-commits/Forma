# Genera il ricettario di Forma (RI = ingredienti per 100 g, RX = ricette).
# Valori nutrizionali arrotondati da tabelle CREA (Italia) e USDA FoodData Central.
import json, sys
CP,LG,UL,CE,VE,FR,DI="Carne e pesce","Legumi e tofu","Uova e latticini","Cereali e pane","Verdura","Frutta","Dispensa"
# chiave: (nome, kcal, prot, carb, grassi, fibre, categoria spesa, tipo, extra)
# tipo: c=carne, s=salume, p=pesce, l=legumi, v=vegetale proteico, u=uova, d=latticini, g=cereali, o=verdura, f=frutta, x=dispensa
I={
"pollo":("Petto di pollo",110,23,0,1.2,0,CP,"c",""),
"tacchino":("Fesa di tacchino",107,24,0,1,0,CP,"c",""),
"cosce":("Sovracosce di pollo senza pelle",120,19,0,5,0,CP,"c",""),
"manzo":("Manzo magro",130,21,0,5,0,CP,"c",""),
"macinato":("Macinato magro di manzo",137,21,0,5.5,0,CP,"c",""),
"vitello":("Fesa di vitello",92,20.7,0,1,0,CP,"c",""),
"lonza":("Lonza di maiale",146,21,0,5,0,CP,"c",""),
"bresaola":("Bresaola",151,32,0,2.6,0,CP,"s",""),
"crudo":("Prosciutto crudo sgrassato",170,27,0,7,0,CP,"s",""),
"cotto":("Prosciutto cotto di alta qualità",132,19.8,0.9,5.5,0,CP,"s",""),
"merluzzo":("Merluzzo",82,17,0,0.7,0,CP,"p",""),
"salmone":("Salmone",185,20,0,12,0,CP,"p",""),
"salmoneaff":("Salmone affumicato",147,25,0,5,0,CP,"p",""),
"orata":("Orata o branzino",120,20,0,5,0,CP,"p",""),
"tonno":("Tonno al naturale",103,24,0,1,0,DI,"p",""),
"tonnofr":("Tonno fresco",110,24,0,1.5,0,CP,"p",""),
"sgombro":("Sgombro",170,19,0,10,0,CP,"p",""),
"sardine":("Sardine fresche",129,20.8,1.5,4.5,0,CP,"p",""),
"gamberi":("Gamberi",85,18,0,1,0,CP,"p",""),
"calamari":("Calamari",68,12.6,0.6,1.7,0,CP,"p",""),
"polpo":("Polpo",57,10.6,1.4,1,0,CP,"p",""),
"cozze":("Cozze sgusciate",84,11.7,3.4,2.7,0,CP,"p",""),
"uova":("Uova",128,12.5,0.5,9,0,UL,"u","pz"),
"albumi":("Albumi",43,10.7,0.7,0,0,UL,"u","ml"),
"ceci":("Ceci cotti",120,7,15,2.5,5,LG,"l",""),
"lenticchie":("Lenticchie cotte",116,9,20,0.4,8,LG,"l",""),
"cannellini":("Fagioli cannellini cotti",100,7,14,0.5,6,LG,"l",""),
"borlotti":("Fagioli borlotti cotti",104,7.3,15,0.6,6,LG,"l",""),
"piselli":("Piselli",70,5,11,0.4,5,LG,"l",""),
"edamame":("Edamame",121,12,9,5.2,5,LG,"l",""),
"tofu":("Tofu",120,13,2,7,1,LG,"v",""),
"hummus":("Hummus di ceci",166,8,14,9.6,6,LG,"l",""),
"farinaceci":("Farina di ceci",387,22,58,6.7,11,LG,"l",""),
"greco":("Yogurt greco 0%",57,10,4,0,0,UL,"d","vas"),
"yogurt":("Yogurt bianco magro",43,3.5,5,0.9,0,UL,"d","vas"),
"skyr":("Skyr",63,11,4,0.2,0,UL,"d","vas"),
"latte":("Latte parzialmente scremato",46,3.3,5,1.6,0,UL,"d","ml"),
"soia":("Bevanda di soia senza zucchero",33,3.3,0.7,1.8,0.5,UL,"x","ml"),
"ricotta":("Ricotta",146,8.8,3.5,10.9,0,UL,"d",""),
"fiocchi":("Fiocchi di latte",98,11,3,4.3,0,UL,"d",""),
"mozzarella":("Mozzarella light",160,20,1,9,0,UL,"d",""),
"feta":("Feta",264,14,4,21,0,UL,"d",""),
"grana":("Grana padano",392,33,0,28,0,UL,"d",""),
"pasta":("Pasta integrale",340,13,64,2.5,7,CE,"g","glu"),
"pastabianca":("Pasta di semola",353,13,72,1.5,3,CE,"g","glu"),
"pastaleg":("Pasta di legumi",340,22,48,2,8,CE,"g",""),
"riso":("Riso basmati",350,7,78,0.6,1.3,CE,"g",""),
"risoint":("Riso integrale",360,7.5,76,2.7,3.5,CE,"g",""),
"venere":("Riso venere",360,7.5,75,3,4,CE,"g",""),
"farro":("Farro",335,14,67,2.5,7,CE,"g","glu"),
"orzo":("Orzo perlato",320,10,70,1.4,9,CE,"g","glu"),
"quinoa":("Quinoa",368,14,64,6,7,CE,"g",""),
"couscous":("Cous cous integrale",340,12,68,2,6,CE,"g","glu"),
"bulgur":("Bulgur",342,12,69,1.3,12,CE,"g","glu"),
"avena":("Fiocchi d'avena",372,13,59,7,10,CE,"g","glu"),
"pane":("Pane integrale",240,9,43,3,7,CE,"g","glu"),
"gallette":("Gallette di riso",387,8,81,3,4,CE,"g",""),
"fette":("Fette biscottate integrali",385,12,68,6,9,CE,"g","glu"),
"piadina":("Piadina integrale",300,9,50,7,6,CE,"g","glu"),
"polenta":("Farina di mais per polenta",362,8.7,79,2.7,3,CE,"g",""),
"patate":("Patate",77,2,17,0.1,2.2,VE,"g",""),
"patatedolci":("Patate dolci",86,1.6,20,0.1,3,VE,"g",""),
"zucchine":("Zucchine",17,1.2,3,0.3,1,VE,"o",""),
"pomodori":("Pomodorini",18,0.9,3.5,0.2,1.2,VE,"o",""),
"passata":("Passata di pomodoro",26,1.3,4.5,0.2,1.5,DI,"o",""),
"spinaci":("Spinaci",23,2.9,3.6,0.4,2.2,VE,"o",""),
"broccoli":("Broccoli",34,2.8,7,0.4,2.6,VE,"o",""),
"cavolfiore":("Cavolfiore",25,1.9,5,0.3,2,VE,"o",""),
"fagiolini":("Fagiolini",31,1.8,7,0.2,2.7,VE,"o",""),
"peperoni":("Peperoni",26,1,6,0.3,2,VE,"o",""),
"melanzane":("Melanzane",25,1,6,0.2,3,VE,"o",""),
"carote":("Carote",41,0.9,10,0.2,2.8,VE,"o",""),
"funghi":("Funghi champignon",22,3.1,3.3,0.3,1,VE,"o",""),
"cipolla":("Cipolla",40,1.1,9,0.1,1.7,VE,"o",""),
"zucca":("Zucca",26,1,6.5,0.1,0.5,VE,"o",""),
"insalata":("Insalata mista o rucola",25,2.6,3.7,0.7,1.6,VE,"o",""),
"finocchi":("Finocchi",31,1.2,7,0.2,3,VE,"o",""),
"cavolonero":("Cavolo nero",35,2.9,4.4,1.5,4.1,VE,"o",""),
"carciofi":("Carciofi",47,3.3,10.5,0.2,5.4,VE,"o",""),
"bietole":("Bietole",19,1.8,3.7,0.2,1.6,VE,"o",""),
"cetriolo":("Cetriolo",15,0.7,3.6,0.1,0.5,VE,"o",""),
"sedano":("Sedano",16,0.7,3,0.2,1.6,VE,"o",""),
"asparagi":("Asparagi",20,2.2,3.9,0.1,2.1,VE,"o",""),
"cavolo":("Cavolo cappuccio",25,1.3,5.8,0.1,2.5,VE,"o",""),
"minestrone":("Minestrone di verdure surgelato",30,1.5,5,0.3,2.5,VE,"o",""),
"mais":("Mais dolce in scatola",81,2.5,14,1.2,2,DI,"o",""),
"avocado":("Avocado",160,2,8.5,15,6.7,FR,"f",""),
"mela":("Mela",52,0.3,14,0.2,2.4,FR,"f",""),
"banana":("Banana",89,1.1,23,0.3,2.6,FR,"f",""),
"pera":("Pera",58,0.4,15,0.1,3.1,FR,"f",""),
"arancia":("Arancia",47,0.9,12,0.1,2.4,FR,"f",""),
"kiwi":("Kiwi",61,1.1,15,0.5,3,FR,"f",""),
"bosco":("Frutti di bosco",43,0.8,10,0.3,4,FR,"f",""),
"fragole":("Fragole",32,0.7,7.7,0.3,2,FR,"f",""),
"ananas":("Ananas",50,0.5,13,0.1,1.4,FR,"f",""),
"olio":("Olio extravergine d'oliva",899,0,0,100,0,DI,"x",""),
"noci":("Noci",654,15,14,65,7,DI,"x","nut"),
"mandorle":("Mandorle",579,21,22,50,12.5,DI,"x","nut"),
"burroarachidi":("Burro di arachidi 100%",588,25,20,50,6,DI,"x","nut"),
"chia":("Semi di chia",486,17,42,31,34,DI,"x",""),
"cacao":("Cacao amaro",228,20,58,14,37,DI,"x",""),
"miele":("Miele",304,0.3,82,0,0,DI,"x",""),
"fondente":("Cioccolato fondente 85%",598,7.8,46,43,11,DI,"x",""),
"soiasalsa":("Salsa di soia",53,8,5,0,0,DI,"x","glu"),
}
R=[]
def r(n,m,mn,ing,steps,note=""):
    R.append({"n":n,"m":m,"mn":mn,"i":ing,"s":steps,**({"no":note} if note else {})})
C,P,S="c","p","s"  # colazione, pranzo/cena, spuntino
# ---------------- COLAZIONI (20) ----------------
r("Porridge alla banana e cannella",C,8,[["avena",50],["latte",200],["banana",100],["noci",10]],["Metti l'avena e il latte in un pentolino e cuoci a fuoco basso 4–5 minuti, mescolando, finché si addensa.","Schiaccia metà banana e uniscila al porridge con un pizzico di cannella.","Versa in una ciotola e completa con l'altra metà a rondelle e le noci spezzettate."])
r("Overnight oats ai frutti di bosco",C,5,[["avena",45],["greco",150],["latte",80],["bosco",100],["chia",8]],["La sera prima mescola avena, yogurt, latte e semi di chia in un barattolo.","Chiudi e lascia in frigo tutta la notte.","Al mattino aggiungi i frutti di bosco: si mangia freddo."])
r("Yogurt greco con granola fatta in casa",C,5,[["greco",170],["avena",30],["mandorle",10],["miele",8],["mela",150]],["Tosta l'avena e le mandorle tritate in padella antiaderente 3–4 minuti con il miele.","Lascia raffreddare un minuto: diventa croccante.","Versa sullo yogurt e aggiungi la mela a cubetti."])
r("Pancake proteici alla banana",C,15,[["avena",40],["uova",60],["albumi",100],["banana",100],["bosco",80]],["Frulla avena, uovo, albumi e mezza banana fino a ottenere una pastella liscia.","Scalda una padella antiaderente appena unta e versa un mestolino alla volta.","Cuoci 1–2 minuti per lato, finché si formano le bollicine.","Servi con il resto della banana e i frutti di bosco."])
r("Toast con avocado e uovo in camicia",C,10,[["pane",70],["avocado",50],["uova",60],["pomodori",80]],["Tosta il pane.","Porta a leggero bollore l'acqua con un goccio di aceto, crea un vortice e cala l'uovo: 3 minuti.","Schiaccia l'avocado con sale, pepe e limone e spalmalo sul pane.","Metti sopra l'uovo e accompagna con i pomodorini."])
r("Uova strapazzate con spinaci e pane",C,10,[["uova",120],["spinaci",100],["pane",60],["arancia",150]],["Fai appassire gli spinaci in padella 2 minuti.","Aggiungi le uova sbattute con sale e pepe e mescola piano a fuoco basso finché si rapprendono.","Servi con il pane tostato e l'arancia."])
r("Fette biscottate con ricotta e fragole",C,5,[["fette",30],["ricotta",80],["fragole",150],["miele",5]],["Spalma la ricotta sulle fette biscottate.","Aggiungi le fragole a fettine e un filo di miele."])
r("Skyr con kiwi e semi di chia",C,5,[["skyr",170],["kiwi",150],["chia",10],["avena",25]],["Versa lo skyr in una ciotola.","Aggiungi il kiwi a cubetti, l'avena e i semi di chia, poi mescola."])
r("Bowl di fiocchi di latte salata",C,5,[["fiocchi",200],["pomodori",100],["cetriolo",80],["gallette",20],["olio",5]],["Metti i fiocchi di latte in una ciotola.","Aggiungi pomodorini e cetriolo a cubetti, origano, sale e l'olio.","Accompagna con le gallette sbriciolate sopra o a parte."])
r("Pane, prosciutto cotto e spremuta",C,5,[["pane",70],["cotto",50],["arancia",200]],["Tosta il pane e farcisci con il prosciutto cotto.","Spremi le arance e bevi la spremuta subito."])
r("Porridge al cacao e lamponi",C,8,[["avena",45],["soia",220],["cacao",8],["bosco",100],["burroarachidi",10]],["Cuoci avena e bevanda di soia 4–5 minuti a fuoco basso.","A fuoco spento unisci il cacao e mescola bene.","Completa con i frutti di bosco e il burro di arachidi."])
r("Frittatina di albumi e zucchine con pane",C,12,[["albumi",200],["uova",60],["zucchine",120],["pane",50]],["Grattugia le zucchine e falle saltare 3 minuti in padella antiaderente.","Versa sopra albumi e uovo sbattuti con sale e pepe, copri e cuoci 4–5 minuti.","Piega a metà e servi con il pane tostato."])
r("Yogurt, mela cotta e noci",C,10,[["yogurt",250],["mela",200],["noci",15],["avena",20]],["Taglia la mela a cubetti e cuocila 5 minuti in padella con 2 cucchiai d'acqua e cannella.","Versala tiepida sullo yogurt.","Completa con avena e noci."])
r("Smoothie proteico banana e cacao",C,5,[["latte",250],["greco",150],["banana",100],["cacao",8],["avena",20]],["Metti tutto nel frullatore con qualche cubetto di ghiaccio.","Frulla 30–40 secondi e bevi subito."])
r("Pane, ricotta e pera",C,5,[["pane",60],["ricotta",100],["pera",150],["noci",5]],["Spalma la ricotta sul pane tostato.","Aggiungi la pera a fettine sottili, le noci tritate e una spolverata di cannella."])
r("Salmone affumicato e pane di segale",C,5,[["pane",70],["salmoneaff",60],["fiocchi",60],["cetriolo",80]],["Spalma i fiocchi di latte sul pane.","Adagia il salmone e il cetriolo a fettine, poi pepe e limone."])
r("Muffin salati uova e verdure",C,25,[["uova",120],["albumi",100],["peperoni",80],["spinaci",60],["grana",10],["pane",40]],["Accendi il forno a 180 °C.","Sbatti uova e albumi con il grana, aggiungi peperoni a dadini e spinaci tritati.","Versa negli stampini da muffin (silicone) e cuoci 18–20 minuti.","Si conservano 3 giorni in frigo: ottimi da portare via. Pane a parte."])
r("Crema di yogurt, burro di arachidi e banana",C,5,[["greco",170],["burroarachidi",15],["banana",100],["fette",15]],["Mescola lo yogurt con il burro di arachidi fino a ottenere una crema.","Aggiungi la banana a rondelle e la fetta biscottata sbriciolata."])
r("Avena salata con uovo e spinaci",C,10,[["avena",40],["spinaci",100],["uova",60],["grana",10]],["Cuoci l'avena in 200 ml d'acqua con un pizzico di sale per 4 minuti.","Unisci gli spinaci e lasciali appassire.","Completa con un uovo all'occhio di bue e il grana."])
r("Chia pudding al cocco e ananas",C,5,[["chia",25],["soia",200],["ananas",150],["greco",100]],["La sera prima mescola i semi di chia con la bevanda di soia e lascia in frigo.","Al mattino aggiungi lo yogurt e l'ananas a pezzetti."])
# ---------------- PRANZI E CENE (60) ----------------
r("Pasta integrale al pomodoro e tonno",P,15,[["pasta",80],["tonno",80],["passata",150],["olio",10],["insalata",100]],["Cuoci la pasta in acqua salata.","Scalda la passata 8 minuti con aglio e origano, poi unisci il tonno sgocciolato.","Scola la pasta, saltala nel sugo e condisci con l'olio a crudo. Insalata a parte."])
r("Pasta con broccoli e acciughe",P,20,[["pasta",80],["broccoli",250],["grana",15],["olio",10],["cannellini",80]],["Cuoci le cimette di broccoli nell'acqua salata per 5 minuti, poi butta la pasta nella stessa acqua.","In padella scalda l'olio con aglio, peperoncino e 2 filetti d'acciuga finché si sciolgono.","Scola pasta e broccoli e saltali in padella con i fagioli. Grana sopra."])
r("Pasta e ceci alla romana",P,25,[["pastabianca",70],["ceci",150],["passata",80],["olio",10],["insalata",100]],["Soffriggi aglio e rosmarino in poco olio, aggiungi ceci e passata con 2 bicchieri d'acqua.","Frulla metà dei ceci e rimettili in pentola.","Cuoci la pasta corta direttamente nella crema, aggiungendo acqua se serve.","Olio rimasto a crudo e pepe."])
r("Spaghetti alle vongole e zucchine",P,20,[["pasta",80],["cozze",120],["zucchine",200],["olio",10]],["Cuoci gli spaghetti.","Apri le cozze (o le vongole) in padella con aglio e prezzemolo, coperte, 4 minuti.","Aggiungi le zucchine a julienne e cuoci 2 minuti.","Scola la pasta al dente e finisci la cottura in padella 1 minuto. Olio a crudo."])
r("Pasta di lenticchie con pesto di zucchine",P,15,[["pastaleg",80],["zucchine",250],["grana",15],["mandorle",10],["olio",10]],["Cuoci la pasta di legumi (di solito 7–8 minuti).","Frulla metà zucchine crude con basilico, mandorle, grana, olio e un po' d'acqua di cottura.","Salta il resto delle zucchine a rondelle 3 minuti in padella.","Condisci la pasta con pesto e zucchine."])
r("Pasta al ragù di lenticchie",P,30,[["pasta",80],["lenticchie",150],["passata",150],["carote",60],["sedano",40],["olio",10]],["Trita carota, sedano e cipolla e falli appassire 5 minuti in poco olio e acqua.","Aggiungi lenticchie e passata e cuoci 15 minuti.","Condisci la pasta con il ragù e l'olio rimasto a crudo."])
r("Pasta alla Norma leggera",P,25,[["pasta",80],["melanzane",250],["passata",150],["ricotta",40],["olio",10]],["Taglia le melanzane a cubetti e cuocile in forno a 200 °C per 20 minuti (o in friggitrice ad aria).","Scalda la passata con basilico, unisci le melanzane.","Condisci la pasta e completa con la ricotta (salata o normale) sbriciolata."])
r("Pasta integrale con salmone e spinaci",P,15,[["pasta",80],["salmone",100],["spinaci",150],["olio",5]],["Cuoci la pasta.","In padella rosola il salmone a cubetti 3 minuti, aggiungi gli spinaci e falli appassire.","Unisci la pasta con un po' d'acqua di cottura, limone grattugiato e pepe."])
r("Pasta con cavolfiore e pangrattato",P,25,[["pasta",80],["cavolfiore",300],["grana",15],["olio",10],["ceci",80]],["Lessa il cavolfiore in cimette 6 minuti, poi butta la pasta nella stessa acqua.","Rosola aglio e peperoncino nell'olio, aggiungi i ceci.","Salta pasta e cavolfiore in padella schiacciando un po' le cimette. Grana sopra."])
r("Gnocchetti al pomodoro e mozzarella",P,15,[["pastabianca",80],["passata",200],["mozzarella",100],["olio",5],["insalata",100]],["Cuoci la pasta.","Scalda la passata con basilico 8 minuti.","Condisci e aggiungi la mozzarella a cubetti a fuoco spento: si scioglie un po'. Insalata a parte."])
r("Risotto alla zucca",P,30,[["riso",80],["zucca",250],["grana",15],["olio",10],["cipolla",40]],["Fai appassire la cipolla in un cucchiaio d'acqua, aggiungi la zucca a cubetti e cuoci 5 minuti.","Tosta il riso 1 minuto, poi cuoci aggiungendo brodo caldo poco alla volta, 16–18 minuti.","A fuoco spento manteca con grana e olio."])
r("Risotto ai funghi",P,30,[["riso",80],["funghi",250],["grana",15],["olio",10],["cipolla",40]],["Salta i funghi in padella con aglio e prezzemolo 5 minuti.","Tosta il riso con la cipolla, poi cuoci con brodo caldo per 16–18 minuti.","Unisci i funghi a metà cottura e manteca con grana e olio."])
r("Riso venere con gamberi e zucchine",P,40,[["venere",80],["gamberi",150],["zucchine",200],["olio",10]],["Cuoci il riso venere in acqua salata (30–40 minuti, vedi confezione).","Salta le zucchine a cubetti 4 minuti, aggiungi i gamberi e cuoci 2–3 minuti.","Unisci il riso, limone grattugiato e l'olio a crudo."])
r("Riso al curry con pollo e piselli",P,25,[["riso",80],["pollo",130],["piselli",100],["cipolla",50],["olio",10]],["Cuoci il riso.","Rosola il pollo a cubetti con la cipolla, aggiungi piselli, un cucchiaino di curry e mezzo bicchiere d'acqua: 10 minuti.","Servi il pollo sul riso e condisci con l'olio a crudo."])
r("Poke bowl di salmone",P,20,[["riso",70],["salmone",100],["edamame",60],["carote",80],["cetriolo",80],["avocado",40],["soiasalsa",10]],["Cuoci il riso e lascialo intiepidire.","Taglia il salmone (abbattuto) a cubetti o cuocilo in padella 4 minuti.","Componi la ciotola con riso, salmone, edamame, carote e cetriolo a julienne, avocado.","Condisci con salsa di soia e sesamo."])
r("Poke bowl vegetariana con tofu",P,20,[["riso",70],["tofu",150],["edamame",60],["mais",50],["cavolo",80],["avocado",40],["soiasalsa",10]],["Cuoci il riso.","Taglia il tofu a cubi e rosolalo in padella 6–8 minuti fino a dorarlo.","Componi la ciotola con riso, tofu, edamame, mais, cavolo a listarelle e avocado. Salsa di soia."])
r("Insalata di riso integrale",P,35,[["risoint",80],["tonno",80],["uova",60],["pomodori",100],["mais",50],["olio",10]],["Cuoci il riso integrale, scolalo e raffreddalo sotto l'acqua.","Aggiungi tonno, uovo sodo a pezzi, pomodorini e mais.","Condisci con olio, sale e basilico. Perfetta da portare al lavoro."])
r("Farro con pollo, rucola e pomodorini",P,30,[["farro",80],["pollo",120],["pomodori",150],["insalata",60],["olio",10]],["Cuoci il farro (20–25 minuti), scolalo e raffreddalo.","Cuoci il pollo alla piastra e taglialo a striscioline.","Unisci tutto con olio, limone e sale."])
r("Orzo con verdure e feta",P,35,[["orzo",80],["peperoni",120],["zucchine",120],["feta",40],["olio",10]],["Cuoci l'orzo (30 minuti circa).","Arrostisci peperoni e zucchine a cubetti in forno o padella 10 minuti.","Unisci orzo e verdure, sbriciola la feta e condisci con olio e origano."])
r("Quinoa con ceci e verdure arrosto",P,30,[["quinoa",70],["ceci",120],["melanzane",150],["peperoni",100],["olio",10]],["Sciacqua la quinoa e cuocila in acqua doppia del suo volume per 15 minuti.","Arrostisci le verdure a cubetti in forno a 200 °C per 20 minuti.","Unisci quinoa, ceci e verdure con olio, limone e menta."])
r("Cous cous con pollo e verdure",P,20,[["couscous",70],["pollo",130],["zucchine",150],["carote",80],["olio",10]],["Versa sul cous cous la stessa quantità di acqua bollente salata, copri 5 minuti e sgrana.","Salta zucchine e carote a cubetti 6 minuti, aggiungi il pollo a cubetti e cuoci altri 6 minuti con curcuma.","Unisci tutto e condisci con l'olio."])
r("Tabulè di bulgur e ceci",P,15,[["bulgur",70],["ceci",120],["pomodori",150],["cetriolo",100],["olio",10]],["Copri il bulgur con acqua bollente e lascialo gonfiare 10–12 minuti.","Aggiungi ceci, pomodorini e cetriolo a cubetti, tanto prezzemolo e menta.","Condisci con olio, limone e sale."])
r("Petto di pollo al limone con patate",P,35,[["pollo",150],["patate",250],["fagiolini",150],["olio",10]],["Cuoci le patate a spicchi in forno a 200 °C per 30 minuti.","Infarina leggermente il pollo e cuocilo in padella 4 minuti per lato; sfuma con succo di limone.","Fagiolini lessati 8 minuti. Olio a crudo su tutto."])
r("Pollo al forno con peperoni",P,35,[["cosce",180],["peperoni",250],["pane",60],["olio",5]],["Disponi sovracosce e peperoni a falde in teglia con rosmarino, sale e pepe.","Cuoci a 200 °C per 30–35 minuti.","Olio a crudo e pane a parte."])
r("Bocconcini di pollo con funghi",P,20,[["pollo",150],["funghi",250],["riso",60],["olio",10]],["Cuoci il riso.","Rosola il pollo a bocconcini 5 minuti, aggiungi i funghi con aglio e prezzemolo e cuoci 8 minuti.","Servi con il riso e l'olio a crudo."])
r("Wrap di pollo e verdure",P,15,[["piadina",70],["pollo",120],["insalata",50],["pomodori",80],["greco",50]],["Cuoci il pollo alla piastra e taglialo a strisce.","Mescola lo yogurt con sale, pepe e limone: sarà la salsa.","Scalda la piadina, spalma la salsa e arrotola con pollo e verdure."])
r("Hamburger di tacchino con patate dolci",P,30,[["tacchino",150],["patatedolci",250],["insalata",100],["olio",10]],["Cuoci le patate dolci a spicchi in forno a 200 °C per 25 minuti.","Trita il tacchino, forma un hamburger con sale e rosmarino e cuocilo in padella 5 minuti per lato.","Servi con l'insalata e l'olio a crudo."])
r("Tacchino in umido con piselli",P,25,[["tacchino",150],["piselli",150],["passata",100],["pane",50],["olio",5]],["Rosola il tacchino a bocconcini con un po' di cipolla.","Aggiungi piselli e passata e cuoci coperto 15 minuti.","Pane a parte per la scarpetta."])
r("Polpette al sugo",P,35,[["macinato",130],["uova",30],["pane",50],["passata",200],["grana",10],["insalata",100]],["Mescola il macinato con mezzo uovo, il grana e 20 g di pane ammollato e strizzato.","Forma 6–8 polpette e cuocile nella passata, coperte, 20 minuti.","Il resto del pane a parte, insalata come contorno."])
r("Tagliata di manzo con rucola",P,15,[["manzo",150],["insalata",80],["pomodori",100],["grana",10],["patate",200],["olio",10]],["Lessa o cuoci al vapore le patate.","Cuoci la fetta di manzo su piastra rovente 2–3 minuti per lato e lasciala riposare 3 minuti.","Tagliala a fette su rucola e pomodorini, scaglie di grana e olio a crudo."])
r("Spezzatino di manzo con carote",P,60,[["manzo",150],["carote",150],["patate",200],["passata",80],["olio",10]],["Rosola il manzo a cubi con la cipolla.","Aggiungi passata, carote, patate e acqua a coprire; cuoci a fuoco basso 50 minuti.","Puoi farlo in pentola a pressione in 25 minuti."])
r("Scaloppine di vitello al limone",P,15,[["vitello",150],["spinaci",200],["pane",60],["olio",10]],["Infarina leggermente le fettine e cuocile 2 minuti per lato in padella con l'olio.","Sfuma con il succo di un limone e un po' d'acqua.","Spinaci saltati con aglio e pane a parte."])
r("Lonza alle mele",P,25,[["lonza",140],["mela",150],["patate",200],["olio",5]],["Rosola la lonza 3 minuti per lato.","Aggiungi la mela a spicchi e mezzo bicchiere d'acqua, copri e cuoci 10 minuti.","Patate al vapore come contorno."])
r("Merluzzo al pomodoro e olive",P,20,[["merluzzo",200],["pomodori",200],["pane",60],["olio",10]],["Scalda i pomodorini tagliati con aglio, capperi e qualche oliva per 5 minuti.","Adagia il merluzzo, copri e cuoci 8–10 minuti.","Pane per il sughetto."])
r("Merluzzo in crosta di pistacchi e patate",P,30,[["merluzzo",200],["mandorle",15],["patate",250],["zucchine",150],["olio",5]],["Accendi il forno a 200 °C e cuoci le patate a spicchi 15 minuti.","Copri il merluzzo con mandorle (o pistacchi) tritate e limone grattugiato.","Aggiungi in teglia merluzzo e zucchine e cuoci altri 12–15 minuti."])
r("Salmone al forno con broccoli e quinoa",P,25,[["salmone",130],["broccoli",200],["quinoa",50],["olio",5]],["Cuoci la quinoa 15 minuti.","Cuoci il salmone in forno a 200 °C per 12–15 minuti con limone e aneto.","Broccoli al vapore 8 minuti. Olio a crudo."])
r("Orata al cartoccio con patate",P,35,[["orata",220],["patate",200],["pomodori",100],["olio",10]],["Lessa le patate a rondelle 8 minuti.","Metti su carta forno patate, pesce, pomodorini, prezzemolo e limone; chiudi il cartoccio.","Inforna a 200 °C per 20–25 minuti."])
r("Tonno scottato al sesamo con fagiolini",P,15,[["tonnofr",150],["fagiolini",200],["riso",60],["soiasalsa",10],["olio",5]],["Cuoci il riso e lessa i fagiolini 8 minuti.","Passa il trancio di tonno nel sesamo e scottalo 1 minuto per lato in padella rovente.","Taglialo a fette e servi con riso, fagiolini e salsa di soia."])
r("Sgombro al forno con patate e finocchi",P,35,[["sgombro",150],["patate",200],["finocchi",200],["olio",5]],["Cuoci patate e finocchi a spicchi in forno a 200 °C per 20 minuti.","Aggiungi i filetti di sgombro con limone e timo e cuoci altri 10 minuti."],"Lo sgombro è ricco di omega-3, come il salmone, ma costa meno.")
r("Sardine a beccafico leggere",P,30,[["sardine",180],["pane",40],["grana",10],["insalata",150],["olio",10]],["Apri le sardine a libro e togli la lisca (o comprale già pulite).","Mescola pane grattugiato, grana, prezzemolo e limone e farcisci le sardine.","Cuoci in forno a 200 °C per 15 minuti. Insalata come contorno."])
r("Gamberi in padella con cous cous",P,15,[["gamberi",180],["couscous",70],["zucchine",150],["olio",10]],["Prepara il cous cous con acqua bollente, coperto 5 minuti.","Salta zucchine a cubetti 4 minuti, aggiungi i gamberi con aglio e cuoci 3 minuti.","Unisci il cous cous, limone e menta."])
r("Insalata di polpo e patate",P,20,[["polpo",250],["patate",250],["sedano",50],["olio",10]],["Usa polpo già cotto oppure lessalo 40 minuti in acqua.","Lessa le patate a cubetti 10 minuti.","Unisci polpo a pezzi, patate, sedano, prezzemolo, limone e olio."])
r("Calamari in umido con piselli",P,30,[["calamari",250],["piselli",150],["passata",100],["pane",60],["olio",5]],["Rosola i calamari ad anelli con aglio 3 minuti.","Aggiungi piselli e passata e cuoci coperto 20 minuti.","Pane a parte."])
r("Cozze alla marinara con pane",P,20,[["cozze",250],["pomodori",150],["pane",80],["olio",10]],["Apri le cozze in una pentola coperta con aglio, 5 minuti.","Aggiungi pomodorini e prezzemolo e cuoci 3 minuti.","Servi con il pane tostato."])
r("Frittata di verdure al forno",P,30,[["uova",120],["albumi",100],["zucchine",150],["peperoni",100],["grana",10],["pane",60]],["Accendi il forno a 180 °C.","Salta le verdure a cubetti 5 minuti.","Sbatti uova, albumi e grana, unisci le verdure e versa in teglia con carta forno: 20 minuti.","Pane a parte."])
r("Uova al pomodoro (shakshuka)",P,20,[["uova",120],["passata",250],["peperoni",150],["pane",70],["olio",5]],["Cuoci peperoni e cipolla 5 minuti, aggiungi la passata con paprika e cumino: 8 minuti.","Fai due incavi e rompi dentro le uova.","Copri e cuoci 5–6 minuti. Servi con il pane."])
r("Torta salata di ricotta e spinaci senza pasta",P,40,[["ricotta",150],["uova",60],["spinaci",250],["grana",15],["pane",50]],["Fai appassire gli spinaci e strizzali bene.","Mescola con ricotta, uovo, grana, sale e noce moscata.","Versa in una teglia piccola e cuoci a 180 °C per 30 minuti. Pane a parte."])
r("Burger di ceci con insalata",P,30,[["ceci",200],["pane",40],["carote",60],["insalata",100],["greco",50],["olio",5]],["Frulla i ceci con carota grattugiata, prezzemolo, cumino e 20 g di pane grattugiato.","Forma due burger e cuocili in padella 4 minuti per lato.","Servi con insalata, salsa allo yogurt e il pane rimasto."])
r("Polpette di lenticchie al forno",P,35,[["lenticchie",200],["avena",30],["uova",30],["passata",150],["insalata",100]],["Schiaccia le lenticchie con avena, mezzo uovo, aglio e prezzemolo.","Forma 8 polpettine e cuocile a 200 °C per 20 minuti.","Scalda la passata e servi le polpette nel sugo."])
r("Chili di fagioli e manzo",P,35,[["macinato",100],["borlotti",150],["passata",200],["peperoni",100],["riso",50]],["Rosola macinato e cipolla 5 minuti.","Aggiungi fagioli, passata, peperoni, paprika e cumino: 20 minuti a fuoco basso.","Servi con il riso."])
r("Zuppa di farro e fagioli",P,30,[["farro",60],["borlotti",150],["carote",80],["sedano",50],["passata",80],["olio",10]],["Fai appassire carota, sedano e cipolla tritati.","Aggiungi farro, fagioli, passata e un litro d'acqua: 25 minuti.","Olio a crudo e pepe."])
r("Vellutata di zucca con ceci croccanti",P,30,[["zucca",400],["patate",150],["ceci",120],["olio",10],["pane",40]],["Cuoci zucca e patata a cubi in acqua o brodo 20 minuti, poi frulla.","Tosta i ceci in padella con paprika finché sono croccanti.","Servi la vellutata con i ceci, l'olio a crudo e il pane."])
r("Minestrone con orzo e grana",P,25,[["minestrone",400],["orzo",60],["cannellini",80],["grana",15],["olio",5]],["Cuoci il minestrone con l'orzo in un litro d'acqua per 25 minuti.","Aggiungi i fagioli negli ultimi 5 minuti.","Grana e olio a crudo."])
r("Crema di lenticchie rosse al curry",P,25,[["lenticchie",250],["carote",100],["cipolla",50],["pane",50],["olio",10]],["Cuoci cipolla e carota 5 minuti, aggiungi le lenticchie e curry con acqua a coprire: 15 minuti.","Frulla e regola di sale.","Olio a crudo e pane tostato."])
r("Pasta e fagioli",P,30,[["pastabianca",60],["borlotti",150],["passata",80],["sedano",40],["olio",10]],["Soffriggi sedano e cipolla, aggiungi fagioli e passata con acqua: 10 minuti.","Frulla metà dei fagioli.","Cuoci la pasta corta nella minestra. Olio a crudo e pepe."])
r("Tofu saltato con verdure e riso",P,20,[["tofu",180],["broccoli",150],["peperoni",100],["riso",60],["soiasalsa",15],["olio",5]],["Cuoci il riso.","Rosola il tofu a cubi 6–8 minuti.","Aggiungi broccoli e peperoni a pezzetti e salta 5 minuti con la salsa di soia e zenzero."])
r("Curry di ceci e spinaci",P,25,[["ceci",200],["spinaci",200],["passata",150],["riso",50],["yogurt",80]],["Cuoci la cipolla con curry e un pizzico di cumino.","Aggiungi ceci e passata: 10 minuti. Unisci gli spinaci e cuoci finché appassiscono.","Servi con riso e un cucchiaio di yogurt."])
r("Farinata di ceci con verdure",P,40,[["farinaceci",70],["zucchine",150],["insalata",100],["olio",10]],["Mescola la farina di ceci con 210 ml d'acqua e sale e lascia riposare 30 minuti (anche di più).","Versa in una teglia con metà olio, aggiungi le zucchine a rondelle sottili.","Cuoci a 230 °C per 15–20 minuti. Insalata con il resto dell'olio."])
r("Polenta con funghi e grana",P,30,[["polenta",70],["funghi",250],["grana",15],["olio",10]],["Porta a bollore 300 ml d'acqua salata e versa a pioggia la farina, mescolando (istantanea: 5 minuti, classica: 40).","Salta i funghi con aglio e prezzemolo 8 minuti.","Servi la polenta con i funghi sopra e il grana."])
r("Polenta e spezzatino di pollo",P,35,[["polenta",60],["pollo",150],["passata",150],["olio",5]],["Rosola il pollo a bocconcini, aggiungi la passata e cuoci 20 minuti.","Prepara la polenta come da confezione.","Servi lo spezzatino sulla polenta."])
r("Insalatona con uova e ceci",P,10,[["insalata",150],["uova",120],["ceci",100],["pomodori",150],["pane",40],["olio",10]],["Rassoda le uova 9 minuti.","Componi l'insalata con pomodorini, ceci e uova a spicchi.","Olio, aceto balsamico e pane a parte."])
r("Insalata greca con pane",P,10,[["feta",60],["pomodori",200],["cetriolo",150],["peperoni",80],["pane",60],["olio",10]],["Taglia pomodori, cetriolo e peperone a pezzi.","Aggiungi la feta a cubetti, origano e olio.","Pane a parte."])
r("Bowl di quinoa, salmone e avocado",P,20,[["quinoa",60],["salmoneaff",80],["avocado",50],["spinaci",60],["cetriolo",80]],["Cuoci la quinoa 15 minuti e falla intiepidire.","Componi la bowl con spinaci crudi, quinoa, salmone, avocado e cetriolo.","Limone e pepe."])
r("Pizza di pane integrale fatta in casa",P,20,[["piadina",80],["passata",80],["mozzarella",80],["funghi",80],["insalata",80]],["Accendi il forno al massimo.","Spalma la passata sulla piadina, aggiungi mozzarella e funghi a fettine.","Cuoci 8–10 minuti. Insalata a parte."],"Per quando hai voglia di pizza: meno della metà delle calorie di una pizzeria.")
r("Piadina con bresaola, rucola e grana",P,5,[["piadina",70],["bresaola",60],["insalata",60],["grana",10],["fiocchi",50]],["Scalda la piadina in padella 1 minuto per lato.","Spalma i fiocchi di latte, aggiungi bresaola, rucola e scaglie di grana. Chiudi a metà."])
r("Patate dolci ripiene di fagioli",P,45,[["patatedolci",250],["borlotti",120],["greco",80],["mais",40],["insalata",80]],["Cuoci la patata dolce intera in forno a 200 °C per 40 minuti (o al microonde 8–10).","Aprila e riempila con fagioli scaldati con paprika e mais.","Completa con lo yogurt."])
r("Zuppa di pesce veloce",P,25,[["merluzzo",150],["cozze",100],["gamberi",80],["passata",200],["pane",60]],["Scalda la passata con aglio e prezzemolo e un bicchiere d'acqua.","Aggiungi il merluzzo a pezzi e dopo 5 minuti cozze e gamberi: altri 5 minuti.","Servi con il pane tostato."])
r("Cavolo nero, fagioli e pane",P,25,[["cavolonero",250],["cannellini",200],["pane",60],["olio",10]],["Lessa il cavolo nero a listarelle 10 minuti.","Saltalo in padella con aglio e i fagioli 5 minuti.","Servi su una fetta di pane tostato con l'olio a crudo."])
r("Carciofi e patate con uova",P,30,[["carciofi",250],["patate",200],["uova",120],["olio",10]],["Pulisci i carciofi, tagliali a spicchi e cuocili con le patate a cubetti, coperti, 20 minuti con un po' d'acqua.","Rompi sopra le uova, copri e cuoci 5 minuti."])
r("Asparagi e uova con pane",P,15,[["asparagi",250],["uova",120],["grana",10],["pane",60],["olio",5]],["Cuoci gli asparagi al vapore 6–8 minuti.","Cuoci le uova all'occhio di bue o in camicia.","Disponi le uova sugli asparagi con grana e pane a parte."])
r("Bietole, ricotta e pane tostato",P,15,[["bietole",300],["ricotta",120],["pane",70],["olio",10]],["Lessa le bietole 5 minuti e saltale con aglio.","Servi con la ricotta e il pane tostato, olio a crudo."])
# ---------------- SPUNTINI (20) ----------------
r("Yogurt greco e frutti di bosco",S,2,[["greco",170],["bosco",100]],["Versa i frutti di bosco sullo yogurt."])
r("Mela e mandorle",S,1,[["mela",180],["mandorle",15]],["Una mela e una manciata di mandorle: sazia fino al pasto."])
r("Gallette con hummus",S,2,[["gallette",20],["hummus",50],["carote",100]],["Spalma l'hummus sulle gallette; carote a bastoncini da intingere."])
r("Skyr al cacao",S,2,[["skyr",170],["cacao",5],["miele",5]],["Mescola lo skyr con cacao e miele: sembra un budino."])
r("Edamame con sale",S,5,[["edamame",120]],["Scalda gli edamame surgelati 4 minuti in acqua bollente salata.","Scola e aggiungi un pizzico di sale grosso."])
r("Banana e burro di arachidi",S,1,[["banana",120],["burroarachidi",10]],["Taglia la banana e intingila nel burro di arachidi."])
r("Fiocchi di latte con ananas",S,2,[["fiocchi",150],["ananas",100]],["Versa l'ananas a pezzetti sui fiocchi di latte."])
r("Uova sode e pomodorini",S,10,[["uova",120],["pomodori",150]],["Rassoda le uova 9 minuti (si tengono in frigo 4 giorni).","Mangiale con i pomodorini, sale e pepe."])
r("Bresaola e rucola",S,2,[["bresaola",50],["insalata",50],["grana",5]],["Arrotola la bresaola con la rucola e una scaglia di grana."])
r("Kiwi e noci",S,1,[["kiwi",150],["noci",10]],["Due kiwi e tre gherigli di noce."])
r("Yogurt, avena e cannella",S,2,[["yogurt",200],["avena",20]],["Mescola l'avena allo yogurt con cannella e lascia riposare 2 minuti."])
r("Pera e grana",S,1,[["pera",150],["grana",15]],["Una pera a spicchi con qualche scaglia di grana: classico e saziante."])
r("Crudité con hummus",S,5,[["carote",100],["sedano",80],["finocchi",100],["hummus",50]],["Taglia le verdure a bastoncini e intingile nell'hummus."])
r("Fragole e cioccolato fondente",S,2,[["fragole",200],["fondente",10]],["Fragole e un quadratino di cioccolato fondente: il dolce che non rovina la giornata."])
r("Smoothie verde",S,5,[["spinaci",50],["banana",80],["kiwi",80],["greco",100]],["Frulla tutto con un bicchiere d'acqua fredda."])
r("Fette biscottate e ricotta",S,2,[["fette",20],["ricotta",60]],["Spalma la ricotta sulle fette biscottate con un pizzico di cannella."])
r("Ceci croccanti al forno",S,30,[["ceci",120],["olio",3]],["Asciuga bene i ceci, condiscili con olio, paprika e sale.","Cuoci a 200 °C per 25 minuti, girandoli a metà, finché sono croccanti."])
r("Arancia e mandorle",S,1,[["arancia",200],["mandorle",10]],["Un'arancia a spicchi e qualche mandorla."])
r("Toast di tacchino",S,3,[["pane",30],["tacchino",40],["insalata",20]],["Una fetta di pane con fesa di tacchino a fette e insalata."])
r("Latte e cacao caldo",S,3,[["latte",250],["cacao",8]],["Scalda il latte, sciogli il cacao con un cucchiaino di dolcificante se serve."])
assert len(R)>=100, len(R)
for x in R:
    for k,g in x["i"]: assert k in I, k
RI={k:{"n":v[0],"k":v[1],"p":v[2],"c":v[3],"f":v[4],"fi":v[5],"cat":v[6],"t":v[7],**({"u":v[8]} if v[8] in("pz","ml","vas") else {}),**({"x":v[8]} if v[8] in("glu","nut") else {})} for k,v in I.items()}
js="const RI="+json.dumps(RI,ensure_ascii=False,separators=(",",":"))+";\nconst RX="+json.dumps(R,ensure_ascii=False,separators=(",",":"))+";\n"
open(sys.argv[1],"w").write(js)
# riepilogo
def nut(x):
    t={"k":0,"p":0}
    for k,g in x["i"]:
        t["k"]+=I[k][1]*g/100; t["p"]+=I[k][2]*g/100
    return t
for m in "cps":
    v=[nut(x) for x in R if x["m"]==m]
    print(m,len(v),"kcal min/med/max",round(min(a["k"] for a in v)),round(sum(a["k"] for a in v)/len(v)),round(max(a["k"] for a in v)),"prot med",round(sum(a["p"] for a in v)/len(v)))
