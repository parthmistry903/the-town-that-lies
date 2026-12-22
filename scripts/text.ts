import { mkdirSync, writeFileSync } from 'node:fs';

/** Stand-in. Chat B replaces this in step B3.9 with the whole town in words. */
const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Town That Lies, in words</title>
<h1>The Town That Lies</h1>
<p>Everything here looks fine. The text version comes here.</p>
</html>
`;
mkdirSync('text', { recursive: true });
writeFileSync('text/index.html', html);
