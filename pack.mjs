import fs from 'node:fs'
const read=p=>fs.readFileSync(p,'utf8')
const html=read('layout.html').replace('/*CSS*/',()=>read('style.css')).replace('/*JS*/',()=>[
 '/* Tabler Icons\n'+read('LICENSE-icons.txt')+'*/',
 'const icons='+read('icons.json')+',seed='+read('sample.json').replaceAll('<','\\u003c')+';',
 read('core.mjs').replaceAll('export function','function'),read('decision.mjs').replaceAll('export ',''),read('rental.mjs').replaceAll('export ',''),read('trends.mjs').replaceAll('export ',''),read('bargain.mjs').replace(/^import .*$/gm,'').replaceAll('export ',''),read('bargain-ui.js'),read('trends-ui.js'),read('market-ui.js'),read('rental-ui.js'),read('dashboard.js'),read('ui.js')].join('\n'))
fs.writeFileSync('CS2.html',html)
