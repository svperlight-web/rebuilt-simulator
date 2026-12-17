from pathlib import Path
import json,base64
def data(p):return base64.b64encode(Path(p).read_bytes()).decode()
mods=['three.module','RoomEnvironment','BufferGeometryUtils','GLTFLoader','meshopt_decoder.module','hopper-net','rails','robot','rapier','field-physics','detailed-hopper-floor','detailed-foam-contact','detailed-fuel-flow','detailed-hopper','contact-transport','mechanism-physics','cad-feeder-contacts','shooters','shooter-transport','physics-controls','drive','lite','arena','bay','carousel','scoreboard','main']
css=Path('style.css').read_text().replace('url(display.woff)','url(data:font/woff;base64,'+data('display.woff')+')')
js="""window.assets=__ASSETS__
window.fleet=__FLEET__
const urls={}
for(const [file,src] of Object.entries(__MODS__)){
 const code=src.replace(/from '\\.\\/([^'?]+)(?:\\?[^']*)?'/g,(_,key)=>"from '"+urls[key]+"'")
 urls[file]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
}
await import(urls['main.js'])
""".replace('__ASSETS__',json.dumps({p.name:('data:image/webp;base64,' if p.suffix=='.webp' else '')+data(p) for p in Path('.').glob('*') if p.suffix in ['.glb','.webp']})).replace('__FLEET__',Path('fleet.json').read_text()).replace('__MODS__',json.dumps({m+'.js':Path(m+'.js').read_text() for m in mods}).replace('</','<\\/'))
html=Path('index.html').read_text().replace('<link rel="stylesheet" href="style.css?v=physics2">','<style>'+css+'</style>').replace('<script type="module" src="main.js?v=physics9"></script>','<script type="module">'+js+'</script>')
dest=Path('../shared/downloads');dest.mkdir(parents=True,exist_ok=True)
(dest/'Rebuilt-Sim.html').write_text(html+'<!--'+''.join(p.read_text() for p in Path('.').glob('LICENSE*'))+'-->')
