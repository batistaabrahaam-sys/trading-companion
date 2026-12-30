import fs from 'fs';import sharp from 'sharp';const t=fs.readFileSync('../../src/lib/iglu/frames.ts','utf8').match(/CODES = "([^"]+)"/)[1].split(' ');
(async()=>{for(const c of t)await sharp(`package/flags/4x3/${c}.svg`,{density:120}).resize(96,72).webp({quality:82}).toFile(`../../public/flags/${c}.webp`);console.log(t.length)})()
