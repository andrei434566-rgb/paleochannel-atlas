from pathlib import Path
import json, re
from openpyxl import load_workbook

folder=Path(__file__).resolve().parent
wb=load_workbook(folder/'ganges-appendix.xlsx',read_only=True,data_only=True)
boreholes_sheet,samples_sheet,ages_sheet=wb.worksheets
boreholes=[]
for row in boreholes_sheet.iter_rows(min_row=4,values_only=True):
    place,kind,identifier,date,lat,lon,depth,elevation,_,_,landscape=row
    if not (isinstance(lat,(float,int)) and isinstance(lon,(float,int))):
        continue
    site='ramdia' if place=='Ramdia' else 'pond' if 'pond' in landscape.lower() else 'channel'
    boreholes.append(dict(id=str(identifier),site=site,kind=kind,latitude=lat,longitude=lon,depthM=depth,
                          elevationText=elevation,setting=landscape,date=date.date().isoformat() if date else None,samples=[]))
by_id={hole['id']:hole for hole in boreholes}
age_by_id={}
for row in ages_sheet.iter_rows(min_row=4,values_only=True):
    if not (isinstance(row[0],str) and isinstance(row[1],str) and row[1].startswith('NCL-')): continue
    match=re.fullmatch(r'\s*([\d.]+)\s*±\s*([\d.]+)\s*',row[13] or '')
    age_by_id[row[1]]=dict(ageKa=float(match.group(1)),sigmaKa=float(match.group(2))) if match else dict(ageKa=None,sigmaKa=None)
for row in samples_sheet.iter_rows(min_row=4,values_only=True):
    label,ncl,_,raw_id,depth,sediment,_,size,*_=row
    if not (isinstance(ncl,str) and ncl.startswith('NCL-')): continue
    identifier=str(raw_id).removesuffix('*')
    sample=dict(code=label,ncl=ncl,depthBelowSurfaceM=depth,description=sediment.strip(),
                nearBorehole=str(raw_id).endswith('*'),medianGrainSizeUm=size,**age_by_id[ncl])
    by_id[identifier]['samples'].append(sample)
assert len(boreholes)==17 and sum(len(hole['samples']) for hole in boreholes)==14
assert by_id['601893.017']['samples'][1]['ageKa']==2.48
assert by_id['601893.009']['samples'][0]['ageKa'] is None

# Trace the bottom edge of each colored shape in Figure 2c in pixels.
# The figure's two scale bars are 180 px per 500 m and 85 px per 10 m.
paleo=[(3,498),(24,499),(53,503),(84,508),(120,514),(150,518),(168,522),(200,529),(235,540),
       (274,543),(320,547),(351,550),(379,554),(390,565),(401,579),(411,597),(422,622),(432,647),
       (440,661),(451,669),(469,681),(486,690),(498,697),(513,699),(544,700),(582,700),(602,698),
       (614,688),(634,669),(639,650),(646,628),(652,562),(656,526),(666,512),(681,498)]
modern=[(3,498),(5,514),(37,514),(71,512),(80,527),(98,511),(110,521),(121,550),(138,567),
        (157,553),(166,553),(172,558),(185,574),(201,575),(216,579),(238,595),(267,612),(284,618),
        (298,615),(317,620),(331,620),(351,648),(373,630),(386,622),(401,618),(420,617),(441,604),
        (472,598),(499,593),(518,589),(545,595),(565,586),(589,583),(602,569),(617,559),(625,557),
        (638,574),(647,552),(662,536),(680,519),(682,498)]
gorai=[(421,498),(424,512),(434,513),(447,519),(457,516),(463,521),(478,525),(485,551),(492,540),
        (495,547),(502,530),(506,543),(512,565),(516,583),(519,572),(524,568),(535,575),(545,609),
        (551,613),(559,610),(567,579),(572,554),(576,552),(580,557),(594,553),(596,543),(603,526),
        (614,526),(616,516),(624,506),(626,498)]
plots=[
 ("ganges","Палеорусло Ганга","#78c8b1",17700,paleo),
 ("modern","Современный Ганг","#ebae6f",16700,modern),
 ("gorai","Рукав Гораи","#b2abec",3200,gorai),
]
def round_trace(trace):
    return [[round((x-3)*500/180,1),round((y-498)*10/85,2)] for x,y in trace]
def integrate(points):
    return sum((b[0]-a[0])*(a[1]+b[1])/2 for a,b in zip(points,points[1:]))
profiles=[]
for key,label,color,published,trace in plots:
    points=round_trace(trace)
    area=integrate(points)
    print(key,round(area),published,round(100*(area/published-1),1))
    assert abs(area/published-1)<.10
    profiles.append(dict(id=key,label=label,color=color,publishedAreaM2=published,points=points))
data=dict(
    article='https://doi.org/10.1038/s41467-024-47786-4',
    supplement='https://static-content.springer.com/esm/art%3A10.1038%2Fs41467-024-47786-4/MediaObjects/41467_2024_47786_MOESM4_ESM.xlsx',
    figure='https://www.nature.com/articles/s41467-024-47786-4/figures/2',
    sourceLabel='Chamberlain и др., 2024, Nature Communications 15, 4975',
    license='https://creativecommons.org/licenses/by/4.0/',
    profileMethod='Ручная оцифровка нижних контуров панели 2c. Масштаб 500 м / 180 px по горизонтали и 10 м / 85 px по вертикали. Ноль глубины взят по верхней линии панели. Это локальная система координат опубликованного сравнения.',
    profiles=profiles,boreholes=boreholes)
(folder/'ganges-field.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
