import fs from 'node:fs';

const map = fs.readFileSync(new URL('../counties/uscountymap.svg', import.meta.url), 'utf8');
const borders = new Map();
const segments = new Map();
const numbers = /[-+]?(?:\d*\.?\d+)(?:e[-+]?\d+)?/ig;
for (const path of map.matchAll(/<path id="c(\d{5})"([^>]*?) d="([^"]+)"/g)) {
    const [, id, attributes, outline] = path;
    borders.set(id, borders.get(id) || new Set());
    const translation = attributes.match(/translate\(([^)]+)\)/);
    const [dx, dy] = translation ? translation[1].match(numbers).map(Number) : [0, 0];
    const tokens = outline.match(/[mhlvz]|[-+]?(?:\d*\.?\d+)(?:e[-+]?\d+)?/ig);
    let x = 0, y = 0, startX = 0, startY = 0, command;
    const point = (a, b) => Math.round((a + dx) * 10) + ',' + Math.round((b + dy) * 10);
    function addSegment(a, b) {
        if (a === b) return;
        const key = id.slice(0, 2) + ':' + [a, b].sort().join('|');
        const neighbor = segments.get(key);
        if (neighbor && neighbor !== id) {
            borders.get(id).add(neighbor);
            borders.get(neighbor).add(id);
        } else segments.set(key, id);
    }
    for (let i = 0; i < tokens.length;) {
        if (/^[a-z]$/i.test(tokens[i])) command = tokens[i++];
        const type = command.toLowerCase(), relative = type === command;
        const previous = point(x, y);
        if (type === 'z') {
            x = startX;
            y = startY;
        } else {
            if (type !== 'v') x = (relative ? x : 0) + Number(tokens[i++]);
            if (type !== 'h') y = (relative ? y : 0) + Number(tokens[i++]);
        }
        if (type === 'm') {
            startX = x;
            startY = y;
            command = relative ? 'l' : 'L';
        } else addSegment(previous, point(x, y));
    }
    addSegment(point(x, y), point(startX, startY));
}
const rows = Array.from(borders.keys()).sort().map(id =>
    '    "' + id + '": ' + JSON.stringify(Array.from(borders.get(id)).sort()));
fs.writeFileSync(new URL('../js/countyBorders.js', import.meta.url),
    '// Generated from the campaign map by scripts/build-county-borders.mjs.\nvar COUNTY_BORDERS = {\n' + rows.join(',\n') + '\n};\n');

