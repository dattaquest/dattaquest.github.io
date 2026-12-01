import urllib.request, urllib.parse, csv, io, re, json, datetime, pathlib, collections, unicodedata, concurrent.futures
from html.parser import HTMLParser
ROOT=pathlib.Path('otros-servicios/informacion-patentes/data')
TODAY=datetime.date.today().isoformat()
def get(url,timeout=18):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'DattaQuest open vehicle data research'}),timeout=timeout) as r:
        data=r.read(12000001)
        if len(data)>12000000:raise ValueError('file too large')
        return data,r.url,r.headers.get('Content-Type','')
def decode(b):
    for enc in ('utf-8-sig','cp1252','latin1'):
        try:return b.decode(enc)
        except UnicodeDecodeError:pass
def norm(v):return ''.join(c for c in unicodedata.normalize('NFD',str(v or '').lower()) if not unicodedata.combining(c)).strip()
def clean(v):
    x=' '.join(str(v or '').split())
    if not 0<len(x)<=100 or not re.fullmatch(r'[A-Za-zÀ-ÿ0-9 .,/&()+_º°-]+',x) or norm(x) in {'nan','null','n/a','sin datos','s/d','-','desconocido','sin asignar'}:return ''
    return x.upper()
def plate(v):
    x=re.sub(r'[\s.-]','',str(v or '').upper())
    return x if re.fullmatch(r'(?:[A-Z]{3}[0-9]{3}|[A-Z]{2}[0-9]{3}[A-Z]{2}|[0-9]{3}[A-Z]{3}|[A-Z][0-9]{3}[A-Z]{3})',x) else ''
def year(v):
    x=str(v or '').strip().removesuffix('.0')
    return x if re.fullmatch(r'(18[89][0-9]|19[0-9]{2}|20[0-9]{2})',x) and 1886<=int(x)<=datetime.date.today().year+1 else ''
def csvrows(b):
    s=decode(b)
    d=csv.Sniffer().sniff(s[:6000],delimiters=',;\t|')
    rr=csv.DictReader(io.StringIO(s),dialect=d)
    names={norm(k):k for k in rr.fieldnames or []}
    print('COLUMNS',list(names))
    for r in rr:yield {k:r.get(v,'') for k,v in names.items()}
def pick(r,*keys):
    for k in keys:
        if r.get(k):return r[k]
    return ''
def by_csv(b,mode):
    for r in csvrows(b):
        p=plate(pick(r,'dominio','patente','chapa patente','chapa_patente'))
        if not p:continue
        brand=clean(pick(r,'marca','marca vehiculo','marca_vehiculo'))
        model=clean(pick(r,'modelo','modelo vehiculo','modelo_vehiculo'))
        y=year(pick(r,'ano','anio','ano modelo','anio_modelo','ano_modelo','anio modelo','ano de fabricacion'))
        if mode=='escuela':
            y=y or year(model)
            if year(model):model=''
        if year(model):y=y or year(model);model=''
        if brand or model or y:yield p,[brand,model,'',y]
class Tables(HTMLParser):
    def __init__(self):
        super().__init__();self.tables=[];self.table=None;self.row=None;self.cell=None;self.links=[];self.scripts=[]
    def handle_starttag(self,t,aa):
        a=dict(aa)
        if t=='table':self.table=[]
        if self.table is not None and t=='tr':self.row=[]
        if self.row is not None and t in ('td','th'):self.cell=''
        if t=='a' and a.get('href'):self.links.append(a['href'])
        if t=='script' and a.get('src'):self.scripts.append(a['src'])
    def handle_data(self,s):
        if self.cell is not None:self.cell+=s
    def handle_endtag(self,t):
        if t in ('td','th') and self.cell is not None and self.row is not None:self.row.append(' '.join(self.cell.split()));self.cell=None
        if t=='tr' and self.row is not None:
            if self.table is not None:self.table.append(self.row)
            self.row=None
        if t=='table' and self.table is not None:self.tables.append(self.table);self.table=None
BRANDS=['MERCEDES BENZ','MERCEDES-BENZ','ALFA ROMEO','LAND ROVER','GREAT WALL','JAC','BYD','CITROEN','CITROËN','VOLKSWAGEN','CHEVROLET','RENAULT','PEUGEOT','TOYOTA','FORD','FIAT','HONDA','NISSAN','IVECO','SCANIA','VOLVO','KIA','HYUNDAI','SUZUKI','CHERY','MITSUBISHI','FOTON','BMW','AUDI','DODGE','JEEP','RAM','BAIC','DFSK','CHANGAN','LIFAN','AGRALE','ISUZU']
def splitbrand(description):
    x=clean(description)
    if not x:return '',''
    for b in sorted(BRANDS,key=len,reverse=True):
        match=re.match(r'^(?:[0-9]+[- ]+)?'+re.escape(b)+r'(?:\s*[-/]\s*|\s+|$)(.*)$',x)
        if match:return b,clean(match.group(1))
    return '',x
