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
const read = file => fs.readFileSync(path.join(__dirname, file), "utf8").replace(/\r\n/g, "\n");
let source = read("src/main.js");
for (const name of ["claudian", "transport", "titles"]) {
    const declaration = 'require("./' + name + '")';
    if (!source.includes(declaration)) throw new Error("Missing import " + name);
    source = source.replace(declaration, () =>
        '(() => {\nconst module = { exports: {} };\n' + read("src/" + name + ".js") + '\nreturn module.exports;\n})()');
}
if (/require\(["']\.\.?\//.test(source)) throw new Error("Unbundled relative import");
// Obsidian only installs the runtime files, so keep the MIT notices in the bundle.
const license = read("LICENSE").trimEnd();
fs.writeFileSync(path.join(__dirname, "main.js"), "/*!\n" + license + "\n*/\n" + source);
console.log("Built " + manifest.name + " " + manifest.version);
