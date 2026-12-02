const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
app.disableHardwareAcceleration();

function icoFromPngs(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + dir.length;
  entries.forEach((entry, i) => {
    const p = i * 16;
    dir[p] = entry.size >= 256 ? 0 : entry.size;
    dir[p + 1] = entry.size >= 256 ? 0 : entry.size;
    dir[p + 2] = 0; dir[p + 3] = 0;
    dir.writeUInt16LE(1, p + 4); dir.writeUInt16LE(32, p + 6);
    dir.writeUInt32LE(entry.png.length, p + 8);
    dir.writeUInt32LE(offset, p + 12);
    offset += entry.png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

app.whenReady().then(async () => {
  const svg = fs.readFileSync('build/icon.svg', 'utf8');
  const html = '<!doctype html><html><head><style>html,body{margin:0;width:512px;height:512px;overflow:hidden;background:transparent}svg{display:block;width:512px;height:512px}</style></head><body>' + svg + '</body></html>';
  const win = new BrowserWindow({ width: 512, height: 512, show: false, frame: false, transparent: true, backgroundColor: '#00000000', webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 200));
  const shot = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
  const png512 = shot.toPNG();
  fs.mkdirSync('resources', { recursive: true });
  fs.writeFileSync('build/icon.png', png512);
  fs.writeFileSync('resources/icon.png', png512);
  const entries = [16, 24, 32, 48, 64, 128, 256].map((size) => ({ size, png: shot.resize({ width: size, height: size, quality: 'best' }).toPNG() }));
  fs.writeFileSync('build/icon.ico', icoFromPngs(entries));
  console.log('wrote', png512.length, 'png and', entries.length, 'ico frames');
  win.destroy();
  app.quit();
});