def by_santa(b):
    t=Tables();t.feed(decode(b))
    for table in t.tables:
        cols={}
        for row in table:
            keys=[norm(c) for c in row]
            if 'dominio' in keys and 'vehiculo' in keys and 'modelo' in keys:
                cols={k:i for i,k in enumerate(keys)};continue
            if not cols or len(row)<=max(cols[k] for k in ('dominio','vehiculo','modelo')):continue
            p=plate(row[cols['dominio']])
            if not p:continue
            brand,model=splitbrand(row[cols['vehiculo']]);y=year(row[cols['modelo']])
            if brand or model or y:yield p,[brand,model,'',y]
def result(rows):
    d={};conflicts=set()
    for p,v in rows:
        if p in conflicts:continue
        if p not in d:d[p]=v;continue
        old=d[p]
        if any(a and b and norm(a)!=norm(b) for a,b in zip(old,v)):
            conflicts.add(p);d.pop(p,None)
        else:d[p]=[a or b for a,b in zip(old,v)]
    return d,len(conflicts)
CABA='https://cdn.buenosaires.gob.ar/datosabiertos/datasets/transporte-y-obras-publicas/transportes-autorizados-pasajeros/'
sources=[
 ('cordoba-taxis','Córdoba — taxis (archivo histórico 2019)','https://gobiernoabierto.cordoba.gob.ar/transporte-publico/lista-taxis.csv','csv','2019-01-11','https://raw.githubusercontent.com/felixlapalma/datos_abiertos/c3ecd33307ae58c6feb936bf5cd09a35ce8cc90d/remises_taxis_cba/data/lista-taxis.csv'),
 ('cordoba-remises','Córdoba — remises (archivo histórico 2019)','https://gobiernoabierto.cordoba.gob.ar/transporte-publico/lista-remises.csv','csv','2019-01-11','https://raw.githubusercontent.com/felixlapalma/datos_abiertos/c3ecd33307ae58c6feb936bf5cd09a35ce8cc90d/remises_taxis_cba/data/lista-remises.csv'),
 ('santafe-taxis','Santa Fe ciudad — taxis','https://muniweb6.santafeciudad.gov.ar/sit/transporte/taxis_habilitados.php','santa','',None),
 ('santafe-remises','Santa Fe ciudad — remises','https://muniweb6.santafeciudad.gov.ar/sit/transporte/remises_habilitados.php','santa','',None),
 ('santafe-escolares','Santa Fe ciudad — transporte escolar','https://muniweb6.santafeciudad.gov.ar/sit/transporte/transportes_escolares_habilitados.php','santa','',None),
 ('caba-historico','CABA — transporte escolar histórico',''+CABA+'registro-historico-acumulado-de-transportes-de-escolares-autorizados.csv','escuela','',None),
]
def ingest(s):
    sid,name,url,mode,date,mirror=s
    errors=[]
    for u in [url]+([mirror] if mirror else []):
        try:
            b,final,ctype=get(u)
            if re.search(rb'(?:recaptcha|hcaptcha|turnstile|altcha)',b[:100000],re.I) and mode=='santa':raise ValueError('verification present')
            d,conf=result(by_santa(b) if mode=='santa' else by_csv(b,mode))
            if not d:raise ValueError('empty or unexpected schema')
            return sid,{'nombre':name,'url':url,'archivo':final,'fecha':date if u==mirror else TODAY,'historico':bool(u==mirror or sid=='caba-historico'),'registros':d},conf
        except Exception as e:errors.append(type(e).__name__+': '+str(e)[:100])
    return sid,None,errors
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
    outcomes=list(pool.map(ingest,sources))
# Metadata-only discovery for other public listings; no access controls bypassed.
def discover(u):
    try:
        b,final,ctype=get(u);t=Tables();t.feed(decode(b))
        print('DISCOVER',u,'CAPTCHA',bool(re.search(rb'recaptcha|hcaptcha|turnstile|altcha',b,re.I)),'SCRIPTS',t.scripts[:20],'LINKS',[urllib.parse.urljoin(final,x) for x in t.links if re.search(r'\.(?:xlsx?|csv|json)(?:$|\?)|/dataset/',x,re.I)][:30])
    except Exception as e:print('DISCOVERY_FAILED',u,type(e).__name__,str(e)[:100])
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(discover,['https://amtsalta.gob.ar/padron/','https://buenosaires.gob.ar/gcaba_historico/parque-movil','https://datosabiertos.rosario.gob.ar/conjunto-de-datos/?keyword=Habilitaciones']))
good={}
for sid,s,extra in outcomes:
    if s:
        print('SOURCE_COUNT',sid,len(s['registros']),'CONFLICTS',extra,'HISTORICO',s['historico'],'DATE',s['fecha'],'WITH_MODEL',sum(bool(x[1]) for x in s['registros'].values()))
        good[sid]=s
    else:print('SOURCE_FAILED',sid,extra)
if not good:raise SystemExit('No usable source')
# Compact per-source data; no personal fields or ownership/licensing details.
out={'schema':2,'generado':TODAY,'fuentes':good}
ROOT.mkdir(parents=True,exist_ok=True)
p=ROOT/'vehiculos-ampliados.json'
p.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
print('OUTPUT',p.stat().st_size,'UNIQUE',len(set().union(*(set(s['registros']) for s in good.values()))))
