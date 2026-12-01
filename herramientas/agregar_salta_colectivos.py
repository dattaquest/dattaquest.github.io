import json, re, pathlib, urllib.request, io, zipfile, xml.etree.ElementTree as ET, datetime, concurrent.futures, unicodedata
P=pathlib.Path('otros-servicios/informacion-patentes/data/vehiculos-ampliados.json')
base=json.loads(P.read_text(encoding='utf8'))
now=datetime.date.today().isoformat()
def get(u):
    with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'DattaQuest open vehicle data research'}),timeout=20) as r:
        b=r.read(12000001)
        if len(b)>12000000:raise ValueError('file too large')
        return b
def plate(v):
    x=re.sub(r'[\s.-]','',str(v or '').upper())
    return x if re.fullmatch(r'(?:[A-Z]{3}[0-9]{3}|[A-Z]{2}[0-9]{3}[A-Z]{2}|[0-9]{3}[A-Z]{3}|[A-Z][0-9]{3}[A-Z]{3})',x) else ''
def clean(v):
    x=' '.join(str(v or '').split()).upper()
    return x if 0<len(x)<=100 and re.fullmatch(r'[A-ZÀ-Ý0-9 .,/&()+_º°-]+',x) and x not in {'NAN','NULL','N/A','SIN DATOS','S/D','-','DESCONOCIDO','SIN ASIGNAR'} else ''
def year(v):
    x=str(v or '').strip().removesuffix('.0')
    return x if re.fullmatch(r'\d{4}',x) and 1886<=int(x)<=datetime.date.today().year+1 else ''
def rows_to_dict(rows):
    d={};bad=set()
    for p,v in rows:
        if not p or not any(v) or p in bad:continue
        if p in d and any(a and b and a!=b for a,b in zip(d[p],v)):
            d.pop(p,None);bad.add(p);continue
        d[p]=[a or b for a,b in zip(d.get(p,['','','','']),v)]
    return d,len(bad)
def salta():
    u='https://amtsalta.gob.ar/padron/datos.js'
    s=get(u).decode('utf-8-sig')
    m=re.match(r'\s*window\.LICENCIAS\s*=\s*',s)
    if not m:raise ValueError('unknown public format')
    obj,_=json.JSONDecoder().raw_decode(s[m.end():])
    if not isinstance(obj.get('registros'),list):raise ValueError('unexpected schema')
    rows=[]
    for r in obj['registros']:
        p=plate(r.get('dominio'))
        rows.append((p,[clean(r.get('marca')),clean(r.get('modelo')),'',year(r.get('anio'))]))
    records,bad=rows_to_dict(rows)
    generated=str(obj.get('generado',''))[:10]
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',generated):generated=now
    return 'salta-amt',{'nombre':'Salta — AMT, padrón público de taxis y remises','url':'https://amtsalta.gob.ar/padron/','archivo':u,'fecha':generated,'historico':False,'registros':records},bad
def excel_rows(b):
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
        shared=[]
        if 'xl/sharedStrings.xml' in z.namelist():
            shared=[''.join(t.text or '' for t in x.findall('.//s:t',ns)) for x in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('s:si',ns)]
        def col(s):
            j=0
            for c in re.match(r'[A-Z]+',s).group():j=j*26+ord(c)-64
            return j-1
        for n in z.namelist():
            if not re.fullmatch(r'xl/worksheets/sheet\d+.xml',n):continue
            header=None
            for row in ET.fromstring(z.read(n)).findall('.//s:row',ns):
                vals={}
                for c in row.findall('s:c',ns):
                    i=col(c.get('r'));v=c.find('s:v',ns);v=v.text if v is not None else ''
                    if c.get('t')=='s' and v:v=shared[int(v)]
                    if c.get('t')=='inlineStr':v=''.join(t.text or '' for t in c.findall('.//s:t',ns))
                    vals[i]=v
                def norm(s):return ''.join(c for c in unicodedata.normalize('NFD',s.lower()) if not unicodedata.combining(c)).strip().replace(' ','_')
                if header is None:
                    idx={norm(str(v)):i for i,v in vals.items()}
                    if {'nro_dominio','chasis_marca','chasis_modelo','ano_modelo'}<=idx.keys():header=idx
                    continue
                yield plate(vals.get(header['nro_dominio'])),[clean(vals.get(header['chasis_marca'])),clean(vals.get(header['chasis_modelo'])),'',year(vals.get(header['ano_modelo']))]
months=[
('2026-09-30','https://static.buenosaires.gob.ar/sites/default/files/2026-10/Parque_RUTAP_al_30_09_2026_web.xlsx'),
('2026-08-31','https://static.buenosaires.gob.ar/sites/default/files/2026-09/Parque_RUTAP%20al%2031_08_2026_web_0.xlsx'),
('2026-07-31','https://static.buenosaires.gob.ar/sites/default/files/2026-08/Parque_RUTAP%20al%2031_07_2026_web_0.xlsx'),
('2026-06-30','https://static.buenosaires.gob.ar/sites/default/files/2026-07/Parque_RUTAP%20al%2030-06-2026_web.xlsx'),
('2026-05-31','https://static.buenosaires.gob.ar/sites/default/files/2026-06/Parque_RUTAP%20al%2031-05-2026_web.xlsx'),
('2026-04-30','https://static.buenosaires.gob.ar/sites/default/files/2026-05/Parque_RUTAP%20al%2030-04-2026_web_.xlsx'),
('2026-03-31','https://static.buenosaires.gob.ar/sites/default/files/2026-04/Parque_RUTAP%20al%2031-03-2026_web.xlsx'),
('2026-02-27','https://static.buenosaires.gob.ar/sites/default/files/2026-03/Parque_RUTAP%20al%202026-02_27%20%281%29.xlsx')]
def buses(pair):
    date,url=pair
    try:
        d,bad=rows_to_dict(excel_rows(get(url)))
        if not d:raise ValueError('no technical rows')
        print('BUS_MONTH',date,len(d),'CONFLICTS',bad)
        return date,url,d
    except Exception as e:print('BUS_FAILED',date,type(e).__name__,str(e)[:120]);return None
def collect_buses():
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as e:results=list(e.map(buses,months))
    merged={};files=[]
    for r in results:
        if not r:continue
        date,url,d=r;files.append({'fecha':date,'url':url})
        for p,v in d.items():merged.setdefault(p,v)
    if not merged:raise ValueError('no usable bus source')
    return 'caba-colectivos',{'nombre':'CABA — Parque Móvil RUTAP (marca y modelo del chasis)','url':'https://buenosaires.gob.ar/gcaba_historico/parque-movil','archivo':files[0]['url'],'fecha':files[0]['fecha'],'historico':True,'archivos':files,'registros':merged},0
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
    jobs=[ex.submit(salta),ex.submit(collect_buses)]
    for f in jobs:
        try:
            sid,s,bad=f.result()
            if not s['registros']:raise ValueError('no usable source')
            base['fuentes'][sid]=s
            print('NEW_SOURCE',sid,len(s['registros']),'CONFLICTS',bad,'WITH_MODEL',sum(bool(v[1]) for v in s['registros'].values()),'WITH_YEAR',sum(bool(v[3]) for v in s['registros'].values()))
        except Exception as e:print('SOURCE_FAILED',type(e).__name__,str(e)[:120])
if not any(k in base['fuentes'] for k in ['salta-amt','caba-colectivos']):raise SystemExit('No new source')
P.write_text(json.dumps(base,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
print('OUTPUT',P.stat().st_size,'UNIQUE',len(set().union(*(set(s['registros']) for s in base['fuentes'].values()))))
