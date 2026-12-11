/**
 * Guard: the plugin ships no GSAP (proprietary licence, not GPL compatible).
 * README.md is excluded because its changelog records a historic (0.0.12) entry.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const SCAN = [
	'assets',
	'blocks',
	'includes',
	'src',
	'templates',
	'parts',
	'scripts',
	'beplus-visual-mega-nav.php',
	'package.json',
	'package-lock.json',
	'composer.json',
	'webpack.config.js',
];

function files(p) {
	const abs = path.join(ROOT, p);
	if (!fs.existsSync(abs)) return [];
	if (fs.statSync(abs).isFile()) return [abs];
	return fs.readdirSync(abs).flatMap((name) => files(path.join(p, name)));
}

test('no bundled GSAP vendor directory', () => {
	expect(fs.existsSync(path.join(ROOT, 'assets/vendor/gsap'))).toBe(false);
});

test('no gsap reference in shipped source, build config or dependencies', () => {
	const hits = SCAN.flatMap(files).filter((f) =>
		/gsap|greensock/i.test(fs.readFileSync(f, 'utf8'))
	);
	expect(hits.map((f) => path.relative(ROOT, f))).toEqual([]);
});
