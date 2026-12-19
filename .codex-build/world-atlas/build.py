from pathlib import Path
import base64
import io
import json
from PIL import Image, ImageOps

build = Path(__file__).resolve().parent
root = build.parent.parent
dest = root / 'Приложение' / 'Мировой атлас'

def data_uri(image, quality):
    buffer = io.BytesIO()
    image.convert('RGB').save(buffer, format='JPEG', quality=quality, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(buffer.getvalue()).decode()

geometry = json.loads((root/'.codex-build'/'countries.geojson').read_text(encoding='utf8'))
land = []
for feature in geometry['features']:
    geo = feature['geometry']
    polys = [geo['coordinates']] if geo['type']=='Polygon' else geo['coordinates']
    for poly in polys:
        land.append([[number for pair in ring for number in (round(pair[0],3),round(-pair[1],3))]
                     for ring in poly])

photo = ImageOps.exif_transpose(Image.open(root/'.codex-build'/'nasa-original.jpg')).convert('RGB')
photo = ImageOps.fit(photo, (1480,580), centering=(0.65,0.39))

originals = {
 'daqing':[
    ('daqing.png','Shan и др., 2018. Рис. 12. Реконструкция руслового пояса Дацина по сети скважин.','Опубликованная реконструкция меандров Дацина с четырьмя фрагментами.','https://link.springer.com/article/10.1007/s12182-018-0270-x/figures/12')],
 'moragot':[
    ('moragot.png','Hossain, 2020. Рис. 8. Сейсмические разрезы показывают русла разной ширины.','Сейсмические разрезы современных и древних русловых форм в бассейне Паттани.','https://link.springer.com/article/10.1007/s13202-019-00809-z/figures/8')],
 'ahramat':[
    ('nile-section.png','Ghoneim и др., 2024. Панель 2g, кадрирование. Интерпретация погребённого русла и два керна.','Геофизический разрез Ахрамата со скважинами A и B и границами осадочных слоёв.','https://www.nature.com/articles/s43247-024-01379-7/figures/2')],
 'ganges':[
    ('ganges-map.png','Chamberlain и др., 2024. Рис. 1. След палеорусла и места исследований на фоне рельефа NASA SRTM.','Карта Бенгальской дельты и участок бурения на месте бывшего русла Ганга.','https://www.nature.com/articles/s41467-024-47786-4/figures/1'),
    ('ganges-fig.png','Chamberlain и др., 2024. Рис. 2. Поперечный разрез, датировки и сравнение профилей.','Скважинный разрез палеорусла Ганга с отметками глубины и датировками осадков.','https://www.nature.com/articles/s41467-024-47786-4/figures/2')]
}
figures = {}
for case, assets in originals.items():
    figures[case] = []
    for name, caption, alt, url in assets:
        source = build/name
        with Image.open(source) as figure:
            figure.load()
            assert figure.width>100 and figure.height>100
            figures[case].append({'caption':caption,'alt':alt,'url':url,'asset':data_uri(figure,91)})

def script_text(content):
    return content.replace('</script','<\\/script')

catalog = json.loads((dest/'Каталог палеорусел.json').read_text(encoding='utf8'))
catalog_json = json.dumps(catalog, ensure_ascii=False, separators=(',',':'))
channel_types = json.loads((build/'channel-types.json').read_text(encoding='utf8'))
type_photos = {}
for key in ('mamore','mississippi','ganges','death-valley'):
    with Image.open(build/f'types-{key}.jpg') as image:
        image.thumbnail((760,760))
        type_photos[key] = data_uri(image,86)
delta_inputs = {
    'deltaObservations':'delta-observations.json',
    'deltaWellSeries':'delta-well-series.json',
    'deltaMarineSeries':'delta-miss-series.json',
}
delta_data = ''.join('const '+key+'='+json.dumps(json.loads((build/name).read_text(encoding='utf8')),
                     ensure_ascii=False,separators=(',',':'))+';' for key,name in delta_inputs.items())
delta_assets = {}
for key in ('ic3','ic5a','ic9a','mississippi'):
    with Image.open(build/f'delta-{key}.jpg') as image:
        delta_assets[key] = data_uri(image,88)
tpl=(build/'shell.html').read_text(encoding='utf8')
parts={
  'STYLE':(build/'atlas.css').read_text(encoding='utf8'),
  'MAP_DATA':script_text('const atlasLand='+json.dumps(land,separators=(',',':'))+';'),
  'MAP_CODE':(build/'map.js').read_text(encoding='utf8'),
  'TYPE_DATA':script_text('const channelTypes='+json.dumps(channel_types,ensure_ascii=False,separators=(',',':'))+';const typePhotos='+json.dumps(type_photos,separators=(',',':'))+';'+delta_data+'const deltaAssets='+json.dumps(delta_assets,separators=(',',':'))+';'),
  'TYPE_CODE':'\n'.join((build/source).read_text(encoding='utf8') for source in (
      'channel-shapes.js','type-model-data.js','type-model-render.js','type-model-workspace.js','delta-evidence.js','channel-types.js')),
  'SURVEY_CODE':(build/'survey.js').read_text(encoding='utf8'),
  'RESERVOIR_CODE':(build/'reservoir.js').read_text(encoding='utf8'),
  'SAMARA_DATA':script_text('const samaraEvidence='+json.dumps(json.loads((build/'samara-b2.json').read_text(encoding='utf8')),ensure_ascii=False,separators=(',',':'))+';const samaraRivers='+(build/'samara-rivers.json').read_text(encoding='utf8')+';'),
  'SAMARA_CODE':(build/'samara-b2.js').read_text(encoding='utf8'),
  'EXPORT_CODE':(build/'export.js').read_text(encoding='utf8'),
  'COLLECTION_CODE':(build/'collection.js').read_text(encoding='utf8'),
  'RIVER':data_uri(photo,88),
  'DATA':script_text(catalog_json),
  'FIGURES':script_text('const publishedFigures='+json.dumps(figures,ensure_ascii=False,separators=(',',':'))+';'),
  'GEOLOGY':(build/'geology.js').read_text(encoding='utf8'),
  'APP':(build/'app.js').read_text(encoding='utf8'),
  'FIELD_DATA':script_text('const gangesField='+json.dumps(json.loads((build/'ganges-field.json').read_text(encoding='utf8')),ensure_ascii=False,separators=(',',':'))+';'),
  'FIELD_CODE':(build/'field.js').read_text(encoding='utf8'),
}
for key, content in parts.items():
    marker = f'/* {key} */'
    assert tpl.count(marker)==1
    tpl = tpl.replace(marker, content)
output = dest/'Палеорусла Земли.html'
output.write_text(tpl,encoding='utf8')
print(len(catalog['cases']), sum(len(items) for items in figures.values()), output.stat().st_size)
