"use strict";

const fs = require("node:fs");
const path = require("node:path");
const manifest = require("./manifest.json");
const pkg = require("./package.json");

if (manifest.id !== "stellatide-bridge" || manifest.id !== pkg.name ||
    manifest.version !== pkg.version || !/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(manifest.version)) {
    throw new Error("Check the plugin ID and X.Y.Z version in manifest.json and package.json.");
}

// Obsidian loads a single main.js. Keep the host and Node imports external.
// Normalizing before bundling gives identical output from LF and CRLF clones.
const read = name => fs.readFileSync(path.join(__dirname, "src", name + ".js"), "utf8").replace(/\r\n/g, "\n");
let source = read("main");
for (const name of ["claudian", "transport", "titles"]) {
    const declaration = 'require("./' + name + '")';
    if (!source.includes(declaration)) throw new Error("Missing import " + name);
    source = source.replace(declaration, () =>
        '(() => {\nconst module = { exports: {} };\n' + read(name) + '\nreturn module.exports;\n})()');
}
if (/require\(["']\.\.?\//.test(source)) throw new Error("Unbundled relative import");
fs.writeFileSync(path.join(__dirname, "main.js"), source);
console.log("Built " + manifest.name + " " + manifest.version);
